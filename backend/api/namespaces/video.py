"""Video processing API namespace."""

from flask import request
from flask_restx import Namespace, Resource, fields

from ...utils.decorators import api_endpoint
from ...models.video import process_video_frame

video_ns = Namespace("video", description="Video processing operations")

frame_model = video_ns.model(
    "Frame",
    {
        "frame_data": fields.String(required=True, description="Base64 encoded frame data"),
        "frame_number": fields.Integer(required=True, description="Frame number in sequence"),
    },
)

processed_frame_model = video_ns.model(
    "ProcessedFrame",
    {
        "status": fields.String(description="Processing status"),
        "frame_number": fields.Integer(description="Processed frame number"),
        "features": fields.Raw(description="Extracted features"),
    },
)


@video_ns.route("/process")
class VideoProcessor(Resource):
    """Process video frames."""

    @video_ns.doc("process_video_frame")
    @video_ns.expect(frame_model)
    @video_ns.marshal_with(processed_frame_model)
    @api_endpoint
    def post(self):
        """Process a single video frame."""
        data = request.get_json(silent=True) or {}
        return process_video_frame(data)
