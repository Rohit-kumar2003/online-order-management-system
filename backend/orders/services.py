import razorpay
from datetime import (
    datetime,
    timezone,
    timedelta
    )
from django.db.models import Count, Sum
from django.db.models.functions import TruncDate
from django.utils import timezone as dj_timezone
from decimal import Decimal, ROUND_HALF_UP
from bson import ObjectId
from bson.errors import InvalidId
from django.db import transaction
from asgiref.sync import async_to_sync

from core.models import (
    Restaurant,
    RestaurantPaymentConfig
    )
from core.crypto import decrypt_secret
from core.mongo import menu_collection
from .models import (
    DiningTable,
    Order, 
    OrderCounter, 
    OrderItems, 
    Bill, 
    Payment
    )
from channels.layers import get_channel_layer
from .serializers import OrderOutputSerializer

def _quantize_money(value: Decimal) -> Decimal:
    return value.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP)

#generating order numbers
def generate_order_number(restaurant: Restaurant) -> str:
    date_str = datetime.now(timezone.utc).strftime("%Y%m%d")
    counter, _ = OrderCounter.objects.select_for_update().get_or_create(
        restaurant=restaurant,
        counter_key=date_str,
        defaults={"last_req": 0},
    )
    counter.last_req += 1
    counter.save(update_fields=["last_req"])
    return f"ORD-{date_str}-{counter.last_req:04d}"

def _calculate_item_price_and_snapshot(item_input: dict, restaurant_id_str: str) -> dict:
    raw_id = item_input["mongo_item_id"]
    try:
        oid = ObjectId(raw_id)
    except InvalidId:
        raise ValueError(f"Invalid menu item ID: {raw_id}")

    doc = menu_collection.find_one(
        {"_id": oid, "restaurant_id": restaurant_id_str, "is_active": True}
    )
    if not doc:
        raise ValueError(f"Menu item not found or inactive: {raw_id}")
    if not doc.get("is_in_stock", False):
        raise ValueError(f"'{doc['name']}' is currently out of stock.")

    # Variant (Half / Full) pricing check
    variant_label = (item_input.get("variant") or "").strip()
    display_name = doc["name"]
    base_price = Decimal(str(doc["base_price"]))

    if variant_label:
        variants = doc.get("variants") or []
        matched = next(
            (v for v in variants if str(v.get("label", "")).strip().lower() == variant_label.lower()),
            None,
        )
        if not matched:
            raise ValueError(f"Invalid variant '{variant_label}' for '{doc['name']}'.")
        base_price = Decimal(str(matched["price"]))
        display_name = f"{doc['name']} ({matched['label']})"

    addon_total = Decimal("0.00")
    normalized_customizations = []

    allowed_map = {}
    for group in doc.get("customization", []):
        g_name = group["group"]
        allowed_map[g_name] = {
            opt["name"]: Decimal(str(opt.get("price_delta", 0)))
            for opt in group.get("options", [])
        }
    for sel in item_input.get("selected_customized", []):
        g_name = sel.get("group")
        opt_name = sel.get("option")
        if g_name not in allowed_map or opt_name not in allowed_map[g_name]:
            raise ValueError(f"Invalid customization '{g_name}: {opt_name}' for '{doc['name']}'.")

        delta = allowed_map[g_name][opt_name]
        addon_total += delta
        normalized_customizations.append({
            "group": g_name,
            "option": opt_name,
            "price_delta": str(_quantize_money(delta)),
        })

    unit_price = _quantize_money(base_price + addon_total)
    quantity = item_input["quantity"]
    line_total = _quantize_money(unit_price * quantity)

    return {
        "mongo_items_id": raw_id,
        "item_name_id": display_name,
        "unit_price_snapshot": unit_price,
        "quantity": quantity,
        "customization_snapshot": normalized_customizations,
        "line_total": line_total,
    }


