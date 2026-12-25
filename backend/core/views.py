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