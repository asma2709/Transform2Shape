from dataclasses import dataclass
from typing import Optional

import jwt
from fastapi import Header, HTTPException, status

from app.config import settings
from app.services.auth_service import local_auth_service

LOCAL_DEV_USER_ID = "00000000-0000-0000-0000-000000000001"


@dataclass
class AuthenticatedUser:
    id: str
    email: str
    full_name: str = ""
    is_local_dev: bool = False


def _extract_bearer_token(authorization: Optional[str]) -> Optional[str]:
    if not authorization:
        return None
    parts = authorization.strip().split(" ", 1)
    if len(parts) != 2 or parts[0].lower() != "bearer":
        return None
    return parts[1].strip() or None


def _user_from_payload(payload: dict) -> AuthenticatedUser:
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Token is missing user subject.",
        )

    metadata = payload.get("user_metadata") or {}
    return AuthenticatedUser(
        id=str(user_id),
        email=str(payload.get("email") or ""),
        full_name=str(metadata.get("full_name") or ""),
        is_local_dev=False,
    )


def verify_supabase_token(token: str) -> AuthenticatedUser:
    if not settings.supabase_jwt_secret.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Supabase JWT verification is not configured on the backend.",
        )

    try:
        payload = jwt.decode(
            token,
            settings.supabase_jwt_secret,
            algorithms=["HS256"],
            audience="authenticated",
        )
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication session has expired. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

    return _user_from_payload(payload)


def verify_local_token(token: str) -> AuthenticatedUser:
    try:
        payload = local_auth_service.verify_local_token(token)
    except jwt.ExpiredSignatureError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication session has expired. Please log in again.",
        ) from exc
    except jwt.InvalidTokenError as exc:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid authentication token.",
        ) from exc

    return _user_from_payload(payload)


async def get_current_user(
    authorization: Optional[str] = Header(default=None),
) -> AuthenticatedUser:
    """
    Validate the authenticated user via Supabase JWT (when configured) or
    local FastAPI JWT when a Bearer token is provided.
    """
    mode = settings.auth_mode.strip().lower()
    token = _extract_bearer_token(authorization)

    if mode == "supabase" or (mode == "auto" and settings.is_supabase_auth_configured):
        if not token:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication required. Please log in to continue.",
            )
        return verify_supabase_token(token)

    if token:
        return verify_local_token(token)

    return AuthenticatedUser(
        id=LOCAL_DEV_USER_ID,
        email="local-dev@transform2shape.local",
        full_name="Local Developer",
        is_local_dev=True,
    )
