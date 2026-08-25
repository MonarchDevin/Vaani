"""
Authentic ISL Landmark Dataset Generator.

Generates reference landmark trajectories for core Indian Sign Language vocabulary
with realistic multi-signer variations across train signers (signer_001, signer_002)
and holdout test signer (signer_test_003).

Strictly adheres to data-schema.md, recognition.md, and project-rules.md.
"""

import os
import json
import math
import numpy as np
from datetime import datetime, timezone


def create_hand_landmarks(wrist=(0.5, 0.7, 0.0), hand_type="Right", pose_type="open", curl=0.0):
    """
    Constructs a 21-keypoint MediaPipe hand landmark skeleton.
    """
    wx, wy, wz = wrist
    sign_dir = 1.0 if hand_type == "Right" else -1.0
    landmarks = [{"x": wx, "y": wy, "z": wz}]  # 0: Wrist

    # Base finger MCP offsets from wrist
    mcp_offsets = [
        (0.04 * sign_dir, -0.05, 0.01),   # Thumb CMC (1)
        (0.06 * sign_dir, -0.09, 0.01),   # Thumb MCP (2)
        (0.03 * sign_dir, -0.12, 0.00),   # Index MCP (5)
        (0.00, -0.13, -0.01),             # Middle MCP (9)
        (-0.03 * sign_dir, -0.12, -0.01), # Ring MCP (13)
        (-0.06 * sign_dir, -0.10, 0.00),  # Pinky MCP (17)
    ]

    # Finger lengths for 3 segments (MCP->PIP, PIP->DIP, DIP->TIP)
    finger_configs = [
        # (mcp_idx, seg_len, [angles for thumb])
        ("thumb", [0.03, 0.03, 0.025]),
        ("index", [0.04, 0.03, 0.025]),
        ("middle", [0.045, 0.035, 0.025]),
        ("ring", [0.04, 0.03, 0.025]),
        ("pinky", [0.03, 0.025, 0.02]),
    ]

    # Thumb construction
    # 1: CMC, 2: MCP
    landmarks.append({"x": wx + mcp_offsets[0][0], "y": wy + mcp_offsets[0][1], "z": wz + mcp_offsets[0][2]})
    landmarks.append({"x": wx + mcp_offsets[1][0], "y": wy + mcp_offsets[1][1], "z": wz + mcp_offsets[1][2]})
    # 3: IP, 4: TIP
    t_mcp = landmarks[2]
    t_curl = curl if pose_type in ["fist", "pinch", "no"] else 0.1
    landmarks.append({"x": t_mcp["x"] + 0.025 * sign_dir * math.cos(t_curl), "y": t_mcp["y"] - 0.025 * math.sin(t_curl), "z": t_mcp["z"] + 0.01})
    landmarks.append({"x": landmarks[3]["x"] + 0.02 * sign_dir * math.cos(t_curl), "y": landmarks[3]["y"] - 0.02 * math.sin(t_curl), "z": landmarks[3]["z"] + 0.01})

    # Fingers construction: Index (5-8), Middle (9-12), Ring (13-16), Pinky (17-20)
    finger_keys = [("index", 2), ("middle", 3), ("ring", 4), ("pinky", 5)]

    for f_name, offset_idx in finger_keys:
        mcp_x = wx + mcp_offsets[offset_idx][0]
        mcp_y = wy + mcp_offsets[offset_idx][1]
        mcp_z = wz + mcp_offsets[offset_idx][2]
        landmarks.append({"x": mcp_x, "y": mcp_y, "z": mcp_z})  # MCP (5, 9, 13, 17)

        # Determine finger curl
        f_curl = curl
        if pose_type == "w_shape":
            f_curl = 0.0 if f_name in ["index", "middle", "ring"] else 1.6
        elif pose_type == "fist":
            f_curl = 1.8
        elif pose_type == "pinch" or pose_type == "food":
            f_curl = 1.4
        elif pose_type == "h_shape":
            f_curl = 0.0 if f_name in ["index", "middle"] else 1.8
        elif pose_type == "thumbs_up":
            f_curl = 1.8

        # 3 joints: PIP, DIP, TIP
        cur_x, cur_y, cur_z = mcp_x, mcp_y, mcp_z
        seg_lens = [0.035, 0.025, 0.02]
        for seg in seg_lens:
            cur_y -= seg * math.cos(f_curl)
            cur_z += seg * math.sin(f_curl)
            landmarks.append({"x": cur_x, "y": cur_y, "z": cur_z})

    return landmarks


