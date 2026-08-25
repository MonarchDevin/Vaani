import os
import time
import av
from pathlib import Path
from typing import List

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
EXPORTS_DIR = BASE_DIR / "media" / "exports"
EXPORTS_DIR.mkdir(parents=True, exist_ok=True)

class VideoStitcher:
    @staticmethod
    def cleanup_old_exports(max_age_seconds: int = 7200, max_files: int = 20):
        """
        Cleans up exported videos older than max_age_seconds (default 2 hours)
        or maintains at most max_files to avoid unbounded disk usage.
        """
        try:
            if not EXPORTS_DIR.exists():
                return
            now = time.time()
            export_files = sorted(
                list(EXPORTS_DIR.glob("isl_export_*.mp4")),
                key=lambda p: p.stat().st_mtime
            )
            # Remove files older than max_age_seconds
            for p in export_files:
                if now - p.stat().st_mtime > max_age_seconds:
                    try:
                        p.unlink(missing_ok=True)
                    except Exception:
                        pass

            # If still more than max_files, delete oldest
            current_files = sorted(
                list(EXPORTS_DIR.glob("isl_export_*.mp4")),
                key=lambda p: p.stat().st_mtime
            )
            if len(current_files) > max_files:
                for p in current_files[:-max_files]:
                    try:
                        p.unlink(missing_ok=True)
                    except Exception:
                        pass
        except Exception as e:
            print(f"[VideoStitcher] Cleanup notice: {e}")

    @staticmethod
    def stitch_clips(clip_relative_paths: List[str]) -> str:
        """
        Concatenates multiple H.264 sign video clips into a single standalone MP4 file.
        Returns the relative URL path: /media/exports/isl_output_<timestamp>.mp4
        """
        if not clip_relative_paths:
            raise ValueError("No video clips provided to stitch.")

        VideoStitcher.cleanup_old_exports()
        EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
        filename = f"isl_export_{int(time.time())}.mp4"
        output_path = EXPORTS_DIR / filename

        output_container = av.open(str(output_path), mode="w")
        output_stream = output_container.add_stream("h264", rate=30)
        output_stream.width = 720
        output_stream.height = 720
        output_stream.pix_fmt = "yuv420p"
        output_stream.options = {"preset": "ultrafast", "crf": "23"}

        pts = 0

        for rel_path in clip_relative_paths:
            # Normalize path
            clean_rel = rel_path.lstrip("/")
            if clean_rel.startswith("media/"):
                full_clip_path = BASE_DIR / clean_rel
            else:
                full_clip_path = BASE_DIR / "media" / clean_rel

            if not full_clip_path.exists():
                full_clip_path = BASE_DIR / "media" / "clips" / "unknown.mp4"

            if not full_clip_path.exists():
                continue

            try:
                input_container = av.open(str(full_clip_path))
                for frame in input_container.decode(video=0):
                    # Ensure 720x720 yuv420p
                    if frame.width != 720 or frame.height != 720 or frame.format.name != "yuv420p":
                        frame = frame.reformat(width=720, height=720, format="yuv420p")
                    
                    frame.pts = pts
                    pts += 1
                    for packet in output_stream.encode(frame):
                        output_container.mux(packet)
                input_container.close()
            except Exception as clip_err:
                print(f"[VideoStitcher] Error processing clip '{full_clip_path}': {clip_err}")

        # Flush encoder
        for packet in output_stream.encode():
            output_container.mux(packet)

        output_container.close()
        return f"/media/exports/{filename}"

video_stitcher = VideoStitcher()
