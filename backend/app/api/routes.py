import os
import shutil
import time
from pathlib import Path
from typing import List, Dict, Any, Optional
from fastapi import APIRouter, UploadFile, File, Form, HTTPException, Query, Body, WebSocket, WebSocketDisconnect
from fastapi.responses import JSONResponse

from backend.app.models.schemas import ISLSequenceResponse, LexiconSign, SignSequenceItem
from backend.app.core.asr import asr_engine
from backend.app.core.semantic_extractor import semantic_extractor
from backend.app.core.isl_rules import isl_realization_engine
from backend.app.core.validator import validator
from backend.app.core.clip_resolver import clip_resolver
from backend.app.core.lexicon import lexicon_registry
from backend.app.core.video_stitcher import video_stitcher

router = APIRouter()

BASE_DIR = Path(__file__).resolve().parent.parent.parent.parent
MEDIA_CLIPS_DIR = BASE_DIR / "media" / "clips"

@router.get("/status")
def get_system_status():
    all_signs = lexicon_registry.get_all_signs()
    custom_count = sum(1 for s in all_signs if s.is_custom_recording)
    available_clips = sum(1 for s in all_signs if (MEDIA_CLIPS_DIR / f"{s.sign_id}_v1.mp4").exists())
    has_unknown_clip = (MEDIA_CLIPS_DIR / "unknown.mp4").exists()
    api_key = os.getenv("GEMINI_API_KEY")

    return {
        "status": "online",
        "asr_model": asr_engine.model_size,
        "llm_model": os.getenv("GEMINI_MODEL", "gemini-3.5-flash"),
        "gemini_api_configured": bool(api_key),
        "total_signs": len(all_signs),
        "available_clips_count": available_clips,
        "custom_recorded_clips_count": custom_count,
        "has_unknown_fallback_clip": has_unknown_clip,
        "live_streaming_ready": True
    }

@router.get("/lexicon", response_model=List[LexiconSign])
def get_lexicon():
    lexicon_registry.sync_media_files()
    return lexicon_registry.get_all_signs()

@router.post("/lexicon/upload-clip")
async def upload_sign_clip(
    sign_id: str = Form(...),
    file: UploadFile = File(...)
):
    if sign_id == "SIGN_UNKNOWN" or sign_id == "unknown":
        dest_path = MEDIA_CLIPS_DIR / "unknown.mp4"
        with open(dest_path, "wb") as buffer:
            shutil.copyfileobj(file.file, buffer)
        return {
            "success": True,
            "message": "Successfully uploaded custom unknown.mp4 fallback clip"
        }

    sign = lexicon_registry.get_sign(sign_id)
    if not sign:
        raise HTTPException(status_code=404, detail=f"Sign ID '{sign_id}' not found in registry.")

    if not file.filename.lower().endswith((".mp4", ".webm", ".mov")):
        raise HTTPException(status_code=400, detail="Only MP4/WebM video files are supported.")

    MEDIA_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
    dest_path = MEDIA_CLIPS_DIR / f"{sign_id}_v1.mp4"

    with open(dest_path, "wb") as buffer:
        shutil.copyfileobj(file.file, buffer)

    updated_sign = lexicon_registry.register_clip(sign_id, dest_path.name, approved=True)
    return {
        "success": True,
        "message": f"Successfully uploaded clip for {sign_id} ({sign.label})",
        "sign": updated_sign
    }

