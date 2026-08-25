class AudioRecorder {
  constructor(canvasElement) {
    this.canvas = canvasElement;
    this.canvasCtx = canvasElement ? canvasElement.getContext('2d') : null;
    this.audioContext = null;
    this.analyser = null;
    this.source = null;
    this.stream = null;
    this.mediaRecorder = null;
    this.audioChunks = [];
    this.isRecording = false;
    this.animationId = null;

    // Web Speech API for Live Real-Time Continuous Recognition
    this.speechRecognition = null;
    this.isLiveMode = false;
    this.onLiveTranscript = null;
  }

  // Setup Live Continuous Speech Recognition
  startLiveRecognition(onSentenceCallback, onLiveInterimCallback) {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      console.warn("Web Speech API not supported in this browser, falling back to audio recording.");
      return false;
    }

    try {
      this.speechRecognition = new SpeechRecognition();
      this.speechRecognition.continuous = true;
      this.speechRecognition.interimResults = true;
      this.speechRecognition.lang = 'en-US';

      this.speechRecognition.onresult = (event) => {
        let interimTranscript = '';
        let finalTranscript = '';

        for (let i = event.resultIndex; i < event.results.length; ++i) {
          if (event.results[i].isFinal) {
            finalTranscript += event.results[i][0].transcript;
          } else {
            interimTranscript += event.results[i][0].transcript;
          }
        }

        if (interimTranscript && onLiveInterimCallback) {
          onLiveInterimCallback(interimTranscript.trim());
        }

        if (finalTranscript && finalTranscript.trim()) {
          console.log("[Live Speech] Sentence completed:", finalTranscript.trim());
          if (onSentenceCallback) {
            onSentenceCallback(finalTranscript.trim());
          }
        }
      };

      this.speechRecognition.onerror = (event) => {
        console.warn("[Live Speech] Recognition event/error:", event.error);
        if (event.error === 'no-speech') return;
        if (this.isLiveMode && (event.error === 'network' || event.error === 'audio-capture')) {
          try { this.speechRecognition.start(); } catch (e) {}
        }
      };

      this.speechRecognition.onend = () => {
        // Auto-restart recognition if live mode is still active
        if (this.isLiveMode) {
          try {
            this.speechRecognition.start();
          } catch (e) {}
        }
      };

      this.isLiveMode = true;
      this.speechRecognition.start();
      this.startWaveformOnly();
      return true;
    } catch (e) {
      console.error("Failed to start Live Speech Recognition:", e);
      return false;
    }
  }

  stopLiveRecognition() {
    this.isLiveMode = false;
    if (this.speechRecognition) {
      this.speechRecognition.stop();
      this.speechRecognition = null;
    }
    this.stopWaveformOnly();
  }

  // Waveform visualization
  async startWaveformOnly() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.source.connect(this.analyser);
      this.drawWaveform();
    } catch (e) {
      console.warn("Could not start waveform visualizer:", e);
    }
  }

  stopWaveformOnly() {
    if (this.stream) {
      this.stream.getTracks().forEach(t => t.stop());
      this.stream = null;
    }
    if (this.audioContext) {
      this.audioContext.close();
      this.audioContext = null;
    }
    if (this.animationId) {
      cancelAnimationFrame(this.animationId);
    }
    this.clearWaveform();
  }

  // Standard Push-To-Talk Audio Recording
  async start() {
    try {
      this.stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      this.audioChunks = [];

      this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
      this.analyser = this.audioContext.createAnalyser();
      this.analyser.fftSize = 256;
      this.source = this.audioContext.createMediaStreamSource(this.stream);
      this.source.connect(this.analyser);

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/wav';
      this.mediaRecorder = new MediaRecorder(this.stream, { mimeType });

      this.mediaRecorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
          this.audioChunks.push(e.data);
        }
      };

      this.mediaRecorder.start();
      this.isRecording = true;
      this.drawWaveform();
      return true;
    } catch (err) {
      console.error("Microphone error:", err);
      alert("Microphone error: Please allow microphone access in your browser.");
      return false;
    }
  }

  stop() {
    return new Promise((resolve) => {
      if (!this.mediaRecorder || !this.isRecording) {
        resolve(null);
        return;
      }

      this.mediaRecorder.onstop = () => {
        const audioBlob = new Blob(this.audioChunks, { type: this.mediaRecorder.mimeType });
        this.isRecording = false;
        this.stopWaveformOnly();
        resolve(audioBlob);
      };

      this.mediaRecorder.stop();
    });
  }

  drawWaveform() {
    if ((!this.isRecording && !this.isLiveMode) || !this.canvasCtx || !this.analyser) return;

    const bufferLength = this.analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);
    this.analyser.getByteFrequencyData(dataArray);

    const width = this.canvas.width = this.canvas.offsetWidth;
    const height = this.canvas.height = this.canvas.offsetHeight;

    this.canvasCtx.fillStyle = 'rgba(10, 12, 20, 0.4)';
    this.canvasCtx.fillRect(0, 0, width, height);

    const barWidth = (width / bufferLength) * 2.5;
    let x = 0;

    for (let i = 0; i < bufferLength; i++) {
      const barHeight = (dataArray[i] / 255) * height;

      let r = 99 + (i * 2);
      let g = 102 + (i * 3);
      let b = 241;
      if (this.isLiveMode) {
        r = 16;
        g = 185;
        b = 129;
      }

      this.canvasCtx.fillStyle = `rgb(${r}, ${g}, ${b})`;
      this.canvasCtx.fillRect(x, height - barHeight, barWidth, barHeight);
      x += barWidth + 1;
    }

    this.animationId = requestAnimationFrame(() => this.drawWaveform());
  }

  clearWaveform() {
    if (!this.canvasCtx) return;
    const width = this.canvas.width = this.canvas.offsetWidth;
    const height = this.canvas.height = this.canvas.offsetHeight;
    this.canvasCtx.fillStyle = 'rgba(10, 12, 20, 0.4)';
    this.canvasCtx.fillRect(0, 0, width, height);
  }
}
