from django.db import models
from django.conf import settings
import uuid
from core.models import Restaurant

class DiningTable(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    restaurant = models.ForeignKey(
        Restaurant, on_delete=models.CASCADE, related_name="table"
    )
    table_code = models.CharField(max_length=15)
    qr_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    is_active = models.BooleanField(default=True)
    
    class Meta:
        constraints=[
            models.UniqueConstraint(
                fields=["restaurant", "table_code"], name = "unique_table_per_restaurant"
            )
        ]
    
    def __str__(self):
        return f"{self.restaurant.name} - {self.table_code}"
    
class OrderCounter(models.Model):
    restaurant = models.ForeignKey(Restaurant, on_delete=models.CASCADE)
    counter_key = models.CharField(max_length=40)
    last_req = models.PositiveIntegerField(default=0)
    
    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["restaurant", "counter_key"], name="unique_counter_key"
            )
        ]
        
class Order(models.Model):
    class OrderMode(models.TextChoices):
        DINE_IN = "DINE_IN", "Dine-In"
        TAKEAWAY = "TAKEAWAY", "Takeaway"
    
    class PaymentMethod(models.TextChoices):
        ONLINE = "ONLINE", "Online Payment"
        CASH_COUNTER = "CASH_COUNTER", "Cash at Counter"
        
    class Status(models.TextChoices):
        PAYMENT_PENDING = "PAYMENT_PENDING", "Payment Pending"
        AWAITING_CASH = "AWAITING_CASH", "Awaiting Cash"
        CONFIRMED = "CONFIRMED", "Confirmed"
        COMPLETED = "COMPLETED", "Completed"
        CANCELLED = "CANCELLED", "Cancelled"
        
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    restaurant = models.ForeignKey(
        Restaurant, on_delete=models.CASCADE, related_name = "orders"
    )
    orders_number = models.CharField(max_length=40, unique=True)
    table = models.ForeignKey(
        DiningTable, on_delete=models.SET_NULL, null = True, blank = True
    )
    
    order_mode = models.CharField(max_length=15, choices=OrderMode.choices)
    customer_phone = models.CharField(max_length=20, null=True, blank=True, db_index=True)
    customer_name = models.CharField(max_length=100, blank=True)
    Payment_method = models.CharField(max_length=20, choices=PaymentMethod.choices)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.PAYMENT_PENDING
    )
    idempotency_key = models.UUIDField(unique=True)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="created_orders",
    )
    subtotal_amount = models.DecimalField(max_digits=10, decimal_places = 2)
    tax_amount = models.DecimalField(max_digits=10, decimal_places = 2)
    total_amount = models.DecimalField(max_digits=10, decimal_places = 2)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    
    class Meta:
        indexes = [
            models.Index(fields=["restaurant", "-created_at"]),
            models.Index(fields=["restaurant", "status"])
        ]
    
    def __str__(self):
        return self.orders_number

class OrderItems(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name = "items")
    mongo_items_id = models.CharField(max_length=64)
    item_name_id = models.CharField(max_length=150)
    unit_price_snapshot = models.DecimalField(max_digits=10, decimal_places=2)
    quantity = models.PositiveIntegerField()
    customization_snapshot = models.JSONField(default=list, blank = True)
    line_total = models.DecimalField(max_digits=10, decimal_places=2)

class Payment(models.Model):
    class Provider(models.TextChoices):
        RAZORPAY = "RAZORPAY", "Razorpay"
        CASH = "CASH", "Cash"
    
    class Status(models.TextChoices):
        INITIATED = "INITIATED", "Initiated"
        CAPTURED = "CAPTURED", "Captured"
        FAILED = "FAILED", "Failed"
    
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.ForeignKey(Order, on_delete=models.CASCADE, related_name = "Payments")
    provider = models.CharField(max_length=20, choices=Provider.choices)
    gateway_order_id = models.CharField(max_length = 100, null=True, blank=True)
    gateway_payment_id = models.CharField(
        max_length=100, unique=True, null=True, blank=True
    )
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    status = models.CharField(
        max_length=20, choices=Status.choices, default=Status.INITIATED
    )
    paid_at = models.DateTimeField(null = True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
class Bill(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    order = models.OneToOneField(Order, on_delete=models.CASCADE, related_name="bill")
    public_token = models.UUIDField(default=uuid.uuid4, unique=True, editable=False)
    tax_breakdown_snapshot = models.JSONField(default=list)
    generated_at = models.DateTimeField(auto_now_add=True)
    