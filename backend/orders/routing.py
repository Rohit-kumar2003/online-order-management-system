from django.urls import path
from .consumers import AdminOrdersConsumer

websocket_urlpatterns = [
    path("ws/admin/orders/<uuid:restaurant_id>/", AdminOrdersConsumer.as_asgi()),
]