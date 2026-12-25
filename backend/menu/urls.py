from django.urls import path
from .views import (
    AdminMenuCreateView,
    AdminMenuDetailsView,
    AdminStockToggleView,
    PublicMenuView
)

urlpatterns = [
   path("menu/", PublicMenuView.as_view(), name="public-menu"),
   path("admin/menu/", AdminMenuCreateView.as_view(), name="admin-menu-create"),
   path("admin/menu/<str:item_id>/", AdminMenuDetailsView.as_view(), name="admin-menu-detail"),
   path("admin/menu/<str:item_id>/stock/", AdminStockToggleView.as_view(), name="admin-menu-stock"),
]