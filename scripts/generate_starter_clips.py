import os
import av
import cv2
import numpy as np
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
VOCAB_FILE = BASE_DIR / "voice_to_gesture_mvp_artifacts" / "data" / "starter_vocabulary_150.txt"
CLIPS_DIR = BASE_DIR / "media" / "clips"

def create_sign_clip_h264(sign_id: str, label: str, output_path: str, fps=30, duration_sec=1.5, is_unknown=False):
    """
    Generates a 100% browser-compatible H.264 (yuv420p) video clip for an ISL sign
    with smooth animations, rich dark aesthetic gradient, and ISL typography.
    """
    width, height = 720, 720
    total_frames = int(fps * duration_sec)
    clean_label = label.replace("_", " ")

    # Open PyAV H264 MP4 container
    container = av.open(str(output_path), mode='w')
    stream = container.add_stream('h264', rate=fps)
    stream.width = width
    stream.height = height
    stream.pix_fmt = 'yuv420p'
    stream.options = {'preset': 'ultrafast', 'crf': '23'}

    for frame_idx in range(total_frames):
        frame = np.zeros((height, width, 3), dtype=np.uint8)
        
        # Color gradient
        for y in range(height):
            ratio = y / height
            if is_unknown:
                # Magenta/Amber caution gradient for unknown signs
                b = int(24 + 35 * ratio)
                g = int(14 + 18 * ratio)
                r = int(26 + 45 * ratio)
            else:
                b = int(24 + 24 * ratio)
                g = int(18 + 18 * ratio)
                r = int(12 + 14 * ratio)
            frame[y, :] = (b, g, r)

        # Glassmorphic central card
        card_x1, card_y1 = 70, 80
        card_x2, card_y2 = width - 70, height - 80
        
        sub_img = frame[card_y1:card_y2, card_x1:card_x2]
        glass_tint = np.full(sub_img.shape, (55, 38, 38) if is_unknown else (48, 38, 28), dtype=np.uint8)
        frame[card_y1:card_y2, card_x1:card_x2] = cv2.addWeighted(sub_img, 0.45, glass_tint, 0.55, 1.0)
        cv2.rectangle(frame, (card_x1, card_y1), (card_x2, card_y2), (120, 70, 70) if is_unknown else (100, 90, 70), 2)

        # Pulsing animation
        pulse = np.sin((frame_idx / total_frames) * np.pi * 2) * 12
        center_x, center_y = width // 2, height // 2 - 50
        radius = int(85 + pulse)
        
        circle_color = (180, 80, 240) if is_unknown else (245, 158, 11)
        border_color = (220, 100, 255) if is_unknown else (241, 102, 99)

        cv2.circle(frame, (center_x, center_y), radius + 8, border_color, 2)
        cv2.circle(frame, (center_x, center_y), radius, circle_color, -1)
        
        # Center Icon
        icon_text = "?" if is_unknown else "ISL"
        text_offset_x = 14 if is_unknown else 38
        cv2.putText(frame, icon_text, (center_x - text_offset_x, center_y + 20), 
                    cv2.FONT_HERSHEY_DUPLEX, 1.8 if is_unknown else 1.3, (15, 15, 15), 3, cv2.LINE_AA)

        # Sign ID Header Tag
        tag_color = (80, 45, 60) if is_unknown else (70, 55, 40)
        cv2.rectangle(frame, (card_x1 + 30, card_y1 + 25), (card_x1 + 240, card_y1 + 65), tag_color, -1)
        cv2.putText(frame, f"SIGN: {sign_id}", (card_x1 + 42, card_y1 + 52), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.65, (255, 200, 220) if is_unknown else (200, 230, 255), 2, cv2.LINE_AA)

        # Sign Label (Gloss)
        text_size = cv2.getTextSize(clean_label, cv2.FONT_HERSHEY_DUPLEX, 1.3, 2)[0]
        text_x = (width - text_size[0]) // 2
        text_y = height // 2 + 120
        cv2.putText(frame, clean_label, (text_x, text_y), 
                    cv2.FONT_HERSHEY_DUPLEX, 1.3, (255, 255, 255), 2, cv2.LINE_AA)

        # Subtitle
        sub_text = "[ UNKNOWN SIGN - FALLBACK GESTURE ]" if is_unknown else "[ INDIAN SIGN LANGUAGE GESTURE ]"
        sub_size = cv2.getTextSize(sub_text, cv2.FONT_HERSHEY_SIMPLEX, 0.55, 1)[0]
        sub_x = (width - sub_size[0]) // 2
        cv2.putText(frame, sub_text, (sub_x, text_y + 45), 
                    cv2.FONT_HERSHEY_SIMPLEX, 0.55, (220, 180, 200) if is_unknown else (180, 195, 210), 1, cv2.LINE_AA)

        # Progress bar
        progress_w = int((card_x2 - card_x1 - 40) * (frame_idx / total_frames))
        cv2.rectangle(frame, (card_x1 + 20, card_y2 - 35), (card_x1 + 20 + progress_w, card_y2 - 27), circle_color, -1)

        # Convert BGR to RGB for PyAV
        rgb_frame = cv2.cvtColor(frame, cv2.COLOR_BGR2RGB)
        video_frame = av.VideoFrame.from_ndarray(rgb_frame, format='rgb24')
        for packet in stream.encode(video_frame):
            container.mux(packet)

    for packet in stream.encode(None):
        container.mux(packet)
    container.close()

def generate_all_starter_clips(force=False):
    CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    
    # 1. Generate unknown.mp4 fallback clip
    unknown_clip_path = CLIPS_DIR / "unknown.mp4"
    if force or not unknown_clip_path.exists():
        print("Generating fallback 'unknown.mp4' clip...")
        create_sign_clip_h264("UNKNOWN", "UNKNOWN WORD", str(unknown_clip_path), is_unknown=True)

    if not VOCAB_FILE.exists():
        print(f"Vocab file not found at {VOCAB_FILE}")
        return

    with open(VOCAB_FILE, "r", encoding="utf-8") as f:
        lines = f.readlines()

    print(f"Generating browser-native H.264 video clips in: {CLIPS_DIR}")
    count = 0
    for line in lines:
        line = line.strip()
        if not line or "\t" not in line:
            continue
        parts = line.split("\t")
        sign_id = parts[0].strip()
        label = parts[1].strip()
        clip_path = CLIPS_DIR / f"{sign_id}_v1.mp4"
        
        if force or not clip_path.exists():
            create_sign_clip_h264(sign_id, label, str(clip_path))
            count += 1

    print(f"Successfully ensured clips in {CLIPS_DIR} (generated {count} new)!")

if __name__ == "__main__":
    generate_all_starter_clips(force=False)
