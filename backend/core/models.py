from django.db import models
import uuid
from decimal import Decimal

class Restaurant(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    name = models.CharField(max_length=150)
    slug = models.SlugField(unique=True)
    phone = models.CharField(max_length=20, blank=True)
    address = models.TextField(blank=True)
    gstin = models.CharField(max_length=20, blank=True)
    gst_rate = models.DecimalField(
        max_digits=5,
        decimal_places=2,
        default=Decimal("5.00"),
        help_text="Total GST percentage (e.g., 5.00, 12.00, 18.00, 0.00)",
    )
    created_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return self.name

class TaxRule(models.Model):
    class AppliesTo(models.TextChoices):
        DINE_IN = "DINE_IN", "Dine-In"
        TAKEAWAY = "TAKEAWAY", "Takeaway"
        BOTH = "BOTH", "Both"
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    restaurant = models.ForeignKey(
        Restaurant, on_delete= models.CASCADE, related_name="tax_rule"
    )
    name = models.CharField(max_length=80)
    rate_percent = models.DecimalField(max_digits=5, decimal_places=2)
    is_optional = models.BooleanField(default=False)
    applied_to = models.CharField(
        max_length=15, choices=AppliesTo.choices, default=AppliesTo.BOTH
    )
    is_active = models.BooleanField(default=True)
    create_at = models.DateTimeField(auto_now_add=True)
    
    def __str__(self):
        return f"{self.name} ({self.rate_percent}%)"
    
class RestaurantPaymentConfig(models.Model):
    class Gateway(models.TextChoices):
        NONE = "NONE", "Cash Only (No Online Payment)"
        RAZORPAY = "RAZORPAY", "Razorpay"
        CASHFREE = "CASHFREE", "Cashfree"
        PHONEPE = "PHONEPE", "PhonePe"
        STRIPE = "STRIPE", "Stripe"
        
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    restaurant = models.OneToOneField(
        Restaurant,
        on_delete=models.CASCADE,
        related_name="payment_config",
    )
    gateway = models.CharField(
        max_length=20,
        choices=Gateway.choices,
        default=Gateway.NONE,
    )
    
    api_key = models.CharField(max_length=225, blank=True)
    api_secret = models.CharField(max_length=225, blank=True)
    is_enabled = models.BooleanField(default=False)
    update_at = models.DateTimeField(auto_now=True)
    
    def __str__(self):
        return f"{self.restaurant.name} - {self.gateway}"