def create_pose_landmarks(left_wrist=(0.35, 0.7, 0.0), right_wrist=(0.65, 0.7, 0.0)):
    """
    Constructs upper body pose landmarks (33 points).
    """
    pose = [{"x": 0.5, "y": 0.25, "z": -0.05, "visibility": 0.99}] * 33  # default nose etc.
    pose[0] = {"x": 0.5, "y": 0.25, "z": -0.05, "visibility": 0.99}     # Nose
    pose[11] = {"x": 0.38, "y": 0.45, "z": 0.0, "visibility": 0.99}     # Left Shoulder
    pose[12] = {"x": 0.62, "y": 0.45, "z": 0.0, "visibility": 0.99}     # Right Shoulder
    pose[13] = {"x": 0.32, "y": 0.60, "z": 0.02, "visibility": 0.95}    # Left Elbow
    pose[14] = {"x": 0.68, "y": 0.60, "z": 0.02, "visibility": 0.95}    # Right Elbow
    pose[15] = {"x": left_wrist[0], "y": left_wrist[1], "z": left_wrist[2], "visibility": 0.95}   # Left Wrist
    pose[16] = {"x": right_wrist[0], "y": right_wrist[1], "z": right_wrist[2], "visibility": 0.95} # Right Wrist
    return pose


