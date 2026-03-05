"""Model inference API namespace."""

from flask_restx import Namespace, Resource, fields

from ...utils.decorators import api_endpoint
from ...models.model import predict

model_ns = Namespace("model", description="Model inference operations")

model_input = model_ns.model(
    "ModelInput",
    {
        "data": fields.Raw(required=True, description="Input data for the model"),
    },
)

model_output = model_ns.model(
    "ModelOutput",
    {
        "prediction": fields.Raw(description="Model prediction"),
        "confidence": fields.Float(description="Prediction confidence"),
    },
)


@model_ns.route("/predict")
class ModelPredict(Resource):
    """Model prediction endpoint."""

    @model_ns.doc("model_predict")
    @model_ns.expect(model_input)
    @model_ns.marshal_with(model_output)
    @api_endpoint
    def post(self):
        """Get prediction from the model."""
        data = model_ns.payload or {}
        return predict(data)