@router.post("/pipeline/text")
def process_text_pipeline(
    payload: Dict[str, Any] = Body(...),
    allow_unknown: bool = Query(False),
    fallback_mode: str = Query("fingerspell")
):
    text = str(payload.get("text", "")).strip()
    override_allow_unknown = payload.get("allow_unknown", allow_unknown)
    fb_mode = payload.get("fallback_mode", fallback_mode)
    use_gemini = payload.get("use_gemini", True)

    if not text:
        return ISLSequenceResponse(
            status="unsupported",
            transcript="",
            reason="Input text is empty."
        )

    # 1. Semantic Extraction
    semantic_rep = semantic_extractor.extract(text, allow_unknown=override_allow_unknown, fallback_mode=fb_mode, use_gemini=use_gemini)
    if semantic_rep.status != "supported":
        return ISLSequenceResponse(
            status="unsupported",
            transcript=text,
            intent=semantic_rep.intent,
            reason=semantic_rep.reason or "Input concept outside approved vocabulary."
        )

    # 2. ISL Realization Rules with Decoupled Lexicon Resolution
    raw_sequence = isl_realization_engine.realize(semantic_rep, fallback_mode=fb_mode)
    if not raw_sequence:
        return ISLSequenceResponse(
            status="unsupported",
            transcript=text,
            intent=semantic_rep.intent,
            reason="Could not construct a valid ISL sequence from concepts."
        )

    # 3. Validation
    is_valid, validation_err = validator.validate_sequence(raw_sequence)
    if not is_valid:
        return ISLSequenceResponse(
            status="unsupported",
            transcript=text,
            intent=semantic_rep.intent,
            reason=validation_err
        )

    # 4. Clip Resolver
    resolved_seq, resolver_err = clip_resolver.resolve_sequence(raw_sequence)
    if resolver_err:
        return ISLSequenceResponse(
            status="unsupported",
            transcript=text,
            intent=semantic_rep.intent,
            reason=resolver_err
        )

    duration_est = round(len(resolved_seq) * 1.5, 1)
    nms_marker, facial_expr = isl_realization_engine.get_nms_marker(semantic_rep)

    return ISLSequenceResponse(
        status="supported",
        transcript=text,
        intent=semantic_rep.intent,
        sequence=resolved_seq,
        confidence=semantic_rep.confidence,
        total_signs=len(resolved_seq),
        duration_estimate_sec=duration_est,
        has_unknowns=semantic_rep.has_unknowns,
        nms_marker=nms_marker,
        facial_expression=facial_expr,
        reason=None
    )

@router.post("/pipeline/voice")
async def process_voice_pipeline(
    audio_file: UploadFile = File(...),
    allow_unknown: bool = Query(False),
    fallback_mode: str = Query("fingerspell"),
    use_gemini: bool = Query(True)
):
    audio_bytes = await audio_file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Empty audio file received.")

    ext = Path(audio_file.filename).suffix or ".wav"
    try:
        transcript, asr_conf = asr_engine.transcribe_bytes(audio_bytes, file_ext=ext)
    except Exception as e:
        return {
            "status": "unsupported",
            "transcript": "",
            "reason": f"ASR transcription error: {str(e)}",
            "steps": [
                {"step": 1, "name": "English Speech", "status": "completed"},
                {"step": 2, "name": "ASR", "status": "error", "message": str(e)}
            ]
        }

    if not transcript:
        return {
            "status": "unsupported",
            "transcript": "",
            "reason": "No speech detected in audio.",
            "steps": [
                {"step": 1, "name": "English Speech", "status": "completed"},
                {"step": 2, "name": "ASR", "status": "completed", "data": "No speech detected."}
            ]
        }

    steps = [
        {"step": 1, "name": "English Speech", "status": "completed", "data": f"Audio file: {audio_file.filename}"},
        {"step": 2, "name": "ASR", "status": "completed", "data": f"Faster-Whisper (Confidence: {round(asr_conf*100, 1)}%)"},
        {"step": 3, "name": "English Transcript", "status": "completed", "data": transcript}
    ]

    semantic_rep = semantic_extractor.extract(transcript, allow_unknown=allow_unknown, fallback_mode=fallback_mode, use_gemini=use_gemini)
    if semantic_rep.status != "supported":
        steps.append({"step": 4, "name": "Semantic / Concept Extraction", "status": "error", "message": semantic_rep.reason})
        return {
            "status": "unsupported",
            "transcript": transcript,
            "reason": semantic_rep.reason,
            "steps": steps
        }

    steps.append({
        "step": 4,
        "name": "Semantic / Concept Extraction",
        "status": "completed",
        "data": [c.concept_id if c.concept_id != "UNKNOWN" else f"UNKNOWN({c.original_word})" for c in semantic_rep.concepts]
    })
    steps.append({
        "step": 5,
        "name": "ISL-Oriented Representation",
        "status": "completed",
        "data": {"intent": semantic_rep.intent, "concepts": [c.concept_id for c in semantic_rep.concepts]}
    })

    raw_sequence = isl_realization_engine.realize(semantic_rep, fallback_mode=fallback_mode)
    steps.append({
        "step": 6,
        "name": "ISL Realization Rules",
        "status": "completed",
        "data": [s.label for s in raw_sequence]
    })

    is_valid, validation_err = validator.validate_sequence(raw_sequence)
    if not is_valid:
        steps.append({"step": 7, "name": "Validator", "status": "error", "message": validation_err})
        return {
            "status": "unsupported",
            "transcript": transcript,
            "reason": validation_err,
            "steps": steps
        }

    steps.append({
        "step": 7,
        "name": "Validator",
        "status": "completed",
        "data": f"Passed JSON Schema & limit checks ({len(raw_sequence)} signs)"
    })
    steps.append({
        "step": 8,
        "name": "Approved Sign IDs",
        "status": "completed",
        "data": [s.sign_id for s in raw_sequence]
    })

    resolved_sequence, resolver_err = clip_resolver.resolve_sequence(raw_sequence)
    if resolver_err:
        steps.append({"step": 9, "name": "Clip Resolver", "status": "error", "message": resolver_err})
        return {
            "status": "unsupported",
            "transcript": transcript,
            "reason": resolver_err,
            "steps": steps
        }

    steps.append({
        "step": 9,
        "name": "Clip Resolver",
        "status": "completed",
        "data": f"Resolved {len(resolved_sequence)} clip URLs"
    })
    steps.append({
        "step": 10,
        "name": "Recorded Sign Clips",
        "status": "completed",
        "data": f"{len(resolved_sequence)} local H.264 video clips ready"
    })
    steps.append({
        "step": 11,
        "name": "Video Output",
        "status": "completed",
        "data": f"Generated playback sequence of {len(resolved_sequence)} signs"
    })

    nms_marker, facial_expr = isl_realization_engine.get_nms_marker(semantic_rep)

    return {
        "status": "supported",
        "transcript": transcript,
        "intent": semantic_rep.intent,
        "sequence": [s.model_dump() for s in resolved_sequence],
        "confidence": asr_conf,
        "total_signs": len(resolved_sequence),
        "duration_estimate_sec": round(len(resolved_sequence) * 1.5, 1),
        "has_unknowns": semantic_rep.has_unknowns,
        "nms_marker": nms_marker,
        "facial_expression": facial_expr,
        "steps": steps
    }

