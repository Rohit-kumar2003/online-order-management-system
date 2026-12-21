from django.conf import settings
from pymongo import MongoClient

_client = MongoClient(settings.MONGO_URI)
mongo_db = _client[settings.MONGO_DB_NAME]

menu_collection = mongo_db["menu_item"]