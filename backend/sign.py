import hashlib, hmac

order_id = "order_UFzczNf3Kh3ij5"          # initiate API ke response se
payment_id = "ac2efb1e-824e-45e8-9632-d8dcef234040"      # koi bhi dummy ID
secret = "3Okq7gyMKQvVCJ4rja6Ic8UX"    # wahi secret jo RestaurantPaymentConfig mein hai

sig = hmac.new(
    secret.encode(),
    f"{order_id}|{payment_id}".encode(),
    hashlib.sha256,
).hexdigest()

print("razorpay_signature:", sig)