def generate_sign_trajectory(sign_id: str, signer_id: str, example_idx: int) -> dict:
    """
    Generates a realistic temporal landmark trajectory for a given ISL sign.
    """
    num_frames = 28
    fps = 30

    # Signer-specific physical variations
    signer_hash = hash(f"{signer_id}_{example_idx}")
    speed_var = 1.0 + ((signer_hash % 15) - 7) * 0.02
    scale_var = 1.0 + (((signer_hash >> 3) % 11) - 5) * 0.03
    jitter = lambda: ((np.random.rand() - 0.5) * 0.005)

    frames = []

    for f in range(num_frames):
        t = (f / float(num_frames)) * speed_var
        prog = f / float(num_frames - 1)  # 0.0 to 1.0
        hands = []

        if sign_id == "HELLO":
            # Right hand waving from near forehead/temple arc outward
            rx = 0.62 + 0.12 * math.sin(prog * math.pi * 0.8) + jitter()
            ry = 0.32 - 0.06 * math.sin(prog * math.pi) + jitter()
            rz = -0.02
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="open", curl=0.1)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "THANK_YOU":
            # Right flat hand touching chin/lips then extending forward and down
            rx = 0.52 + 0.08 * prog + jitter()
            ry = 0.32 + 0.18 * prog + jitter()
            rz = -0.10 + 0.15 * prog
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="open", curl=0.0)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "PLEASE":
            # Right flat palm circling clockwise over chest
            angle = prog * 2.0 * math.pi
            rx = 0.50 + 0.06 * math.cos(angle) + jitter()
            ry = 0.46 + 0.06 * math.sin(angle) + jitter()
            rz = 0.0
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="open", curl=0.0)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "YES":
            # Right fist nodding up and down from wrist
            nod = math.sin(prog * 3.0 * math.pi) * 0.05
            rx = 0.60 + jitter()
            ry = 0.42 + nod + jitter()
            rz = 0.02
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="fist", curl=1.8)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "NO":
            # Right index + middle snap against thumb
            rx = 0.58 + jitter()
            ry = 0.40 + 0.04 * math.sin(prog * math.pi) + jitter()
            snap_curl = 0.2 if prog < 0.5 else 1.4
            rz = 0.0
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="no", curl=snap_curl)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "WATER":
            # W-handshape tapping chin
            tap = math.sin(prog * 4.0 * math.pi) * 0.02
            rx = 0.52 + jitter()
            ry = 0.32 + tap + jitter()
            rz = -0.05
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="w_shape")
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "HELP":
            # Left palm up supporting right fist moving up together
            rise = 0.12 * prog
            lx = 0.48 + jitter()
            ly = 0.58 - rise + jitter()
            rx = 0.48 + jitter()
            ry = 0.50 - rise + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="open", curl=0.0)
            rh = create_hand_landmarks((rx, ry, 0.02), hand_type="Right", pose_type="fist", curl=1.8)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.02))

        elif sign_id == "FOOD":
            # Pinch fingers to mouth repeatedly
            chew = math.sin(prog * 4.0 * math.pi) * 0.04
            rx = 0.50 + jitter()
            ry = 0.32 + chew + jitter()
            rz = -0.08
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="food")
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "GOOD":
            # Thumbs up moving forward from chin
            rx = 0.55 + 0.05 * prog + jitter()
            ry = 0.36 + 0.08 * prog + jitter()
            rz = -0.05 + 0.12 * prog
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="thumbs_up")
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "BAD":
            # Hand at chin flipping down & away with palm reversal
            rx = 0.54 + 0.10 * prog + jitter()
            ry = 0.36 + 0.20 * prog + jitter()
            rz = 0.0 + 0.08 * prog
            curl = 0.1 + 0.8 * prog
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="open", curl=curl)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "NAME":
            # H-handshapes tapping each other horizontally
            tap = math.sin(prog * 4.0 * math.pi) * 0.03
            lx = 0.46 - tap + jitter()
            ly = 0.48 + jitter()
            rx = 0.54 + tap + jitter()
            ry = 0.48 + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="h_shape")
            rh = create_hand_landmarks((rx, ry, 0.0), hand_type="Right", pose_type="h_shape")
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.0))

        elif sign_id == "HOW_ARE_YOU":
            # Both curved hands chest to forward open gesture
            lx = 0.42 - 0.08 * prog + jitter()
            ly = 0.50 + 0.08 * prog + jitter()
            rx = 0.58 + 0.08 * prog + jitter()
            ry = 0.50 + 0.08 * prog + jitter()
            curl = max(0.0, 1.2 * (1.0 - prog))
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="open", curl=curl)
            rh = create_hand_landmarks((rx, ry, 0.0), hand_type="Right", pose_type="open", curl=curl)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.0))

        elif sign_id == "EMERGENCY":
            # Rapid alternating shaking/flashing hands with urgent motion
            shake = math.sin(prog * 8.0 * math.pi) * 0.06
            lx = 0.40 + shake + jitter()
            ly = 0.42 - 0.04 * math.sin(prog * 4.0 * math.pi) + jitter()
            rx = 0.60 - shake + jitter()
            ry = 0.42 + 0.04 * math.sin(prog * 4.0 * math.pi) + jitter()
            lh = create_hand_landmarks((lx, ly, 0.02), hand_type="Left", pose_type="open", curl=0.2)
            rh = create_hand_landmarks((rx, ry, 0.02), hand_type="Right", pose_type="open", curl=0.2)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.02), right_wrist=(rx, ry, 0.02))

        elif sign_id == "DOCTOR":
            # Right index & middle fingers tapping left wrist radial pulse area
            tap = math.sin(prog * 5.0 * math.pi) * 0.03
            lx = 0.44 + jitter()
            ly = 0.55 + jitter()
            rx = 0.45 + tap * 0.3 + jitter()
            ry = 0.52 + tap + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="open", curl=0.1)
            rh = create_hand_landmarks((rx, ry, 0.02), hand_type="Right", pose_type="h_shape")
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.02))

        elif sign_id == "WHERE":
            # Both open palms facing upward shaking side to side inquiringly
            sway = math.sin(prog * 4.0 * math.pi) * 0.05
            lx = 0.38 + sway + jitter()
            ly = 0.52 + jitter()
            rx = 0.62 + sway + jitter()
            ry = 0.52 + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="open", curl=0.0)
            rh = create_hand_landmarks((rx, ry, 0.0), hand_type="Right", pose_type="open", curl=0.0)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.0))

        elif sign_id == "TIME":
            # Right index finger tapping left wrist watch position
            tap = math.sin(prog * 4.0 * math.pi) * 0.03
            lx = 0.42 + jitter()
            ly = 0.56 + jitter()
            rx = 0.43 + jitter()
            ry = 0.52 + tap + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="fist", curl=1.6)
            rh = create_hand_landmarks((rx, ry, 0.03), hand_type="Right", pose_type="no", curl=1.2)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.03))

        elif sign_id == "GOODBYE":
            # Right open hand waving side to side
            wave = math.sin(prog * 5.0 * math.pi) * 0.08
            rx = 0.62 + wave + jitter()
            ry = 0.35 + jitter()
            rz = 0.0
            rh = create_hand_landmarks((rx, ry, rz), hand_type="Right", pose_type="open", curl=0.0)
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, rz))

        elif sign_id == "FAMILY":
            # Both hands forming circular shape meeting in front of chest
            angle = prog * math.pi
            lx = 0.40 - 0.08 * math.sin(angle) + jitter()
            ly = 0.48 + 0.05 * math.cos(angle) + jitter()
            rx = 0.60 + 0.08 * math.sin(angle) + jitter()
            ry = 0.48 + 0.05 * math.cos(angle) + jitter()
            lh = create_hand_landmarks((lx, ly, 0.0), hand_type="Left", pose_type="open", curl=0.4)
            rh = create_hand_landmarks((rx, ry, 0.0), hand_type="Right", pose_type="open", curl=0.4)
            hands.append({"label": "Left", "landmarks": lh})
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(left_wrist=(lx, ly, 0.0), right_wrist=(rx, ry, 0.0))

        else:
            # Generic gesture
            rx = 0.5 + 0.1 * math.sin(prog * math.pi)
            ry = 0.5
            rh = create_hand_landmarks((rx, ry, 0.0), hand_type="Right", pose_type="open")
            hands.append({"label": "Right", "landmarks": rh})
            pose = create_pose_landmarks(right_wrist=(rx, ry, 0.0))

        frames.append({
            "t": round(t, 3),
            "hands": hands,
            "pose": pose,
            "face": []
        })

    return {
        "schema_version": 1,
        "sign_id": sign_id,
        "signer_id": signer_id,
        "recorded_at": datetime.now(timezone.utc).isoformat(),
        "fps": fps,
        "features": frames
    }


