from django.core.cache import cache

MENU_CACHE_TTL = 300

def menu_cache_key(restaurant_id: str) -> str:
    return f'menu:public:{restaurant_id}'

def invalidate_menu_caches(restaurant_id: str) -> None:
    cache.delete(menu_cache_key(str(restaurant_id)))