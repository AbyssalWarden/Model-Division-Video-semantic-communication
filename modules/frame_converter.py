import io
import os
from pathlib import Path
from typing import Optional, Callable

import cv2
from decord import VideoReader, cpu
from PIL import Image


class FrameConverter:
    """Utility to convert uploaded videos into frame queues and optional disk dumps."""

    def __init__(self, video_dir: str, frames_dir: str, persist_frames: bool = True):
        self.video_dir = video_dir
        self.frames_dir = frames_dir
        self.persist_frames = persist_frames
        os.makedirs(self.video_dir, exist_ok=True)
        os.makedirs(self.frames_dir, exist_ok=True)

    def convert_and_queue(
        self,
        video_path: str,
        frame_queue,
        video_id: str,
        persist_override: Optional[bool] = None,
        on_frame_enqueued: Optional[Callable[[dict], None]] = None,
    ) -> int:
        """Read a video file, emit frames into the provided queue, and optionally save copies on disk.

        Args:
            video_path: Absolute path to the uploaded video file.
            frame_queue: Queue-like object supporting .put().
            video_id: Identifier that will be attached to each enqueued frame.
            persist_override: Optional flag to override default persistence behavior.

        Returns:
            The total number of frames that were enqueued.
        """
        if not os.path.exists(video_path):
            raise FileNotFoundError(f"Video not found: {video_path}")

        persist = self.persist_frames if persist_override is None else persist_override
        vr = VideoReader(video_path, ctx=cpu(0))
        total_frames = len(vr)
        frame_index = 0
        video_stem = Path(video_path).stem

        for frame in vr:
            frame_np = frame.asnumpy()  # RGB order

            if persist:
                frame_filename = f"{video_stem}_frame_{frame_index:05d}.png"
                frame_output_path = os.path.join(self.frames_dir, frame_filename)
                frame_bgr = cv2.cvtColor(frame_np, cv2.COLOR_RGB2BGR)
                cv2.imwrite(frame_output_path, frame_bgr)

            pil_image = Image.fromarray(frame_np)
            buffer = io.BytesIO()
            pil_image.save(buffer, format='PNG')
            payload = {
                'video_id': video_id,
                'frame_index': frame_index,
                'frame_bytes': buffer.getvalue(),
                'total_estimate': total_frames
            }
            frame_queue.put(payload)

            if on_frame_enqueued:
                on_frame_enqueued(payload)
            frame_index += 1

        return frame_index
