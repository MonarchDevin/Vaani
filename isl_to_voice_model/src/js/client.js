/**
 * Backend API & Real-time WebSocket Client.
 * Handles continuous landmark streaming, telemetry reception, and REST endpoints.
 */

class ISLBackendClient {
  constructor() {
    this.ws = null;
    this.isConnected = false;
    this.onTelemetry = null;
    this.onStatusChange = null;
    this.reconnectTimer = null;
    this.isReconnecting = false;
  }

  connectWebSocket() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const host = window.location.host || 'localhost:8000';
    const wsUrl = `${protocol}//${host}/ws/recognize`;

    try {
      this.ws = new WebSocket(wsUrl);

      this.ws.onopen = () => {
        this.isConnected = true;
        this.isReconnecting = false;
        console.log('Connected to ISL recognition WebSocket.');
        if (this.onStatusChange) this.onStatusChange(true);
      };

      this.ws.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (this.onTelemetry) {
            this.onTelemetry(data);
          }
        } catch (err) {
          console.error('Error parsing WebSocket message:', err);
        }
      };

      this.ws.onclose = () => {
        this.isConnected = false;
        if (this.onStatusChange) this.onStatusChange(false);
        this.scheduleReconnect();
      };

      this.ws.onerror = (err) => {
        console.warn('WebSocket error:', err);
        this.ws.close();
      };
    } catch (e) {
      console.error('Could not create WebSocket:', e);
      this.scheduleReconnect();
    }
  }

  scheduleReconnect() {
    if (this.isReconnecting) return;
    this.isReconnecting = true;
    clearTimeout(this.reconnectTimer);
    this.reconnectTimer = setTimeout(() => {
      this.connectWebSocket();
    }, 2500);
  }

  sendFrame(frameData) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      // Prevent latency backlog: drop frame if network socket still has pending bytes
      if (this.ws.bufferedAmount > 0) {
        return;
      }
      this.ws.send(JSON.stringify({
        type: 'frame',
        data: frameData
      }));
    }
  }

  sendReset() {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'reset' }));
    }
  }

  // REST API Methods
  async getSigns() {
    const res = await fetch('/api/signs');
    return await res.json();
  }

  async getVoices() {
    const res = await fetch('/api/voices');
    return await res.json();
  }

  async modifySentence(action, signId = null, displayName = null) {
    const res = await fetch('/api/sentence/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        action: action,
        sign_id: signId,
        display_name: displayName
      })
    });
    return await res.json();
  }

  async fetchSpeechAudio(text, voice = null, rate = '+0%', pitch = '+0Hz') {
    const res = await fetch('/api/tts', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        text: text,
        voice: voice,
        rate: rate,
        pitch: pitch
      })
    });
    if (!res.ok) throw new Error('Speech synthesis failed');
    return await res.blob();
  }

  async saveRecording(signId, signerId, fps, features, displayName = null, spokenPhrase = null) {
    const res = await fetch('/api/record', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        sign_id: signId,
        signer_id: signerId,
        fps: fps,
        features: features,
        display_name: displayName,
        spoken_phrase: spokenPhrase
      })
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to save recording' }));
      throw new Error(err.detail || 'Failed to save recording');
    }
    return await res.json();
  }

  async runEvaluation(holdoutSigner = 'signer_test_003') {
    const res = await fetch(`/api/evaluate?holdout_signer=${encodeURIComponent(holdoutSigner)}`);
    return await res.json();
  }

  async getSignSample(signId) {
    const res = await fetch(`/api/signs/${encodeURIComponent(signId)}/sample`);
    if (!res.ok) throw new Error(`Could not load sample for sign ${signId}`);
    return await res.json();
  }

  async runLOSOEvaluation() {
    const res = await fetch('/api/evaluate/loso');
    return await res.json();
  }

  async updateSign(signId, data) {
    const res = await fetch(`/api/signs/${encodeURIComponent(signId)}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data)
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to update sign' }));
      throw new Error(err.detail || 'Failed to update sign');
    }
    return await res.json();
  }

  async deleteSign(signId) {
    const res = await fetch(`/api/signs/${encodeURIComponent(signId)}`, {
      method: 'DELETE'
    });
    if (!res.ok) {
      const err = await res.json().catch(() => ({ detail: 'Failed to delete sign' }));
      throw new Error(err.detail || 'Failed to delete sign');
    }
    return await res.json();
  }
}

window.ISLBackendClient = ISLBackendClient;
