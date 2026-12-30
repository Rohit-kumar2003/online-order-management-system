from decimal import Decimal, InvalidOperation
from rest_framework import status
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from .models import Restaurant, RestaurantPaymentConfig
from .serializers import RestaurantPaymentConfigSerializer

class AdminPaymentConfigView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request, restaurant_id):
        restaurant = Restaurant.objects.filter(id=restaurant_id).first()
        if not restaurant:
            return Response(
                {
                    "error":{"code":"RESTAURANT_NOT_FOUND", "message":"Restaurant not found"}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        
        config, _ = RestaurantPaymentConfig.objects.get_or_create(restaurant=restaurant)
        return Response(
            RestaurantPaymentConfigSerializer(config).data,
            status=status.HTTP_200_OK,
        )
    
    def put(self, request, restaurant_id):
        restaurant = Restaurant.objects.filter(id=restaurant_id).first()
        if not restaurant:
            return Response (
                {
                    "error": {"code":"RESTAURANT_NOT_FOUND", "message":"Restaurant not found."}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        config, _ = RestaurantPaymentConfig.objects.get_or_create(restaurant=restaurant)
        serializer = RestaurantPaymentConfigSerializer(
            config, data=request.data, partial=True
            )
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_200_OK)
    
class AdminRestaurantSettingsView(APIView):
    permission_classes = [IsAuthenticated]
    
    def _get_restaurant(self, user):
        if getattr(user, "restaurant_id", None):
            return Restaurant.objects.filter(id=user.restaurant_id).first()
        return Restaurant.objects.first()
    
    def get(self, request):
        restaurant = self._get_restaurant(request.user)
        if not restaurant:
            return Response(
                {
                    "error":{"code":"NOT_FOUND", "message":"Restaurant not found."}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        return Response(
            {
                "id": str(restaurant.id),
                "name": restaurant.name,
                "gst_rate": str(restaurant.gst_rate),
            }, status=status.HTTP_200_OK,
        )
    
    def patch(self, request):
        if not (request.user.is_staff or request.user.is_superuser):
            return Response(
                {
                    "error":{"code":"FORBIDDEN", "message":"Only admin can update setting."}
                }, status=status.HTTP_403_FORBIDDEN,
            )
        restaurant = self._get_restaurant(request.user)
        if not restaurant:
            return Response(
                {
                    "error":{"code":"NOT_FOUND", "message":"Restaurant not found."}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        
        raw_gst = request.data.get("gst_rate")
        if raw_gst is None:
            return Response(
                {
                    "error":{"code":"VALIDATION_ERROR", "message":"gst_rate is required."}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        
        try:
            gst_rate = Decimal(str(raw_gst))
        except InvalidOperation:
            return Response(
                {
                    "error":{"code":"VALIDATION_ERROR", "message":"Invalid GST rate."}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        if gst_rate < Decimal("0") or gst_rate > Decimal("50"):
            return Response(
                {
                    "error":{"code":"VALIDATION_ERROR", "message":"GST rate must be between 0 and 28."}
                },status=status.HTTP_400_BAD_REQUEST,
            )
        restaurant.gst_rate = gst_rate
        restaurant.save(update_fields=["gst_rate"])
        
        return Response(
            {
                "id": str(restaurant.id),
                "name": restaurant.name,
                "gst_rate": str(restaurant.gst_rate),
            }, status=status.HTTP_200_OK
        )