def create_order_atomic(validated_data: dict, idempotency_key: str) -> tuple[Order, bool]:
    existing = Order.objects.filter(idempotency_key=idempotency_key).prefetch_related("items").first()
    if existing:
        return existing, False

    restaurant = Restaurant.objects.get(id=validated_data["restaurant_id"])
    restaurant_id_str = str(restaurant.id)

    order_mode = validated_data.get("order_mode", Order.OrderMode.DINE_IN)
    raw_table_code = (validated_data.get("table_code") or "").strip()

    table = None
    if validated_data.get("table_id"):
        table = DiningTable.objects.filter(
            id=validated_data["table_id"], restaurant=restaurant, is_active=True
        ).first()
        if not table:
            raise ValueError("Invalid or inactive table for this restaurant.")
    elif raw_table_code and raw_table_code.lower() != "counter" and order_mode != Order.OrderMode.TAKEAWAY:
        table = DiningTable.objects.filter(
            table_code=raw_table_code, restaurant=restaurant, is_active=True
        ).first()
        if not table:
            raise ValueError(f"Invalid or inactive table '{raw_table_code}' for this restaurant.")

    # Agar koi table attach nahi hai toh order_mode automatically TAKEAWAY
    if not table:
        order_mode = Order.OrderMode.TAKEAWAY

    prepared_items = [
        _calculate_item_price_and_snapshot(item, restaurant_id_str)
        for item in validated_data["items"]
    ]

    gst_percentage = restaurant.gst_rate
    gst_multiplier = gst_percentage / Decimal("100")

    subtotal = _quantize_money(sum((i["line_total"] for i in prepared_items), Decimal("0.00")))
    tax_amount = _quantize_money(subtotal * gst_multiplier)
    total_amount = _quantize_money(subtotal + tax_amount)

    half_rate = _quantize_money(gst_percentage / Decimal("2"))
    half_tax = _quantize_money(tax_amount / Decimal("2"))

    tax_breakdown = [
        {"name": "CGST", "rate": str(half_rate), "amount": str(half_tax)},
        {"name": "SGST", "rate": str(half_rate), "amount": str(tax_amount - half_tax)},
    ]

    payment_method = validated_data.get("payment_method", Order.PaymentMethod.ONLINE)
    initial_status = (
        Order.Status.AWAITING_CASH
        if payment_method == Order.PaymentMethod.CASH_COUNTER
        else Order.Status.PAYMENT_PENDING
    )

    with transaction.atomic():
        orders_number = generate_order_number(restaurant)
        order = Order.objects.create(
            restaurant=restaurant,
            orders_number=orders_number,
            table=table,
            order_mode=order_mode,
            customer_phone=validated_data.get("customer_phone", ""),
            customer_name=validated_data.get("customer_name", ""),
            Payment_method=payment_method,
            status=initial_status,
            idempotency_key=idempotency_key,
            subtotal_amount=subtotal,
            tax_amount=tax_amount,
            total_amount=total_amount,
        )
        OrderItems.objects.bulk_create([
            OrderItems(order=order, **item_data) for item_data in prepared_items
        ])

        Bill.objects.create(
            order=order,
            tax_breakdown_snapshot=tax_breakdown,
        )
    broadcast_order_update(order, "ORDER_CREATED")
    return order, True

ALLOWED_STATUS_TRANSITIONS = {
    Order.Status.PAYMENT_PENDING: {Order.Status.CONFIRMED, Order.Status.CANCELLED},
    Order.Status.AWAITING_CASH: {Order.Status.CONFIRMED, Order.Status.CANCELLED},
    Order.Status.CONFIRMED: {Order.Status.COMPLETED, Order.Status.CANCELLED},
    Order.Status.COMPLETED: set(),
    Order.Status.CANCELLED: set(),
}

