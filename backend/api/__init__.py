"""API package initialization for MDVSC."""

from flask import Blueprint
from flask_restx import Api


blueprint = Blueprint("api", __name__)

api = Api(
    blueprint,
    version="1.0",
    title="MDVSC API",
    description="API for Model Division Video Semantic Communication",
    doc="/api/docs/",
    default="mdvsc",
    default_label="MDVSC endpoints",
)

# Import namespaces lazily to avoid circular imports
from .namespaces.video import video_ns  # noqa: E402
from .namespaces.network import network_ns  # noqa: E402
from .namespaces.model import model_ns  # noqa: E402

api.add_namespace(video_ns)
api.add_namespace(network_ns)
api.add_namespace(model_ns)


@api.errorhandler
def default_error_handler(error):
    """Return JSON response for unhandled API errors."""
    message = getattr(error, "description", str(error))
    status_code = getattr(error, "code", 500)
    return {"status": "error", "message": message}, status_code
