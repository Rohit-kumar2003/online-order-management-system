from django.urls import path
from .views import (
    CreateOrderView,
    AdminOrderListView,
    AdminOrderStatusUpdateView,
    OrderDetailView,
    PublicBillView,
    AdminConfirmCashPaymentView,
    AdminTableQRImageView,
    AdminDiningTableListCreateView,
    ResolveTableQRView,
    AdminAnalyticsView,
    VerifyPaymentView,
    InitiatePaymentView,
    AdminDiningTableDetailView,
    )

urlpatterns = [
    path("orders/", CreateOrderView.as_view(), name="create-order"),
    path("orders/<uuid:order_id>/", OrderDetailView.as_view(), name="order-detail"),
    path("admin/orders/", AdminOrderListView.as_view(), name="admin-order-list"),
    path("admin/orders/<uuid:order_id>/status/", AdminOrderStatusUpdateView.as_view(), name="admin-order-status-update"),
    path("admin/orders/<uuid:order_id>/confirm-cash/",AdminConfirmCashPaymentView.as_view(), name="admin-confirm-cash"),
    path("bills/<uuid:public_token>/", PublicBillView.as_view(), name="order-detail"),
    path("tables/resolve/<uuid:qr_token>/",ResolveTableQRView.as_view(), name="resolve-table=qr"),
    path("admin/tables/", AdminDiningTableListCreateView.as_view(), name="admin-tables"),
    path("admin/tables/<uuid:table_id>/qr-image/", AdminTableQRImageView.as_view(), name="admin-table-qr-image"),
    path("admin/analytics/", AdminAnalyticsView.as_view(), name="admin-analytics" ),
    path("orders/<uuid:order_id>/pay/initiate/",InitiatePaymentView.as_view(), name="initiate-payment"),
    path("orders/<uuid:order_id>/pay/verify/",VerifyPaymentView.as_view(), name="verify-payment"),
    path("admin/tables/<uuid:table_id>/", AdminDiningTableDetailView.as_view(), name="admin-table-detail")
]
