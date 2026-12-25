from rest_framework import serializers
from .models import RestaurantPaymentConfig
from .crypto import encrypt_secret

class RestaurantPaymentConfigSerializer(serializers.ModelSerializer):
    class Meta:
        model = RestaurantPaymentConfig
        fields = [
            "id",
            "restaurant",
            "gateway",
            "api_key",
            "api_secret",
            "is_enabled",
            "update_at"
        ]
        
        read_only_fields = ["id","restaurant", "updated_at"]
        extra_kwargs = {
            "api_secret": {"write_only": True}
        }
        
    def update(self, instance, validated_data):
        raw_secret = validated_data.pop("api_secret", None)
        if raw_secret is not None:
            instance.api_secret = encrypt_secret(raw_secret)
        return super().update(instance, validated_data)