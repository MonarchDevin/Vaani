"""
FastAPI Server and Live Recognition WebSocket Hub for ISL-to-Voice.

Coordinates real-time landmark ingestion, feature normalization, temporal motion segmentation,
multi-signer DTW pattern matching, confidence calibration, sentence buffering, and neural TTS synthesis.
"""

import os
import sys
import time
import json
import asyncio

# Ensure project root is in sys.path
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
if BASE_DIR not in sys.path:
    sys.path.insert(0, BASE_DIR)

from typing import Dict, Any, Optional, List
from fastapi import FastAPI, WebSocket, WebSocketDisconnect, HTTPException, Query, Response
from fastapi.staticfiles import StaticFiles
from fastapi.responses import HTMLResponse, JSONResponse, FileResponse
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

from .features import normalizer
from .segmentation import TemporalSegmenter
from .matcher import matcher
from .sentence import sentence_buffer
from .tts import tts_engine

app = FastAPI(title="ISL to Voice Recognition Hub", version="1.0.0")

# Enable CORS for browser access
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Project paths
BASE_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC_DIR = os.path.join(BASE_DIR, "src")
DATA_DIR = os.path.join(BASE_DIR, "data")


class RecordPayload(BaseModel):
    sign_id: str
    signer_id: str
    fps: int = 30
    features: List[Dict[str, Any]]
    display_name: Optional[str] = None
    spoken_phrase: Optional[str] = None


class TTSPayload(BaseModel):
    text: str
    voice: Optional[str] = "en-IN-NeerjaNeural"
    rate: Optional[str] = "+0%"
    pitch: Optional[str] = "+0Hz"


class UpdateSignPayload(BaseModel):
    display_name: Optional[str] = None
    spoken_phrase: Optional[str] = None
    notes: Optional[str] = None


class TokenActionPayload(BaseModel):
    action: str  # 'add', 'delete', 'clear'
    sign_id: Optional[str] = None
    display_name: Optional[str] = None


@app.get("/api/signs")
async def get_signs():
    """Returns the full ISL vocabulary and registered patterns."""
    return {
        "status": "success",
        "total_signs": len(matcher.registry),
        "signs": list(matcher.registry.values())
    }


@app.get("/api/signs/{sign_id}/sample")
async def get_sign_sample(sign_id: str):
    """Returns sample landmark trajectory frames for visualization and virtual testing."""
    s_id = sign_id.upper().strip()
    sign_info = matcher.registry.get(s_id)
    if not sign_info:
        raise HTTPException(status_code=404, detail="Sign not found")

    examples = sign_info.get("examples", [])
    if not examples:
        raise HTTPException(status_code=404, detail="No examples found for sign")

    sample_path = os.path.join(DATA_DIR, examples[0])
    if not os.path.exists(sample_path):
        raise HTTPException(status_code=404, detail="Sample file missing")

    with open(sample_path, "r", encoding="utf-8") as f:
        data = json.load(f)

    return data


@app.put("/api/signs/{sign_id}")
async def update_sign(sign_id: str, payload: UpdateSignPayload):
    """Updates metadata (display name, spoken phrase, notes) for a registered sign."""
    s_id = sign_id.upper().strip()
    folder = os.path.join(DATA_DIR, "signs", s_id.lower())
    meta_path = os.path.join(folder, "metadata.json")

    if not os.path.exists(meta_path):
        raise HTTPException(status_code=404, detail=f"Sign '{s_id}' not found.")

    try:
        with open(meta_path, "r", encoding="utf-8") as f:
            meta = json.load(f)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to read metadata: {e}")

    if payload.display_name is not None:
        meta["display_name"] = payload.display_name.strip()
    if payload.spoken_phrase is not None:
        meta["spoken_phrase"] = payload.spoken_phrase.strip()
    if payload.notes is not None:
        meta["notes"] = payload.notes.strip()

    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    matcher.update_sign_metadata(s_id, meta)
    return {
        "status": "success",
        "message": f"Updated metadata for sign {s_id}",
        "sign": matcher.registry.get(s_id, meta)
    }


@app.delete("/api/signs/{sign_id}")
async def delete_sign(sign_id: str):
    """Deletes a sign and all its recorded reference examples from the dataset."""
    s_id = sign_id.upper().strip()
    folder = os.path.join(DATA_DIR, "signs", s_id.lower())

    if not os.path.exists(folder):
        raise HTTPException(status_code=404, detail=f"Sign '{s_id}' not found.")

    try:
        import shutil
        shutil.rmtree(folder, ignore_errors=True)
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to delete sign folder: {e}")

    matcher.remove_sign(s_id)
    return {
        "status": "success",
        "message": f"Deleted sign {s_id} and all associated training examples",
        "total_signs": len(matcher.registry)
    }


@app.get("/api/voices")
@app.get("/voices")
async def get_voices():
    """Returns available TTS neural voices."""
    return {
        "default": tts_engine.DEFAULT_VOICE,
        "voices": tts_engine.AVAILABLE_VOICES
    }


