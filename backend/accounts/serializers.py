from rest_framework_simplejwt.serializers import TokenObtainPairSerializer


class CustomTokenObtainPairSerializer(TokenObtainPairSerializer):
    @classmethod
    def get_token(cls, user):
        token = super().get_token(user)
        token["role"] = user.role
        token["restaurant_id"] = str(user.restaurant_id) if user.restaurant_id else None
        return token

    def validate(self, attrs):
        data = super().validate(attrs)
        data["user"] = {
            "id": str(self.user.id),
            "username": self.user.username,
            "role": self.user.role,
            "restaurant_id": str(self.user.restaurant_id) if self.user.restaurant_id else None,
        }
        return data