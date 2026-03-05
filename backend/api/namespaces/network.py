"""Network configuration API namespace."""

from flask_restx import Namespace, Resource, fields

from ...utils.decorators import api_endpoint
from ...models.network import get_network_info, set_network_config

network_ns = Namespace("network", description="Network configuration operations")

network_config_model = network_ns.model(
    "NetworkConfig",
    {
        "host": fields.String(required=True, description="Host IP address"),
        "port": fields.Integer(required=True, description="Port number"),
        "protocol": fields.String(description="Network protocol", enum=["tcp", "udp"]),
    },
)


@network_ns.route("/config")
class NetworkConfig(Resource):
    """Network configuration resource."""

    @network_ns.doc("get_network_config")
    @network_ns.marshal_with(network_config_model)
    @api_endpoint
    def get(self):
        """Get current network configuration."""
        return get_network_info()

    @network_ns.doc("update_network_config")
    @network_ns.expect(network_config_model)
    @network_ns.marshal_with(network_config_model)
    @api_endpoint
    def post(self):
        """Update network configuration."""
        data = network_ns.payload or {}
        return set_network_config(data)