def update_order_status(order: Order, new_status: str) -> Order:
    if order.status == new_status:
        return order
    
    allowed = ALLOWED_STATUS_TRANSITIONS.get(order.status, set())
    if new_status not in allowed:
        raise ValueError(
            f"Cannot transition order from '{order.status}' tot '{new_status}'."
        )
    
    order.status = new_status
    order.save(update_fields=["status", "updated_at"])
    broadcast_order_update(order, "ORDER_UPDATED")
    return order

# Cash_counter order as confirmed
def confirm_cash_payment(order: Order) -> Payment:
    if order.status != Order.Status.AWAITING_CASH:
        raise ValueError(
            f"Order is in '{order.status}' status. Only AWAITING_CASH  orders can be confirmed."
        )
    
    with transaction.atomic():
        payment = Payment.objects.create(
            order=order,
            provider=Payment.Provider.CASH,
            amount=order.total_amount,
            status=Payment.Status.CAPTURED,
            paid_at=datetime.now(timezone.utc),
        )
        order.status = Order.Status.CONFIRMED
        order.save(update_fields=["status","updated_at"])
    broadcast_order_update(order, "ORDER_UPDATED")
    return payment

def get_admin_analytics(restaurant_id: str | None = None) -> dict:
    now = dj_timezone.now()
    today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
    week_start = today_start - timedelta(days=7)
    month_start = today_start.replace(day=1)

    valid_statuses = [Order.Status.CONFIRMED, Order.Status.COMPLETED]
    base_qs = Order.objects.filter(status__in=valid_statuses)
    if restaurant_id:
        base_qs = base_qs.filter(restaurant_id=restaurant_id)

    def summarize(qs):
        agg = qs.aggregate(
            total_orders=Count("id"),
            total_revenue=Sum("total_amount"),
        )
        return {
            "orders": agg["total_orders"] or 0,
            "revenue": str(agg["total_revenue"] or Decimal("0.00")),
        }

    daily = summarize(base_qs.filter(created_at__gte=today_start))
    weekly = summarize(base_qs.filter(created_at__gte=week_start))
    monthly = summarize(base_qs.filter(created_at__gte=month_start))

    monthly_qs = base_qs.filter(created_at__gte=month_start)

    # Payment method breakdown
    payment_counts = (
        monthly_qs
        .values("Payment_method")
        .annotate(count=Count("id"))
    )
    payment_breakdown = {"ONLINE": 0, "CASH_COUNTER": 0}
    for row in payment_counts:
        payment_breakdown[row["Payment_method"]] = row["count"]

    # Order mode breakdown (Dine-In vs Takeaway)
    mode_counts = (
        monthly_qs
        .values("order_mode")
        .annotate(
            count=Count("id"),
            revenue=Sum("total_amount"),
        )
    )
    order_mode_breakdown = {
        "DINE_IN": {"orders": 0, "revenue": "0.00"},
        "TAKEAWAY": {"orders": 0, "revenue": "0.00"},
    }
    for row in mode_counts:
        mode = row["order_mode"]
        if mode in order_mode_breakdown:
            order_mode_breakdown[mode] = {
                "orders": row["count"] or 0,
                "revenue": str(row["revenue"] or Decimal("0.00")),
            }

    # Busiest day (last 30 days)
    last_30_days = today_start - timedelta(days=30)
    busiest_day_row = (
        base_qs.filter(created_at__gte=last_30_days)
        .annotate(day=TruncDate("created_at"))
        .values("day")
        .annotate(order_count=Count("id"))
        .order_by("-order_count")
        .first()
    )
    busiest_day = None
    if busiest_day_row:
        busiest_day = {
            "date": str(busiest_day_row["day"]),
            "orders": busiest_day_row["order_count"],
        }

    # Top dishes (this month)
    top_dishes_qs = (
        OrderItems.objects.filter(order__in=monthly_qs)
        .values("item_name_id")
        .annotate(total_qty=Sum("quantity"))
        .order_by("-total_qty")[:5]
    )
    top_dishes = [
        {"dish_name": row["item_name_id"], "quantity_sold": row["total_qty"]}
        for row in top_dishes_qs
    ]

    return {
        "daily_sales": daily,
        "weekly_sales": weekly,
        "monthly_sales": monthly,
        "total_monthly_revenue": monthly["revenue"],
        "payment_breakdown": payment_breakdown,
        "order_mode_breakdown": order_mode_breakdown,
        "busiest_day_last_30_days": busiest_day,
        "top_dishes": top_dishes,
    }
    
            
