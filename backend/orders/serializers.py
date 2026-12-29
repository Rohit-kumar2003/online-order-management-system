from rest_framework import serializers
from .models import (
    Bill,
    Order,
    OrderItems,
    DiningTable
    )

class OrderItemInputSerializer(serializers.Serializer):
    mongo_item_id = serializers.CharField(max_length=64)
    variant = serializers.CharField(required=False, allow_null=True, allow_blank=True)
    quantity = serializers.IntegerField(min_value=1, max_value=50)
    
    select_customizations = serializers.ListField(
        child=serializers.DictField(), required=False, default=list
    )

class CreateOrderSerializer(serializers.Serializer):
    restaurant_id = serializers.UUIDField()
    table_id = serializers.UUIDField(required=False, allow_null=True)
    table_code = serializers.CharField(max_length=20, required=False, allow_blank=True)
    order_mode = serializers.ChoiceField(
        choices=Order.OrderMode.choices, default=Order.OrderMode.DINE_IN
    )
    payment_method=serializers.ChoiceField(
        choices=Order.PaymentMethod.choices, default=Order.PaymentMethod.ONLINE
    )
    customer_phone = serializers.CharField(
        max_length=20, required=False, allow_blank=True, default=""
    )
    customer_name= serializers.CharField(
        max_length=100, required=False, allow_blank=True, default=""
    )
    items = OrderItemInputSerializer(many=True, allow_empty=False)
    
    def validate(self, attrs):
        if not attrs.get("table_id") and attrs.get("order_mode") == Order.OrderMode.DINE_IN:
            attrs["order_mode"] = Order.OrderMode.TAKEAWAY
        return attrs
    
class OrderItemsOutputSerializer(serializers.ModelSerializer):
    class Meta:
        model = OrderItems
        fields = [
            "id",
            "mongo_items_id",
            "item_name_id",
            "unit_price_snapshot",
            "quantity",
            "customization_snapshot",
            "line_total",
        ]

class BillOutputSerializer(serializers.ModelSerializer):
    class Meta:
        model = Bill
        fields = ["public_token", "tax_breakdown_snapshot", "generated_at"]
        
class OrderOutputSerializer(serializers.ModelSerializer):
    items = OrderItemsOutputSerializer(many=True, read_only=True)
    bill = BillOutputSerializer(read_only=True)
    table_id = serializers.UUIDField(required=False, allow_null=True)
    table_code = serializers.CharField(source="table.table_code", read_only=True, allow_null=True)
    class Meta:
        model = Order
        fields = [
            "id",
            "orders_number",
            "table_id",
            "table_code",
            "status",
            "order_mode",
            "Payment_method",
            "customer_name",
            "customer_phone",
            "subtotal_amount",
            "tax_amount",
            "total_amount",
            "items",
            "bill",
            "created_at",
        ]

class OrderStatusUpdateSerializer(serializers.Serializer):
    status=serializers.ChoiceField(choices=Order.Status.choices)
    
class PublicBillSerializer(serializers.ModelSerializer):
    order_number = serializers.CharField(source="order.orders_number", read_only = True)
    restaurant_name = serializers.CharField(source="order.restaurant.name", read_only=True)
    restaurant_gstin = serializers.CharField(source="order.restaurant.gstin", read_only=True)
    subtotal_amount = serializers.DecimalField(
        source="order.subtotal_amount", max_digits=10, decimal_places=2, read_only=True
    )
    tax_amount = serializers.DecimalField(
        source="order.tax_amount", max_digits=10, decimal_places=2, read_only=True
    )
    total_amount = serializers.DecimalField(
        source="order.total_amount", max_digits=10, decimal_places=2, read_only=True
    )
    status=serializers.CharField(source="order.status", read_only=True)
    items=OrderItemsOutputSerializer(source="order.items", many=True, read_only=True)
    
    class Meta:
        model = Bill
        fields = [
            "public_token",
            "order_number",
            "restaurant_name",
            "restaurant_gstin",
            "status",
            "items",
            "subtotal_amount",
            "tax_amount",
            "tax_breakdown_snapshot",
            "total_amount",
            "generated_at",
        ]
        
class DiningTableSerializer(serializers.ModelSerializer):
    qr_url = serializers.SerializerMethodField()
    
    class Meta:
        model = DiningTable
        fields = ["id", "restaurant","table_code","qr_token","qr_url","is_active"]
        read_only_fields = ["id", "qr_token", "qr_url"]
    
    def get_qr_url(self, obj):
        return f"http://10.220.2.55:5173/menu?table={obj.qr_token}"