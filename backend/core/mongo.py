from django.conf import settings
from pymongo import MongoClient, ASCENDING

_client = MongoClient(settings.MONGO_URI, serverSelectionTimeoutMS=3000)
mongo_db = _client[settings.MONGO_DB_NAME]

menu_collection = mongo_db["menu_item"]

def ensure_mongo_indexes():
    # run once during setup or deployment 
    
    menu_collection.create_index(
        [
            ("restaurant_id", ASCENDING), ("is_active", ASCENDING)
        ],
        name="idx_menu_tenant_category_active"
    )
    menu_collection.create_index(
        [
            ("restaurant_id", ASCENDING), ("is_in_stock", ASCENDING)
        ],
        name="idx_menu_tenant_stock"
    )