@app.post("/api/tts")
@app.post("/tts")
async def synthesize_speech(payload: TTSPayload):
    """Synthesizes text into high-fidelity neural audio."""
    if not payload.text or payload.text.strip().upper() == "UNKNOWN":
        raise HTTPException(status_code=400, detail="Cannot synthesize empty or UNKNOWN text.")

    audio_bytes = await tts_engine.generate_speech(
        text=payload.text,
        voice=payload.voice,
        rate=payload.rate or "+0%",
        pitch=payload.pitch or "+0Hz"
    )

    if not audio_bytes:
        raise HTTPException(status_code=500, detail="TTS generation failed or unsupported.")

    return Response(content=audio_bytes, media_type="audio/mpeg")


@app.get("/api/sentence")
async def get_sentence():
    """Returns the active sentence token buffer and rendered spoken phrase."""
    return {
        "tokens": sentence_buffer.get_token_list(),
        "spoken_sentence": sentence_buffer.render_spoken_sentence()
    }


@app.post("/api/sentence/action")
async def sentence_action(payload: TokenActionPayload):
    """Modifies the active sentence buffer."""
    if payload.action == "add" and payload.sign_id:
        sentence_buffer.add_token(payload.sign_id, 1.0, payload.display_name)
    elif payload.action == "delete":
        sentence_buffer.delete_last_token()
    elif payload.action == "clear":
        sentence_buffer.clear()

    return {
        "tokens": sentence_buffer.get_token_list(),
        "spoken_sentence": sentence_buffer.render_spoken_sentence()
    }


@app.post("/api/record")
async def save_recording(payload: RecordPayload):
    """Saves a new recorded reference example adhering to data-schema.md."""
    sign_id = payload.sign_id.upper().strip()
    signer_id = payload.signer_id.strip() or "signer_custom"

    if not sign_id:
        raise HTTPException(status_code=400, detail="Sign ID is required.")
    if not payload.features:
        raise HTTPException(status_code=400, detail="No landmark features provided.")

    sign_folder = os.path.join(DATA_DIR, "signs", sign_id.lower())
    examples_folder = os.path.join(sign_folder, "examples")
    os.makedirs(examples_folder, exist_ok=True)

    # Determine unique filename
    existing = [f for f in os.listdir(examples_folder) if f.startswith(signer_id)]
    ex_num = len(existing) + 1
    filename = f"{signer_id}_example_{ex_num:03d}.json"
    file_path = os.path.join(examples_folder, filename)

    data = {
        "schema_version": 1,
        "sign_id": sign_id,
        "signer_id": signer_id,
        "recorded_at": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
        "fps": payload.fps,
        "features": payload.features
    }

    with open(file_path, "w", encoding="utf-8") as f:
        json.dump(data, f, indent=2)

    # Update or create metadata.json
    meta_path = os.path.join(sign_folder, "metadata.json")
    meta = {}
    if os.path.exists(meta_path):
        try:
            with open(meta_path, "r", encoding="utf-8") as f:
                meta = json.load(f)
        except Exception:
            meta = {}

    display_name = payload.display_name or meta.get("display_name") or sign_id.replace("_", " ").title()
    spoken_phrase = payload.spoken_phrase or meta.get("spoken_phrase") or display_name

    meta.update({
        "sign_id": sign_id,
        "display_name": display_name,
        "language": meta.get("language", "ISL"),
        "version": meta.get("version", 1),
        "notes": meta.get("notes", "Custom recorded sign"),
        "spoken_phrase": spoken_phrase,
        "examples": ex_num
    })

    with open(meta_path, "w", encoding="utf-8") as f:
        json.dump(meta, f, indent=2)

    # Incrementally register pattern into matcher memory instantly (<5ms)
    rel_path = f"signs/{sign_id.lower()}/examples/{filename}"
    matcher.add_example(sign_id, signer_id, payload.features, meta_info=meta, rel_path=rel_path)

    return {
        "status": "success",
        "message": f"Saved {filename} for sign {sign_id}",
        "file": rel_path,
        "total_signs": len(matcher.registry)
    }


@app.get("/api/evaluate")
async def evaluate_benchmark(holdout_signer: str = "signer_test_003"):
    """Runs signer-independent holdout evaluation and returns benchmark report."""
    from scripts.evaluate import run_signer_independent_benchmark
    report = run_signer_independent_benchmark(holdout_signer=holdout_signer)
    return report


@app.get("/api/evaluate/loso")
async def evaluate_loso():
    """Runs full Leave-One-Signer-Out Cross-Validation across all signers."""
    from scripts.evaluate import run_loso_cross_validation
    report = run_loso_cross_validation()
    return report


