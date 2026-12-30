import uuid
import io
import qrcode
from django.http import HttpResponse
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView
from django.conf import settings

from core.models import Restaurant, RestaurantPaymentConfig
from .serializers import CreateOrderSerializer, OrderOutputSerializer
from .models import (
    Order,
    Bill,
    DiningTable,
    )
from .serializers import (
    CreateOrderSerializer,
    OrderOutputSerializer,
    OrderStatusUpdateSerializer,
    PublicBillSerializer,
    DiningTableSerializer,
)
from .services import (
    create_order_atomic, 
    update_order_status,
    confirm_cash_payment,
    get_admin_analytics,
    initiate_online_payment,
    verify_razorpay_payment,
    )



class CreateOrderView(APIView):
    permission_classes = [AllowAny]
    
    def post(self, request):
        # read and validate Idempotency-key
        raw_key = request.headers.get("Idempotency-Key")
        if not raw_key:
            return Response(
                {
                    "error":{
                        "code": "MISSING_IDEMPOTENCY_KEY",
                        "message":"Idempotency-key header (UUID) is required",
                    }
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            idempotency_key = uuid.UUID(raw_key)
        except ValueError:
            return Response(
                {
                    "error":{
                        "code":"INVALID_IDEMPOTENCY_KEY",
                        "message":"Idempotency-Key must be valid UUID"
                    }
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        
        #validate request body
        serializer = CreateOrderSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        try:
            order, created = create_order_atomic(
                serializer.validated_data,idempotency_key=idempotency_key
            )
        except Restaurant.DoesNotExist:
            return Response(
                {
                    "error":{
                        "code":"RESTAURANT_NOT_FOUND",
                        "message":"Restaurant not Found."
                    }
                },
                status=status.HTTP_404_NOT_FOUND,
            )
        except ValueError as exc:
            return Response(
                {
                    "error":{"code":"ORDER_VALIDATION_ERROR", "message": str(exc)}
                },
                status=status.HTTP_400_BAD_REQUEST,
            )
        
        response_status = status.HTTP_201_CREATED if created else status.HTTP_200_OK
        output = OrderOutputSerializer(order).data
        return Response(output, status=response_status)
    

class OrderDetailView(APIView):
    permission_classes = [AllowAny]
    
    def get(self, request, order_id):
        order = (
            Order.objects.filter(id=order_id)
            .prefetch_related("items")
            .select_related("bill")
            .first()
        )
        if not order:
            return Response(
                {
                    "error":{"code":"ORDER_NOT_FOUND", "message":"Order not found."}
                }, status=status.HTTP_404_NOT_FOUND
            )
        return Response(OrderOutputSerializer(order).data, status=status.HTTP_200_OK)

class AdminOrderListView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        queryset = (
            Order.objects.all()
            .prefetch_related('items')
            .select_related("bill")
            .order_by("-created_at")
        )
        status_param = request.query_params.get("status")
        if status_param:
            queryset=queryset.filter(status=status_param.upper())
        
        return Response(
            OrderOutputSerializer(queryset, many=True).data,
            status=status.HTTP_200_OK,
        )

class AdminOrderStatusUpdateView(APIView):
    permission_classes = [IsAuthenticated]
    
    def patch(self, request, order_id):
        order = (
            Order.objects.filter(id=order_id)
            .prefetch_related("items")
            .select_related("bill")
            .first()
        )
        if not order:
            return Response(
                {
                    "error":{"code":"ORDER_NOT_FOUND", "message":"Order not found."}
                },
                status=status.HTTP_404_NOT_FOUND,
            )
        serializer = OrderStatusUpdateSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        new_status = serializer.validated_data["status"]
        
        if new_status == Order.Status.CANCELLED:
            if not (request.user.is_staff or request.user.is_superuser):
                return Response(
                    {
                        "error":{
                            "code":"FORBIDDEN",
                            "message":"Only admin can cancel orders.",
                        }
                    },
                    status=status.HTTP_403_FORBIDDEN,
                )
        
        try:
            updated_order = update_order_status(
                order, new_status
            )
        except ValueError as exc:
            return Response(
                {
                    "error":{"code":"INVALID_STATUS_TRANSITION", "message": str(exc)}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            OrderOutputSerializer(updated_order).data,
            status=status.HTTP_200_OK,
        )

class AdminConfirmCashPaymentView(APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self, request, order_id):
        order = Order.objects.filter(id=order_id).first()
        if not order:
            return Response(
                {
                    "error":{"code":"ORDER_NOT_FOUND", "message":"Order not found"}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        try:
            payment = confirm_cash_payment(order)
        except ValueError as exc:
            return Response(
                {
                    "error":{"code":"PAYMENT_ERROR", "message":str(exc)}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        return Response(
            {
                "payment_id":str(payment.id),
                "order_id":str(order.id),
                "order_number": order.orders_number,
                "amount":str(payment.amount),
                "status":payment.status,
                "order_status":order.status,
                "paid_at":payment.paid_at
            },
            status=status.HTTP_200_OK,
        )

class PublicBillView(APIView):
    permission_classes = [AllowAny]
    
    def get(self, request, public_token):
        bill = (
            Bill.objects.filter(public_token=public_token)
            .select_related("order", "order__restaurant")
            .prefetch_related("order__items")
            .first()
        )
        if not bill:
            return Response(
                {
                    "error":{"code":"BILL_NOT_FOUND", "message":"Bill not found"}
                },
                status=status.HTTP_404_NOT_FOUND,
            )
        return Response(PublicBillSerializer(bill).data, status=status.HTTP_200_OK)

class AdminDiningTableListCreateView(APIView):
    permission_classes = [IsAuthenticated]

    def get(self, request):
        tables = DiningTable.objects.filter(
            restaurant_id=request.user.restaurant_id
        ).order_by("table_code")
        serializer = DiningTableSerializer(tables, many=True)
        return Response(serializer.data)

    def post(self, request):
        data = request.data.copy()
        if not getattr(request.user, "restaurant_id", None):
            return Response(
                {"error": "No restaurant is linked to this account."},
                status=status.HTTP_403_FORBIDDEN,
            )
        data["restaurant"] = str(request.user.restaurant_id)

        serializer = DiningTableSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data, status=status.HTTP_201_CREATED)
    
class AdminDiningTableDetailView(APIView):
    permission_classes = [IsAuthenticated]

    def patch(self, request, table_id):
        table = DiningTable.objects.filter(
            id=table_id,
            restaurant_id=request.user.restaurant_id,
        ).first()
        if not table:
            return Response(
                {
                    "error": {
                        "code": "TABLE_NOT_FOUND",
                        "message": "Table not found.",
                    }
                },
                status=status.HTTP_404_NOT_FOUND,
            )

        is_active = request.data.get("is_active")
        if is_active is not None:
            if not isinstance(is_active, bool):
                return Response(
                    {
                        "error": {
                            "code": "INVALID_FIELD",
                            "message": "is_active must be a boolean.",
                        }
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
            table.is_active = is_active
            table.save(update_fields=["is_active"])

        return Response(DiningTableSerializer(table).data, status=status.HTTP_200_OK)

class ResolveTableQRView(APIView):
    permission_classes = [AllowAny]
    
    def get(self, request, qr_token):
        table = DiningTable.objects.filter(
            qr_token=qr_token, is_active=True
        ).select_related("restaurant").first()
        if not table:
            return Response(
                {
                    "error":{"code":"INVALID_QR", "message":"Table QR not found or inactive"}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        
        payment_config = RestaurantPaymentConfig.objects.filter(
            restaurant=table.restaurant, is_enabled=True
        ).first()
        online_enable = bool(
            payment_config and payment_config.gateway != RestaurantPaymentConfig.Gateway.NONE
        )
        
        
        return Response(
            {
                "table_id":str(table.id),
                "table_code":table.table_code,
                "restaurant_id":str(table.restaurant.id),
                "restaurant_name": table.restaurant.name,
                "online_payment_enabled": online_enable,
            },
            status=status.HTTP_200_OK,
        )

class AdminTableQRImageView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request, table_id):
        table = DiningTable.objects.filter(id=table_id).first()
        if not table:
            return Response(
                {
                    "error":{"code": "TABLE_NOT_FOUND", "message":"Table not found."}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        base_url = settings.FRONTEND_BASE_URL.rstrip("/")
        qr_url = f"https://online-order-management-system.vercel.app/menu?table={table.qr_token}"
        
        img = qrcode.make(qr_url)
        buffer = io.BytesIO()
        img.save(buffer, format="PNG")
        buffer.seek(0)
        
        response = HttpResponse(buffer.getvalue(), content_type="image/png")
        response["Content-Disposition"] = (
            f'inline; filename="table_{table.table_code}_qr.png"'
        )
        return response

class AdminAnalyticsView(APIView):
    permission_classes = [IsAuthenticated]
    
    def get(self, request):
        restaurant_id = request.query_params.get("restaurant_id")
        data = get_admin_analytics(restaurant_id=restaurant_id)
        return Response(data, status=status.HTTP_200_OK)
    
class InitiatePaymentView(APIView):
    permission_classes = [AllowAny]
    
    def post(self, request, order_id):
        order = (
            Order.objects.filter(id=order_id)
            .select_related("restaurant")
            .first()
        )
        
        if not order:
            return Response(
                {
                    "error":{"code":"ORDER_NOT_FOUND", "message":"Order not found"}
                }, status=status.HTTP_404_NOT_FOUND,
            )
        
        try:
            data = initiate_online_payment(order)
        except ValueError as exc:
            return Response(
                {
                    "error":{"code":"PAYMENT_INIT_ERROR", "message": str(exc)}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
            
        except Exception as exc:
            return Response(
                {
                    "error":{"code":"GATEWAY_ERROR", "message":str(exc)}
                }, status=status.HTTP_502_BAD_GATEWAY,
            )
        
        return Response(data, status=status.HTTP_200_OK)

class VerifyPaymentView(APIView):
    permission_classes = [AllowAny]
    
    def post(self, request, order_id):
        order = (
            Order.objects.filter(id=order_id)
            .select_related("restaurant")
            .first()
        )
        
        if not order:
            return Response(
                {
                    "error":{"code":"ORDER_NOT_FOUND", "message":"Order not found"}
                },status=status.HTTP_404_NOT_FOUND,
            )
        rzp_order_id = request.data.get("razorpay_order_id")
        rzp_payment_id = request.data.get("razorpay_payment_id")
        rzp_signature = request.data.get("razorpay_signature")
        
        if not all([rzp_order_id, rzp_payment_id, rzp_signature]):
            return Response(
                {
                    "error":{
                        "code":"MISSING_FIELDS",
                        "message":"razorpay_order_id, razorpay_payment_id, and razorpay_signature are required."
                    }
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        try:
            payment = verify_razorpay_payment(
                order, rzp_order_id, rzp_payment_id, rzp_signature 
            )
        except Exception as exc:
            return Response(
                {
                    "error":{"code":"VERIFICATION_FAILED", "message":str(exc)}
                }, status=status.HTTP_400_BAD_REQUEST,
            )
        
        return Response(
            {
                "payment_id": str(payment.id),
                "order_id": str(order.id),
                "order_number": order.orders_number,
                "status": payment.status,
                "order_status": order.status
            }, status=status.HTTP_200_OK,
        )