import os
from pathlib import Path
from dotenv import load_dotenv
from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from fastapi.responses import FileResponse, Response

# Load environment variables from .env
load_dotenv()

from backend.app.api.routes import router as api_router

BASE_DIR = Path(__file__).resolve().parent.parent.parent
MEDIA_CLIPS_DIR = BASE_DIR / "media" / "clips"
MEDIA_EXPORTS_DIR = BASE_DIR / "media" / "exports"
FRONTEND_DIR = BASE_DIR / "frontend"

MEDIA_CLIPS_DIR.mkdir(parents=True, exist_ok=True)
MEDIA_EXPORTS_DIR.mkdir(parents=True, exist_ok=True)
FRONTEND_DIR.mkdir(parents=True, exist_ok=True)

app = FastAPI(
    title="English Voice to ISL MVP",
    description="Deterministic 11-step English Speech to Indian Sign Language pipeline",
    version="1.0.0"
)

# CORS middleware
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Mount media directories
app.mount("/media/clips", StaticFiles(directory=str(MEDIA_CLIPS_DIR)), name="clips")
app.mount("/media/exports", StaticFiles(directory=str(MEDIA_EXPORTS_DIR)), name="exports")

# Include API routes
app.include_router(api_router, prefix="/api")

# Mount ISL-to-Voice Recognition App & WebSocket
try:
    from isl_to_voice_model.backend.main import app as isl_vision_app, websocket_recognize
    app.mount("/api/isl-vision", isl_vision_app)
    
    @app.websocket("/ws/recognize")
    async def recognize_ws(websocket: WebSocket):
        await websocket_recognize(websocket)
except Exception as e:
    print(f"[Warning] Could not mount ISL-to-Voice module: {e}")

# Mount CSS and JS directly for absolute /css/style.css and /js/... paths
css_dir = FRONTEND_DIR / "css"
js_dir = FRONTEND_DIR / "js"
css_dir.mkdir(parents=True, exist_ok=True)
js_dir.mkdir(parents=True, exist_ok=True)

app.mount("/css", StaticFiles(directory=str(css_dir)), name="css")
app.mount("/js", StaticFiles(directory=str(js_dir)), name="js")
app.mount("/react_components", StaticFiles(directory=str(js_dir / "react_components")), name="react_components")
app.mount("/static", StaticFiles(directory=str(FRONTEND_DIR)), name="frontend_static")

@app.get("/favicon.ico")
def get_favicon():
    favicon_file = FRONTEND_DIR / "favicon.ico"
    if favicon_file.exists():
        return FileResponse(str(favicon_file))
    return Response(
        content=b'\x00\x00\x01\x00\x01\x00\x10\x10\x00\x00\x01\x00 \x00h\x04\x00\x00\x16\x00\x00\x00',
        media_type="image/x-icon"
    )

# Serve Frontend SPA
@app.get("/")
def serve_index():
    index_file = FRONTEND_DIR / "index.html"
    if index_file.exists():
        return FileResponse(str(index_file))
    return {"message": "Frontend UI file not found. Please check frontend/ directory."}

if __name__ == "__main__":
    import uvicorn
    uvicorn.run("backend.app.main:app", host="127.0.0.1", port=8000, reload=True)