@app.websocket("/ws/recognize")
async def websocket_recognize(websocket: WebSocket):
    """
    Real-time bi-directional recognition WebSocket.
    Ingests landmark frames, extracts invariant features, tracks motion energy,
    performs DTW candidate matching, and pushes live diagnostics & predictions.
    """
    await websocket.accept()
    segmenter = TemporalSegmenter()
    fps_history = []
    last_frame_time = time.time()
    frame_count = 0

    try:
        while True:
            raw_msg = await websocket.receive_text()
            msg = json.loads(raw_msg)
            msg_type = msg.get("type", "frame")

            if msg_type == "reset":
                segmenter.clear()
                sentence_buffer.clear()
                await websocket.send_json({
                    "type": "reset_ack",
                    "tokens": [],
                    "spoken_sentence": ""
                })
                continue

            if msg_type == "frame":
                frame_count += 1
                now = time.time()
                dt = now - last_frame_time
                last_frame_time = now
                if dt > 0:
                    fps = 1.0 / dt
                    fps_history.append(fps)
                    if len(fps_history) > 10:
                        fps_history.pop(0)
                avg_fps = round(sum(fps_history) / max(1, len(fps_history)), 1)

                frame_data = msg.get("data", {})
                hands = frame_data.get("hands", [])
                pose = frame_data.get("pose", [])

                # Quality gate checks
                has_hands = bool(hands and len(hands) > 0)
                tracking_conf = 0.95 if has_hands else 0.0

                if not has_hands:
                    # Clear signing status if hands disappeared
                    segmenter.is_signing = False
                    await websocket.send_json({
                        "type": "telemetry",
                        "fps": avg_fps,
                        "motion_energy": 0.0,
                        "status": "POOR_INPUT",
                        "message": "No hands detected in frame.",
                        "accepted_sign": None,
                        "confidence_score": 0.0,
                        "top_candidates": [],
                        "tokens": sentence_buffer.get_token_list(),
                        "spoken_sentence": sentence_buffer.render_spoken_sentence()
                    })
                    continue

                # 1. Normalize frame into invariant geometric feature vector
                feat_vec = normalizer.extract_frame_features(frame_data)

                # 2. Add to temporal segmenter buffer & compute kinetic motion energy
                energy = segmenter.add_frame(feat_vec, now)

                # 3. Dynamic Kinetic Gating for DTW Matching
                match_result = None
                accepted_sign = None
                spoken_phrase = None
                new_token_added = False

                smoothed_e = segmenter.get_smoothed_energy()
                is_active_motion = segmenter.is_signing or smoothed_e > (segmenter.effective_threshold * 0.25)
                has_enough_frames = len(segmenter.frame_buffer) >= segmenter.min_window_frames
                should_evaluate = (frame_count % 2 == 0) and (is_active_motion or has_enough_frames) and len(matcher.reference_patterns) > 0

                if should_evaluate:
                    candidates = segmenter.get_multi_scale_candidates()
                    best_match_candidate = None
                    lowest_distance = 9999.0

                    for cand in candidates:
                        res = matcher.match_sequence(cand)
                        cand_dist = res.get("best_distance", 9999.0)
                        if cand_dist < lowest_distance:
                            lowest_distance = cand_dist
                            match_result = res
                            best_match_candidate = cand

                    if match_result:
                        status = match_result["status"]
                        if status in ["HIGH_CONFIDENCE", "MEDIUM_CONFIDENCE"]:
                            cand_sign = match_result["accepted_sign"]
                            if not segmenter.is_in_cooldown(cand_sign):
                                accepted_sign = cand_sign
                                spoken_phrase = match_result.get("spoken_phrase")
                                segmenter.mark_accepted(cand_sign)
                                new_token_added = sentence_buffer.add_token(
                                    cand_sign,
                                    match_result["confidence_score"],
                                    match_result.get("display_name")
                                )

                top_cands = match_result.get("top_candidates", []) if match_result else []
                current_status = match_result.get("status", "TRACKING") if match_result else "TRACKING"
                conf_score = match_result.get("confidence_score", 0.0) if match_result else 0.0

                resp = {
                    "type": "telemetry",
                    "fps": avg_fps,
                    "motion_energy": round(energy, 4),
                    "smoothed_energy": round(segmenter.get_smoothed_energy(), 4),
                    "status": current_status,
                    "accepted_sign": accepted_sign,
                    "spoken_phrase": spoken_phrase,
                    "confidence_score": conf_score,
                    "new_token_added": new_token_added,
                    "top_candidates": top_cands,
                    "tokens": sentence_buffer.get_token_list(),
                    "spoken_sentence": sentence_buffer.render_spoken_sentence()
                }

                await websocket.send_json(resp)

    except WebSocketDisconnect:
        pass
    except (asyncio.CancelledError, Exception) as e:
        # Avoid noisy logs on client page refresh or connection reset
        err_str = str(e).lower()
        if "connection closed" not in err_str and "close" not in err_str:
            print(f"WebSocket session ended: {e}")


# Serve static web frontend
app.mount("/", StaticFiles(directory=SRC_DIR, html=True), name="static")


if __name__ == "__main__":
    import uvicorn
    print("Starting ISL-to-Voice server on http://localhost:8000 ...")
    uvicorn.run(app, host="0.0.0.0", port=8000)
