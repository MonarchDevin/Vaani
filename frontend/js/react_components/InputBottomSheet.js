import React, { useState, useRef, useEffect } from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';
import { TypeSentenceIcon, MicIcon } from './Icons.js';

export const InputBottomSheet = () => {
  const [activeTab, setActiveTab] = useState('type'); // 'type' | 'audio'
  const [isRecording, setIsRecording] = useState(false);
  const [audioBlob, setAudioBlob] = useState(null);
  const [audioText, setAudioText] = useState('');
  const waveformCanvasRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);
  const fileInputRef = useRef(null);

  const {
    inputText,
    setInputText,
    translateText,
    translateVoice,
    isLoading,
    sequence,
    currentIndex,
    jumpToSign
  } = useApp();

  const QUICK_PROMPTS = [
    "Please sit here and wait",
    "I am very hungry and want food",
    "Do you need any help?",
    "Where is the hospital?",
    "My name is Rahul",
    "I wake up early every morning and eat breakfast"
  ];

  const handleTextSubmit = (e) => {
    e?.preventDefault();
    if (inputText.trim()) {
      translateText(inputText);
    }
  };

  const handlePromptClick = (prompt) => {
    setInputText(prompt);
    translateText(prompt);
  };

  // Push-to-Talk audio recording handlers
  const startRecording = async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      const audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioContextRef.current = audioCtx;
      const analyser = audioCtx.createAnalyser();
      analyser.fftSize = 128;
      const source = audioCtx.createMediaStreamSource(stream);
      source.connect(analyser);

      const canvas = waveformCanvasRef.current;
      const ctx = canvas ? canvas.getContext('2d') : null;

      const drawWaveform = () => {
        if (!analyser || !ctx || !canvas) return;
        const bufferLength = analyser.frequencyBinCount;
        const dataArray = new Uint8Array(bufferLength);
        analyser.getByteFrequencyData(dataArray);

        ctx.fillStyle = 'rgba(244, 246, 251, 0.5)';
        ctx.fillRect(0, 0, canvas.width, canvas.height);

        const barWidth = (canvas.width / bufferLength) * 2;
        let x = 0;
        for (let i = 0; i < bufferLength; i++) {
          const barHeight = (dataArray[i] / 255) * canvas.height;
          ctx.fillStyle = '#5e48e8';
          ctx.fillRect(x, canvas.height - barHeight, barWidth - 1, barHeight);
          x += barWidth;
        }
        animFrameRef.current = requestAnimationFrame(drawWaveform);
      };
      drawWaveform();

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/wav';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.start();
      setIsRecording(true);
      setAudioText('Listening... Speak clearly in English');
    } catch (err) {
      console.error('Microphone error:', err);
      alert('Microphone access required. Please allow microphone permission.');
    }
  };

  const stopRecording = () => {
    const recorder = mediaRecorderRef.current;
    if (recorder && isRecording) {
      recorder.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: recorder.mimeType });
        setAudioBlob(blob);
        setIsRecording(false);
        setAudioText('Audio recorded! Click Translate to generate ISL.');
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        if (streamRef.current) {
          streamRef.current.getTracks().forEach(t => t.stop());
        }
        if (audioContextRef.current) {
          audioContextRef.current.close();
        }
        // Auto trigger translation
        translateVoice(blob);
      };
      recorder.stop();
    }
  };

  const handleFileUpload = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAudioBlob(file);
      setAudioText(`Loaded: ${file.name}`);
      translateVoice(file);
    }
  };

  return (
    <div className="input-bottom-sheet">
      {/* Top Segmented Tabs */}
      <div className="input-tabs-bar">
        <button
          className={`input-tab-btn ${activeTab === 'type' ? 'active' : ''}`}
          onClick={() => setActiveTab('type')}
        >
          <TypeSentenceIcon size={16} />
          <span>Type Sentence</span>
        </button>

        <button
          className={`input-tab-btn ${activeTab === 'audio' ? 'active' : ''}`}
          onClick={() => setActiveTab('audio')}
        >
          <MicIcon size={16} />
          <span>Record Audio</span>
        </button>
      </div>

      {/* Tab 1: Type Sentence */}
      {activeTab === 'type' && (
        <>
          <div className="sentence-textarea-wrapper">
            <textarea
              className="sentence-textarea"
              placeholder="Type your sentence here..."
              value={inputText}
              maxLength={200}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.shiftKey) {
                  e.preventDefault();
                  handleTextSubmit();
                }
              }}
            />
            <span className="char-counter">{inputText.length}/200</span>
          </div>

          {/* Quick Prompts Carousel */}
          <div className="prompts-carousel">
            {QUICK_PROMPTS.map((prompt, idx) => (
              <button
                key={idx}
                className="prompt-mini-chip"
                onClick={() => handlePromptClick(prompt)}
              >
                {prompt}
              </button>
            ))}
          </div>

          <button
            className="btn-primary-play"
            onClick={handleTextSubmit}
            disabled={isLoading || !inputText.trim()}
          >
            <span>{isLoading ? '⏳ Processing...' : '▶ Play / Translate'}</span>
          </button>
        </>
      )}

      {/* Tab 2: Record Audio */}
      {activeTab === 'audio' && (
        <div className="audio-tab-container">
          <canvas
            ref={waveformCanvasRef}
            className="audio-waveform-canvas"
            width={340}
            height={38}
          />

          <button
            className={`mic-recording-btn ${isRecording ? 'recording' : ''}`}
            onClick={isRecording ? stopRecording : startRecording}
            title={isRecording ? 'Click to stop recording' : 'Click to start recording'}
          >
            {isRecording ? '⏹' : '🎤'}
          </button>

          <div className="audio-status-label">
            {audioText || 'Press microphone to record speech with Faster-Whisper'}
          </div>

          <input
            type="file"
            ref={fileInputRef}
            accept="audio/*"
            style={{ display: 'none' }}
            onChange={handleFileUpload}
          />

          <button
            style={{
              background: 'transparent',
              border: '1px solid #dcdff0',
              borderRadius: '8px',
              padding: '0.4rem 0.8rem',
              fontSize: '0.75rem',
              color: 'var(--text-secondary)',
              cursor: 'pointer'
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            📂 Upload Audio File (.wav/.mp3)
          </button>
        </div>
      )}

      {/* Active Sequence Chips Queue */}
      {sequence && sequence.length > 0 && (
        <div style={{ marginTop: '0.2rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
            SIGN SEQUENCE ({sequence.length} SIGNS)
          </div>
          <div className="sequence-chips-scroll">
            {sequence.map((item, idx) => (
              <button
                key={idx}
                className={`sign-pill-chip ${idx === currentIndex ? 'active' : ''}`}
                onClick={() => jumpToSign(idx)}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
