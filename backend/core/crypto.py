from cryptography.fernet import Fernet
from django.conf import settings

def _get_frenet() -> Fernet:
    key = settings.PAYMENT_SECRET_ENCRYPTION_KEY
    if not key:
        raise ValueError("PAYMENT_SCERET_KEY is not set in environment.")
    return Fernet(key.encode())

def encrypt_secret(plain_text: str) -> str:
    if not plain_text:
        return ""
    return _get_frenet().encrypt(plain_text.encode()).decode()

def decrypt_secret(encrypted_text: str) -> str:
    if not encrypted_text:
        return ""
    return _get_frenet().decrypt(encrypted_text.encode()).decode()