import uuid
from django.contrib.auth.models import AbstractBaseUser, BaseUserManager, PermissionsMixin
from django.db import models
from django.utils import timezone

class UserManager(BaseUserManager):
    def create_user(self, username, password=None, role="ADMIN", restaurant=None, **extra_fields):
        if not username:
            raise ValueError("Username is required.")
        user = self.model(
            username=username,
            role=role,
            restaurant=restaurant,
            **extra_fields,
        )
        user.set_password(password)
        user.save(using=self._db)
        return user
    
    def create_superuser(self, username, password=None, **extra_fields):
        extra_fields.setdefault("is_staff", True)
        extra_fields.setdefault("is_superuser", True)
        extra_fields.setdefault("role", User.Role.ADMIN)
        return self.create_user(username, password, **extra_fields)
    
class User(AbstractBaseUser, PermissionsMixin):
    class Role(models.TextChoices):
        ADMIN = "ADMIN", "Admin"
        # Future mein yahan MANAGER, KITCHEN, WAITER add kar sakte ho

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    username = models.CharField(max_length=150, unique=True)
    role = models.CharField(max_length=20, choices=Role.choices, default=Role.ADMIN)
    restaurant = models.ForeignKey(
        "core.Restaurant",  # Apne Restaurant model ka exact app.Model path rakhna
        on_delete=models.CASCADE,
        null=True,   # Superuser ke liye null allowed
        blank=True,
        related_name="users",
    )
    created_at = models.DateTimeField(default=timezone.now)

    # Django Admin panel compatibility ke liye
    is_active = models.BooleanField(default=True)
    is_staff = models.BooleanField(default=False)

    objects = UserManager()

    USERNAME_FIELD = "username"
    REQUIRED_FIELDS = []

    class Meta:
        db_table = "users"

    def __str__(self):
        return f"{self.username} ({self.role})"