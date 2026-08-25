import os
import sys
import socket
import argparse
from pathlib import Path
import webbrowser
import uvicorn

# Ensure the project root directory is on sys.path
BASE_DIR = Path(__file__).resolve().parent
if str(BASE_DIR) not in sys.path:
    sys.path.insert(0, str(BASE_DIR))

def find_available_port(host: str, starting_port: int, max_attempts: int = 20) -> int:
    """Finds an open port starting from starting_port."""
    for port in range(starting_port, starting_port + max_attempts):
        with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
            s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
            try:
                s.bind((host, port))
                return port
            except OSError:
                continue
    return starting_port

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Voice-to-ISL Gesture Studio Launcher")
    parser.add_argument("--port", type=int, default=int(os.getenv("PORT", 8000)), help="Port to run the server on")
    parser.add_argument("--host", type=str, default=os.getenv("HOST", "127.0.0.1"), help="Host to bind to")
    parser.add_argument("--no-browser", action="store_true", help="Do not automatically open the browser")
    args = parser.parse_args()

    host = args.host
    desired_port = args.port
    port = find_available_port(host, desired_port)

    if port != desired_port:
        print(f"⚠️ Port {desired_port} is already in use. Switched to available port: {port}")

    url = f"http://{host}:{port}"
    print("=" * 60)
    print("🚀 Starting Voice-to-ISL Gesture Studio MVP Server")
    print(f"📍 Web UI URL: {url}")
    print(f"📍 Backend API Docs: {url}/docs")
    print("=" * 60)

    if not args.no_browser:
        try:
            webbrowser.open(url)
        except Exception:
            pass

    uvicorn.run("backend.app.main:app", host=host, port=port, reload=True)

