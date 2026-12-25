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
from core.models import Restaurant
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
        
        return Response(
            {
                "restaurant":{"id": str(restaurant.id), "name":restaurant.name},
                "table":table_info,
                "items":items
            }
        )

class AdminMenuCreateView(APIView):
    permission_classes = [IsAuthenticated]
    
    def post(self,request):
        serializer = MenuItemSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = _to_bson_safe(serializer.validated_data)
        
        # data["restaurant_id"] = str(data["restaurant_id"])
        # data["base_price"] = float(data["base_price"])
        # for group in data.get("customizations", []):
        #     for opt in group.get("option", []):
        #         if "price_delta" in opt:
        #             opt["price_data"] = float(opt["price_delta"])
        
        data["is_active"] = True
        data["schema_version"] = 1
        data["update_at"] = datetime.now(timezone.utc).isoformat()
        
        result = menu_collection.insert_one(data)
        invalidate_menu_caches(data["restaurant_id"])
        
        data["id"] = str(result.inserted_id)
        data.pop("_id",None) 
        return Response(data, status=status.HTTP_201_CREATED)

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
        updates["update_at"] = datetime.now(timezone.utc).isoformat()
        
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
            {"$set":{"is_active":False, "Update_at":datetime.now(timezone.utc).isoformat()}}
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
        
        