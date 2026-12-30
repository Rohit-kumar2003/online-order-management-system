from django.shortcuts import render
from datetime import datetime, timezone
from bson import ObjectId
from bson.errors import InvalidId
from django.core.cache import cache
from rest_framework import status
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response
from rest_framework.views import APIView

from core.cache import MENU_CACHE_TTL, invalidate_menu_caches, menu_cache_key
from core.models import Restaurant, RestaurantPaymentConfig
from core.mongo import menu_collection
from orders.models import DiningTable
from .serializers import MenuItemSerializer, StockToggleSerializer

from decimal import Decimal
from uuid import UUID


def _to_bson_safe(obj):
    if isinstance(obj, Decimal):
        return float(obj)
    if isinstance(obj, UUID):
        return str(obj)
    if isinstance(obj, dict):
        return {k: _to_bson_safe(v) for k, v in obj.items()}
    if isinstance(obj, list):
        return [_to_bson_safe(v) for v in obj]
    return obj

def _serializer_mongo_doc(doc:dict) -> dict:
    doc["id"] = str(doc.pop("_id"))
    return doc

class PublicMenuView(APIView):
    permission_classes = [AllowAny]
    
    def get(self, request):
        table_token = request.query_params.get("table_token")
        restaurant_id = request.query_params.get("restaurant_id")
        category = request.query_params.get("category")
        search = request.query_params.get("q")
        
        table_info = None
        restaurant = None
        
        if table_token:
            table = (
                DiningTable.objects.select_related("restaurant")
                .filter(qr_token=table_token, is_active=True)
                .first()
            )
            if not table:
                return Response(
                    {"error":{"code":"INVALID_TABLE", "message":"Invalid QR table token."}},
                    status=status.HTTP_404_NOT_FOUND
                )
            restaurant = table.restaurant
            table_info = {"table_code": table.table_code, "table_token":str(table.qr_token)}
        
        else:
            if restaurant_id:
                restaurant = Restaurant.objects.filter(id=restaurant_id).first()
            else:
                restaurant = Restaurant.objects.first()
            if not restaurant:
                return Response(
                    {"error":{"code":"NO_RESTAURANT", "message":"Restaurant not configured"}},
                    status=status.HTTP_404_NOT_FOUND
                )
        cache_key = menu_cache_key(str(restaurant.id))
        items = cache.get(cache_key)
        if items is None:
            docs = menu_collection.find(
                {"restaurant_id":str(restaurant.id), "is_active": True}
            )
            items = [_serializer_mongo_doc(doc) for doc in docs]
            cache.set(cache_key, items, timeout=MENU_CACHE_TTL)
            
        #Lightweight in-memory filtering after cache hit
        if category:
            items = [i for i in items if i.get("category", ""). lower() == category.lower()]
        
        if search:
            q = search.lower()
            items = [i for i in items if q in i.get("name", "").lower()]
        
        payment_config = RestaurantPaymentConfig.objects.filter(
            restaurant=restaurant, is_enabled=True
        ).first()
        online_payment_enabled = bool(
            payment_config
            and payment_config.gateway != RestaurantPaymentConfig.Gateway.NONE
        )
        
        return Response(
            {
                "restaurant":{
                    "id": str(restaurant.id), 
                    "name":restaurant.name,
                    "gst_rate": float(restaurant.gst_rate or 0),
                    "online_payment_enabled": online_payment_enabled,
                    },
                "table":table_info,
                "items":items
            }
        )

class AdminMenuCreateView(APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self,request):
        data = request.data.copy()
        if hasattr(request.user, "restaurant_id") and request.user.restaurant_id:
            data["restaurant_id"] = str(request.user.restaurant_id)
        else:
            return Response(
                {
                    "error":"No restaurant is linked to this staff account."
                },status=status.HTTP_403_FORBIDDEN
            )
        serializer = MenuItemSerializer(data=data)
        serializer.is_valid(raise_exception=True)
        doc = _to_bson_safe(serializer.validated_data)
        
        doc["is_active"] = True
        doc["schema_version"] = 1
        doc["updated_at"] = datetime.now(timezone.utc).isoformat()
        
        result = menu_collection.insert_one(doc)
        invalidate_menu_caches(doc["restaurant_id"])
        
        doc["id"] = str(result.inserted_id)
        doc.pop("_id",None) 
        return Response(doc, status=status.HTTP_201_CREATED)

class AdminMenuDetailsView(APIView):
    permission_classes = [IsAuthenticated]
    
    def _get_object_id(self, item_id: str):
        try:
            return ObjectId(item_id)
        except InvalidId:
            return None
    
    def patch(self, request, item_id: str):
        oid = self._get_object_id(item_id)
        if not oid:
            return Response({"error":{"code": "INVALID_ID", "message":"Invalid item ID"}}, status=404)
        existing = menu_collection.find_one({"_id": oid, "is_active": True})
        if not existing:
            return Response({"error":{"code":"NOT_FOUND", "message":"Menu items not found."}}, status=404)
        
        updates = dict(request.data)
        if "base_price" in updates:
            updates["base_price"] = float(updates["base_price"])
        if "variants" in updates and isinstance(updates["variants"], list):
            updates["variants"] =[
                {
                    "label": str(v.get("label","")).strip(),
                    "price": float(v.get("price", 0)),
                }
                for v in updates["variants"]
                if v.get("label") and v.get("price") is not None
            ]
        
        updates["updated_at"] = datetime.now(timezone.utc).isoformat()
        
        menu_collection.update_one({"_id": oid}, {"$set":updates})
        invalidate_menu_caches(existing["restaurant_id"])
        
        updated = menu_collection.find_one({"_id":oid})
        return Response(_serializer_mongo_doc(updated))
    
    def delete(self,request, item_id: str):
        oid = self._get_object_id(item_id)
        if not oid:
            return Response({
                "error":{"code":"INVALID_ID", "message":"Invalid item ID."}
            }, status=400)
        existing = menu_collection.find_one({"_id":oid, "is_active": True})
        if not existing:
            return Response({
                "error":{"code":"NOT_FOUND", "message":"Menu items not found"}
            }, status=404)
        
        menu_collection.update_one(
            {"_id": oid},
            {"$set":{"is_active":False, "updated_at":datetime.now(timezone.utc).isoformat()}}
        )
        
        invalidate_menu_caches(existing["restaurant_id"])
        return Response(status=status.HTTP_204_NO_CONTENT)
    
class AdminStockToggleView(APIView):
    permission_classes = [IsAuthenticated]
    
    def patch(self, request, item_id: str):
        try:
            oid = ObjectId(item_id)
        except InvalidId:
            return Response({"error":{"code":"INVALID_ID", "message": "Invalid item ID."}}, status=400)
        serializer = StockToggleSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        
        existing = menu_collection.find_one({"_id": oid, "is_active": True})
        if not existing:
            return Response({
                "error":{
                    "code": "NOT_FOUND", "message":"Menu item not found."
                },
            }, status=404)
        
        menu_collection.update_one(
            {"_id": oid},
            {
                "$set":{
                    "is_in_stock": serializer.validated_data["is_in_stock"],
                    "updated_at": datetime.now(timezone.utc).isoformat()
                }
            }
        )
        invalidate_menu_caches(existing["restaurant_id"])
        return Response(
            {"id":item_id, "is_in_stock":serializer.validated_data["is_in_stock"]}
        )
        
        