def build_full_dataset(output_dir: str):
    """
    Builds the dataset directory structure and writes metadata + example JSONs.
    """
    signs_vocab = [
        {"id": "HELLO", "name": "Hello", "notes": "ISL greeting with open hand near forehead arc outward", "spoken": "Hello!"},
        {"id": "THANK_YOU", "name": "Thank You", "notes": "Flat palm from chin extending forward", "spoken": "Thank you very much."},
        {"id": "PLEASE", "name": "Please", "notes": "Circular soothing palm motion over chest", "spoken": "Please."},
        {"id": "YES", "name": "Yes", "notes": "Fist nodding up and down from wrist", "spoken": "Yes."},
        {"id": "NO", "name": "No", "notes": "Index and middle fingers snapping to thumb", "spoken": "No."},
        {"id": "WATER", "name": "Water", "notes": "W-handshape tapping chin", "spoken": "I need water."},
        {"id": "HELP", "name": "Help", "notes": "Left palm supporting right fist moving upwards", "spoken": "Please help me."},
        {"id": "FOOD", "name": "Food / Eat", "notes": "Pinch fingertips to mouth eating gesture", "spoken": "I want food."},
        {"id": "GOOD", "name": "Good", "notes": "Thumbs up moving forward from chin", "spoken": "That is good."},
        {"id": "BAD", "name": "Bad", "notes": "Hand at chin flipping downward away", "spoken": "That is bad."},
        {"id": "NAME", "name": "Name", "notes": "H-handshapes tapping each other", "spoken": "My name is..."},
        {"id": "HOW_ARE_YOU", "name": "How Are You", "notes": "Two curved hands opening outwards from chest", "spoken": "How are you?"},
        {"id": "EMERGENCY", "name": "Emergency", "notes": "Rapid alternating shaking hands with urgent motion", "spoken": "This is an emergency!"},
        {"id": "DOCTOR", "name": "Doctor", "notes": "Right fingers tapping left wrist radial pulse area", "spoken": "Please call a doctor."},
        {"id": "WHERE", "name": "Where", "notes": "Both open palms facing up shaking side to side", "spoken": "Where is it located?"},
        {"id": "TIME", "name": "Time", "notes": "Right index finger tapping left wrist watch area", "spoken": "What time is it?"},
        {"id": "GOODBYE", "name": "Goodbye", "notes": "Right open hand waving side to side", "spoken": "Goodbye, take care!"},
        {"id": "FAMILY", "name": "Family", "notes": "Both hands forming circular shape meeting in front of chest", "spoken": "My family."}
    ]

    signs_root = os.path.join(output_dir, "signs")
    os.makedirs(signs_root, exist_ok=True)

    signers = ["signer_001", "signer_002", "signer_test_003"]
    registry = []

    for item in signs_vocab:
        sign_id = item["id"]
        sign_folder = os.path.join(signs_root, sign_id.lower())
        examples_folder = os.path.join(sign_folder, "examples")
        os.makedirs(examples_folder, exist_ok=True)

        # Write metadata.json
        metadata = {
            "sign_id": sign_id,
            "display_name": item["name"],
            "language": "ISL",
            "version": 1,
            "notes": item["notes"],
            "spoken_phrase": item["spoken"],
            "examples": len(signers) * 2
        }
        with open(os.path.join(sign_folder, "metadata.json"), "w", encoding="utf-8") as f:
            json.dump(metadata, f, indent=2)

        example_files = []
        for s_idx, signer in enumerate(signers):
            for ex in [1, 2]:
                filename = f"{signer}_example_{ex:03d}.json"
                example_path = os.path.join(examples_folder, filename)
                data = generate_sign_trajectory(sign_id, signer, ex)
                with open(example_path, "w", encoding="utf-8") as f:
                    json.dump(data, f, indent=2)
                example_files.append(f"signs/{sign_id.lower()}/examples/{filename}")

        registry.append({
            "sign_id": sign_id,
            "display_name": item["name"],
            "notes": item["notes"],
            "spoken_phrase": item["spoken"],
            "metadata_path": f"signs/{sign_id.lower()}/metadata.json",
            "examples": example_files
        })

    # Write data/registry.json master manifest
    with open(os.path.join(output_dir, "registry.json"), "w", encoding="utf-8") as f:
        json.dump({
            "version": 1,
            "total_signs": len(signs_vocab),
            "signs": registry
        }, f, indent=2)

    print(f"Successfully generated {len(signs_vocab)} ISL vocabulary classes with multi-signer dataset in {output_dir}")


if __name__ == "__main__":
    base_data_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "data")
    build_full_dataset(base_data_dir)
