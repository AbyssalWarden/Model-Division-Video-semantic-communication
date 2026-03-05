"""Shared decorators for Flask endpoints."""

from functools import wraps

from error_handlers import APIError


def api_endpoint(func):
    """Decorator providing consistent API error handling."""

    @wraps(func)
    def wrapper(*args, **kwargs):
        try:
            return func(*args, **kwargs)
        except APIError:
            raise
        except Exception as exc:  # pylint: disable=broad-except
            raise APIError("An unexpected error occurred", status_code=500, payload={"detail": str(exc)}) from exc

    return wrapper
