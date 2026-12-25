from django.urls import path
from .views import AdminPaymentConfigView

urlpatterns = [
    path("admin/restaurants/<uuid:restaurant_id>/payment-config/",
         AdminPaymentConfigView.as_view(),
         name="admin-payment-config"
         
         )
]
