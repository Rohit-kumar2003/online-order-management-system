from rest_framework import serializers

class CustomizationOptionSerializer(serializers.Serializer):
    name = serializers.CharField(max_length=80)
    price_delta = serializers.DecimalField(max_digits=8, decimal_places=2, default=0)

class CustomizationGroupSerializer(serializers.Serializer):
    group = serializers.CharField(max_length=80)
    required=serializers.BooleanField(default=True)
    max_select = serializers.IntegerField(min_value=1, default=1)
    options = CustomizationOptionSerializer(many=True)
class MenuVariantSerializer(serializers.Serializer):
    label = serializers.CharField(max_length=50)
    price = serializers.DecimalField(max_digits=10, decimal_places=2)

class MenuItemSerializer(serializers.Serializer):
    restaurant_id = serializers.UUIDField()
    name= serializers.CharField(max_length=150)
    category = serializers.CharField(max_length=80)
    description = serializers.CharField(allow_blank=True, required=False, default="")
    base_price = serializers.DecimalField(max_digits=10, decimal_places=2, min_value=0)
    variants = MenuVariantSerializer(many=True, required=False, default=list)
    is_in_stock = serializers.BooleanField(default=True)
    is_veg = serializers.BooleanField(default=True)
    image_url = serializers.URLField(allow_blank=True, required=False, default="")
    tags = serializers.ListField(
        child=serializers.CharField(max_length=40), required=False, default=list
    )
    allergens= serializers.ListField(
        child=serializers.CharField(max_length=40), required=False, default=list
    )
    customizations = CustomizationGroupSerializer(many=True, required=False, default=list)


class StockToggleSerializer(serializers.Serializer):
    is_in_stock=serializers.BooleanField()