@router.post("/pipeline/export-video")
async def export_stitched_video(payload: Dict[str, Any] = Body(...)):
    clip_urls = payload.get("clip_urls", [])
    if not clip_urls:
        raise HTTPException(status_code=400, detail="No clip URLs provided for video export.")
    
    try:
        import asyncio
        download_url = await asyncio.to_thread(video_stitcher.stitch_clips, clip_urls)
        return {
            "success": True,
            "download_url": download_url
        }
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Failed to export stitched video: {str(e)}")

@router.websocket("/pipeline/live-stream")
async def live_audio_stream_endpoint(websocket: WebSocket):
    await websocket.accept()
    await websocket.send_json({
        "type": "connected",
        "message": "Connected to ISL Live Real-time Streaming Pipeline",
        "status": "ready"
    })

    try:
        while True:
            data = await websocket.receive_bytes()
            if not data or len(data) < 1000:
                continue

            t0 = time.time()
            
            # 1. Fast ASR transcription on sentence chunk
            try:
                transcript, asr_conf = asr_engine.transcribe_bytes(data, file_ext=".wav")
            except Exception as e:
                await websocket.send_json({
                    "type": "error",
                    "message": f"ASR decoding error: {str(e)}"
                })
                continue

            if not transcript or not transcript.strip():
                continue

            # 2. Fast Semantic Extraction with allow_unknown=True
            semantic_rep = semantic_extractor.extract(transcript, allow_unknown=True)
            if semantic_rep.status != "supported" or not semantic_rep.concepts:
                await websocket.send_json({
                    "type": "unsupported",
                    "transcript": transcript,
                    "reason": semantic_rep.reason
                })
                continue

            # 3. Fast ISL Realization Rules
            raw_seq = isl_realization_engine.realize(semantic_rep)

            # 4. Resolve Clips
            resolved_seq, err = clip_resolver.resolve_sequence(raw_seq)
            if err or not resolved_seq:
                await websocket.send_json({
                    "type": "unsupported",
                    "transcript": transcript,
                    "reason": err or "Clip resolution failed"
                })
                continue

            latency_ms = round((time.time() - t0) * 1000, 1)
            nms_marker, facial_expr = isl_realization_engine.get_nms_marker(semantic_rep)

            # Send translated sign sequence back immediately
            await websocket.send_json({
                "type": "live_translation",
                "transcript": transcript,
                "intent": semantic_rep.intent,
                "sequence": [s.model_dump() for s in resolved_seq],
                "confidence": asr_conf,
                "has_unknowns": semantic_rep.has_unknowns,
                "nms_marker": nms_marker,
                "facial_expression": facial_expr,
                "latency_ms": latency_ms,
                "timestamp": time.time()
            })

    except WebSocketDisconnect:
        print("[WebSocket] Client disconnected from live stream.")
    except Exception as e:
        print(f"[WebSocket] Live streaming error: {e}")
