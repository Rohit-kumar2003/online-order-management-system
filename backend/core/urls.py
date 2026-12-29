from django.urls import path
from .views import (
    AdminPaymentConfigView,
    AdminRestaurantSettingsView,
    )

urlpatterns = [
    path("admin/restaurants/<uuid:restaurant_id>/payment-config/", AdminPaymentConfigView.as_view(), name="admin-payment-config"),
    path("admin/settings/", AdminRestaurantSettingsView.as_view(), name="admin-restaurant-setting")
]
