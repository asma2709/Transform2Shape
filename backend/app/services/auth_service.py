import hashlib
import hmac
import json
import os
import secrets
import threading
import uuid
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Optional

import jwt

from app.config import settings


def _utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _get_or_create_local_jwt_secret() -> str:
    env_secret = os.environ.get("LOCAL_AUTH_SECRET", "").strip()
    if env_secret:
        return env_secret

    secret_file = settings.output_path / ".local_jwt_secret"
    if secret_file.is_file():
        existing = secret_file.read_text(encoding="utf-8").strip()
        if existing:
            return existing

    generated = secrets.token_urlsafe(48)
    secret_file.write_text(generated, encoding="utf-8")
    return generated


def _hash_password(password: str, salt_hex: Optional[str] = None) -> str:
    salt = bytes.fromhex(salt_hex) if salt_hex else os.urandom(16)
    derived = hashlib.scrypt(
        password.encode("utf-8"),
        salt=salt,
        n=2**14,
        r=8,
        p=1,
        dklen=32,
    )
    return f"{salt.hex()}:{derived.hex()}"


def _verify_password(password: str, stored_hash: str) -> bool:
    try:
        salt_hex, expected_hex = stored_hash.split(":", 1)
    except ValueError:
        return False
    candidate_hash = _hash_password(password, salt_hex=salt_hex)
    return hmac.compare_digest(candidate_hash, stored_hash)


class LocalAuthService:
    """Thread-safe local user store with salted scrypt password hashing and JWT issuance."""

    def __init__(self) -> None:
        self._lock = threading.Lock()
        self._users_path: Path = settings.output_path / "local_users.json"
        self._users: dict[str, dict[str, Any]] = {}
        self._load()

    def _load(self) -> None:
        if self._users_path.is_file():
            try:
                data = json.loads(self._users_path.read_text(encoding="utf-8"))
                self._users = data.get("users", {})
            except (OSError, json.JSONDecodeError):
                self._users = {}

    def _save(self) -> None:
        self._users_path.write_text(
            json.dumps({"users": self._users}, indent=2),
            encoding="utf-8",
        )

    def _issue_token(self, user: dict[str, Any]) -> str:
        secret = _get_or_create_local_jwt_secret()
        now = datetime.now(timezone.utc)
        payload = {
            "sub": user["id"],
            "email": user["email"],
            "user_metadata": {"full_name": user["full_name"]},
            "aud": "authenticated",
            "iss": "transform2shape-local",
            "iat": int(now.timestamp()),
            "exp": int((now + timedelta(days=7)).timestamp()),
        }
        return jwt.encode(payload, secret, algorithm="HS256")

    def verify_local_token(self, token: str) -> dict[str, Any]:
        secret = _get_or_create_local_jwt_secret()
        return jwt.decode(
            token,
            secret,
            algorithms=["HS256"],
            audience="authenticated",
        )

    def signup(self, *, full_name: str, email: str, password: str) -> dict[str, Any]:
        normalized_email = email.strip().lower()
        with self._lock:
            for existing in self._users.values():
                if existing["email"].lower() == normalized_email:
                    raise ValueError("An account with this email already exists.")

            user_id = str(uuid.uuid4())
            now = _utc_now_iso()
            user = {
                "id": user_id,
                "email": normalized_email,
                "full_name": full_name.strip(),
                "password_hash": _hash_password(password),
                "created_at": now,
                "updated_at": now,
            }
            self._users[user_id] = user
            self._save()

        token = self._issue_token(user)
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": self._public_user(user),
        }

    def login(self, *, email: str, password: str) -> dict[str, Any]:
        normalized_email = email.strip().lower()
        with self._lock:
            matched = None
            for user in self._users.values():
                if user["email"].lower() == normalized_email:
                    matched = user
                    break

        if not matched or not _verify_password(password, matched["password_hash"]):
            raise PermissionError("Invalid email or password.")

        token = self._issue_token(matched)
        return {
            "access_token": token,
            "token_type": "bearer",
            "user": self._public_user(matched),
        }

    def get_user(self, user_id: str) -> Optional[dict[str, Any]]:
        with self._lock:
            user = self._users.get(user_id)
            return self._public_user(user) if user else None

    def update_profile(self, user_id: str, full_name: str) -> Optional[dict[str, Any]]:
        with self._lock:
            user = self._users.get(user_id)
            if not user:
                return None
            user["full_name"] = full_name.strip()
            user["updated_at"] = _utc_now_iso()
            self._save()
            return self._public_user(user)

    @staticmethod
    def _public_user(user: dict[str, Any]) -> dict[str, Any]:
        return {
            "id": user["id"],
            "email": user["email"],
            "user_metadata": {"full_name": user["full_name"]},
            "created_at": user["created_at"],
        }


local_auth_service = LocalAuthService()