def initiate_online_payment(order: Order) -> dict:
    if order.status != Order.Status.PAYMENT_PENDING:
        raise ValueError(
            f"Order is in '{order.status}' status. Only PAYMENT_PENDING orders can be paid online."
        )
    
    config = RestaurantPaymentConfig.objects.filter(
        restaurant=order.restaurant, is_enabled=True
    ).first()
    
    if not config or config.gateway == RestaurantPaymentConfig.Gateway.NONE:
        raise ValueError(
            "Online payment is not enable for this restaurant."
        )
    
    if config.gateway == RestaurantPaymentConfig.Gateway.RAZORPAY:
        client = razorpay.Client(auth=(config.api_key, decrypt_secret(config.api_secret)))
        amount_in_paise = int(order.total_amount * 100)
        
        rzp_order = client.order.create(
            {
                "amount": amount_in_paise,
                "currency":"INR",
                "receipt":order.orders_number,
                "payment_capture":1,
            }
        )
        
        payment = Payment.objects.create(
            order=order,
            provider=Payment.Provider.RAZORPAY,
            amount=order.total_amount,
            status=Payment.Status.INITIATED,
            gateway_order_id=rzp_order["id"],
        )
        
        return {
            "gateway":"RAZORPAY",
            "payment_id": str(payment.id),
            "razorpay_order_id":rzp_order['id'],
            "razorpay_key_id": config.api_key,
            "amount_in_paise": amount_in_paise,
            "currency":"INR",
            "orders_number": order.orders_number,
        }
    raise ValueError(
        f"Gateway '{config.gateway}' is not support yet."
    )

def verify_razorpay_payment(
    order: Order,
    razorpay_order_id: str,
    razorpay_payment_id : str,
    razorpay_signature: str,
) -> Payment:
    config = RestaurantPaymentConfig.objects.filter(
        restaurant=order.restaurant,
        gateway=RestaurantPaymentConfig.Gateway.RAZORPAY,
        is_enabled=True
    ).first()
    
    if not config:
        raise ValueError("Razorpay is not configured for this restaurant.")
    
    client = razorpay.Client(auth=(config.api_key, decrypt_secret(config.api_secret)))
    
    client.utility.verify_payment_signature(
        {
            "razorpay_order_id": razorpay_order_id,
            "razorpay_payment_id": razorpay_payment_id,
            "razorpay_signature": razorpay_signature,
        }
    )
    
    with transaction.atomic():
        payment = Payment.objects.filter(
            order=order, gateway_order_id=razorpay_order_id
        ).first()
        
        if not payment:
            raise ValueError("Matching pending payment record not found.")
        
        payment.gateway_payment_id = razorpay_payment_id
        payment.status = Payment.Status.CAPTURED
        payment.paid_at = datetime.now(timezone.utc)
        payment.save(
            update_fields=["gateway_payment_id", "status", "paid_at"]
        )
        
        order.status = Order.Status.CONFIRMED
        order.save(update_fields=["status", "updated_at"])
    broadcast_order_update(order, "ORDER_UPDATED")      
    return payment

def broadcast_order_update(order, event_type="ORDER_UPDATED"):
    channel_layer = get_channel_layer()
    if not channel_layer:
        return
    
    async_to_sync(channel_layer.group_send)(
        f"orders_{order.restaurant_id}",
        {
            "type": "order_event",
            "payload" : {
                "event" : event_type,
                "order" : OrderOutputSerializer(order).data,
            },
        },
    )