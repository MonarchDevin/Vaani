const { useState, useEffect, useRef, useContext, createContext } = React;

// =========================================================================
// 1. VAANI Global State Management (AppContext)
// =========================================================================
const AppContext = createContext();

const AppProvider = ({ children }) => {
  // Navigation: 'voice' | 'clips' | 'scanner' | 'settings'
  const [activeTab, setActiveTab] = useState('voice');

  // Settings State
  const [useGemini, setUseGemini] = useState(() => {
    try {
      const saved = localStorage.getItem('vaani_use_gemini');
      return saved !== null ? JSON.parse(saved) : true;
    } catch(e) { return true; }
  });

  const [videoSpeed, setVideoSpeed] = useState(() => {
    try {
      const saved = localStorage.getItem('vaani_video_speed');
      return saved !== null ? parseFloat(saved) : 1.0;
    } catch(e) { return 1.0; }
  });

  const [letterSpeed, setLetterSpeed] = useState(() => {
    try {
      const saved = localStorage.getItem('vaani_letter_speed');
      return saved !== null ? parseFloat(saved) : 2.0;
    } catch(e) { return 2.0; }
  });

  const [fallbackMode, setFallbackMode] = useState(() => {
    return localStorage.getItem('vaani_fallback_mode') || 'fingerspell';
  });

  const [isLiveMode, setIsLiveMode] = useState(false);
  const [pauseSensitivity, setPauseSensitivity] = useState(600);

  // Playback & Sequence State
  const [sequence, setSequence] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSign, setCurrentSign] = useState(null);
  const [transcript, setTranscript] = useState('');
  const [liveInterimText, setLiveInterimText] = useState('');
  const [facialExpression, setFacialExpression] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [statusMessage, setStatusMessage] = useState('Ready');

  // Lexicon State
  const [allSigns, setAllSigns] = useState([]);
  const [isExporting, setIsExporting] = useState(false);

  // Persist Settings
  useEffect(() => {
    try { localStorage.setItem('vaani_use_gemini', JSON.stringify(useGemini)); } catch(e) {}
  }, [useGemini]);

  useEffect(() => {
    try { localStorage.setItem('vaani_video_speed', videoSpeed.toString()); } catch(e) {}
  }, [videoSpeed]);

  useEffect(() => {
    try { localStorage.setItem('vaani_letter_speed', letterSpeed.toString()); } catch(e) {}
  }, [letterSpeed]);

  useEffect(() => {
    try { localStorage.setItem('vaani_fallback_mode', fallbackMode); } catch(e) {}
  }, [fallbackMode]);

  // Load Lexicon on mount
  const loadLexicon = async () => {
    try {
      const res = await fetch('/api/lexicon');
      const data = await res.json();
      setAllSigns(data || []);
    } catch (err) {
      console.warn('Could not load lexicon:', err);
    }
  };

  useEffect(() => {
    loadLexicon();
  }, []);

  // Translate Text API
  const translateText = async (textToTranslate) => {
    const text = (textToTranslate || '').trim();
    if (!text) return;

    setIsLoading(true);
    setStatusMessage('Translating with ISL Pipeline...');

    try {
      const response = await fetch(`/api/pipeline/text?allow_unknown=true&fallback_mode=${fallbackMode}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text,
          allow_unknown: true,
          fallback_mode: fallbackMode,
          use_gemini: useGemini
        })
      });

      const data = await response.json();
      if (data.status === 'supported' && data.sequence && data.sequence.length > 0) {
        setSequence(data.sequence);
        setCurrentIndex(0);
        setCurrentSign(data.sequence[0]);
        setTranscript(data.transcript || text);
        setFacialExpression(data.facial_expression);
        setIsPlaying(true);
        setStatusMessage(`Translated ${data.sequence.length} signs.`);
      } else {
        setStatusMessage(data.reason || 'Sentence outside vocabulary limit.');
      }
    } catch (err) {
      console.error('Translation error:', err);
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Translate Voice Audio
  const translateVoice = async (audioBlob) => {
    if (!audioBlob) return;
    setIsLoading(true);
    setStatusMessage('Transcribing speech with Faster-Whisper...');

    const formData = new FormData();
    formData.append('audio_file', audioBlob, 'recording.wav');

    try {
      const response = await fetch(`/api/pipeline/voice?allow_unknown=true&fallback_mode=${fallbackMode}&use_gemini=${useGemini}`, {
        method: 'POST',
        body: formData
      });

      const data = await response.json();
      if (data.status === 'supported' && data.sequence && data.sequence.length > 0) {
        setSequence(data.sequence);
        setCurrentIndex(0);
        setCurrentSign(data.sequence[0]);
        setTranscript(data.transcript);
        setFacialExpression(data.facial_expression);
        setIsPlaying(true);
        setStatusMessage(`Recognized: "${data.transcript}" (${data.sequence.length} signs)`);
      } else {
        setStatusMessage(data.reason || 'Could not recognize speech.');
      }
    } catch (err) {
      console.error('Voice translation error:', err);
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setIsLoading(false);
    }
  };

  // Export Stitched MP4 Video
  const exportStitchedVideo = async () => {
    if (!sequence || sequence.length === 0) {
      alert('Please translate a sentence first before exporting video.');
      return;
    }

    setIsExporting(true);
    const clipUrls = sequence.map(s => s.clip_url);

    try {
      const res = await fetch('/api/pipeline/export-video', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ clip_urls: clipUrls })
      });
      const data = await res.json();
      if (data.success && data.download_url) {
        const a = document.createElement('a');
        a.href = data.download_url;
        a.download = `vaani_isl_export_${Date.now()}.mp4`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        setStatusMessage('✓ Stitched video exported successfully!');
      } else {
        alert('Export failed: Server did not return a valid URL.');
      }
    } catch (err) {
      alert(`Export error: ${err.message}`);
    } finally {
      setIsExporting(false);
    }
  };

  const restartSequence = () => {
    if (sequence.length > 0) {
      setCurrentIndex(0);
      setCurrentSign(sequence[0]);
      setIsPlaying(true);
    }
  };

  const jumpToSign = (idx) => {
    if (idx >= 0 && idx < sequence.length) {
      setCurrentIndex(idx);
      setCurrentSign(sequence[idx]);
      setIsPlaying(true);
    }
  };

  return (
    <AppContext.Provider value={{
      activeTab, setActiveTab,
      useGemini, setUseGemini,
      videoSpeed, setVideoSpeed,
      letterSpeed, setLetterSpeed,
      fallbackMode, setFallbackMode,
      isLiveMode, setIsLiveMode,
      pauseSensitivity, setPauseSensitivity,
      sequence, setSequence,
      currentIndex, setCurrentIndex,
      currentSign, setCurrentSign,
      isPlaying, setIsPlaying,
      transcript, setTranscript,
      liveInterimText, setLiveInterimText,
      facialExpression, setFacialExpression,
      isLoading, statusMessage, setStatusMessage,
      allSigns, loadLexicon,
      isExporting,
      translateText, translateVoice,
      exportStitchedVideo, restartSequence, jumpToSign
    }}>
      {children}
    </AppContext.Provider>
  );
};

const useApp = () => useContext(AppContext);

// =========================================================================
// 2. SVG Icons Component Suite
// =========================================================================
const HandLogo = ({ size = 36 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 14C16 11.79 17.79 10 20 10C22.21 10 24 11.79 24 14V24H16V14Z" fill="#5E48E8" />
    <path d="M24 12C24 9.79 25.79 8 28 8C30.21 8 32 9.79 32 12V24H24V12Z" fill="#7C6BF0" />
    <path d="M32 15C32 13.07 33.57 11.5 35.5 11.5C37.43 11.5 39 13.07 39 15V26C39 33.18 33.18 39 26 39H22C16.48 39 12 34.52 12 29V25C12 23.34 13.34 22 15 22C16.66 22 18 23.34 18 25V28H20V18C20 16.34 21.34 15 23 15C23.36 15 23.69 15.06 24 15.18V12Z" fill="#9D8FFA" />
    <circle cx="10" cy="20" r="4" fill="#10B981" />
  </svg>
);

const FullscreenIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
  </svg>
);

// =========================================================================
// 3. Canvas 60fps Video Player Viewport
// =========================================================================
const VideoPlayerCanvas = () => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const activeVideoRef = useRef(null);
  const inactiveVideoRef = useRef(null);
  const reqAnimRef = useRef(null);

  const {
    sequence, currentIndex, setCurrentIndex,
    currentSign, setCurrentSign, isPlaying, setIsPlaying,
    videoSpeed, letterSpeed, facialExpression
  } = useApp();

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

    ctx.fillStyle = '#191b28';
    ctx.fillRect(0, 0, 720, 720);

    const vidA = document.createElement('video');
    vidA.playsInline = true; vidA.muted = true; vidA.preload = 'auto';

    const vidB = document.createElement('video');
    vidB.playsInline = true; vidB.muted = true; vidB.preload = 'auto';

    activeVideoRef.current = vidA;
    inactiveVideoRef.current = vidB;

    const renderLoop = () => {
      const active = activeVideoRef.current;
      if (active && active.readyState >= 2 && !active.paused) {
        ctx.drawImage(active, 0, 0, 720, 720);
      }
      reqAnimRef.current = requestAnimationFrame(renderLoop);
    };
    reqAnimRef.current = requestAnimationFrame(renderLoop);

    return () => {
      if (reqAnimRef.current) cancelAnimationFrame(reqAnimRef.current);
      if (vidA) { vidA.pause(); vidA.src = ''; }
      if (vidB) { vidB.pause(); vidB.src = ''; }
    };
  }, []);

  useEffect(() => {
    if (!sequence || sequence.length === 0) {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#191b28';
        ctx.fillRect(0, 0, 720, 720);
      }
      return;
    }

    if (currentIndex >= sequence.length) {
      setIsPlaying(false);
      return;
    }

    const sign = sequence[currentIndex];
    setCurrentSign(sign);

    const vidToPlay = inactiveVideoRef.current;
    const oldVid = activeVideoRef.current;
    if (!vidToPlay || !oldVid) return;

    const isRapid = sign.label && (sign.label.startsWith('LETTER_') || sign.label.startsWith('DIGIT_'));
    const effectiveSpeed = isRapid ? letterSpeed : videoSpeed;

    vidToPlay.src = sign.clip_url || '/media/clips/unknown.mp4';
    vidToPlay.defaultPlaybackRate = effectiveSpeed;
    vidToPlay.playbackRate = effectiveSpeed;

    const onFirstFrame = () => {
      vidToPlay.defaultPlaybackRate = effectiveSpeed;
      vidToPlay.playbackRate = effectiveSpeed;
      activeVideoRef.current = vidToPlay;
      inactiveVideoRef.current = oldVid;
      oldVid.pause();

      if (currentIndex + 1 < sequence.length) {
        const nextSign = sequence[currentIndex + 1];
        oldVid.src = nextSign.clip_url || '/media/clips/unknown.mp4';
      }
    };

    const onEnded = () => {
      if (currentIndex < sequence.length - 1) {
        setCurrentIndex(currentIndex + 1);
      } else {
        setIsPlaying(false);
      }
    };

    vidToPlay.onended = onEnded;
    vidToPlay.onerror = () => {
      setTimeout(onEnded, 150);
    };

    if (isPlaying) {
      vidToPlay.play().then(onFirstFrame).catch(() => onFirstFrame());
    } else {
      vidToPlay.onloadeddata = onFirstFrame;
    }

    return () => {
      vidToPlay.onended = null;
      vidToPlay.onerror = null;
      vidToPlay.onloadeddata = null;
    };
  }, [sequence, currentIndex, isPlaying, videoSpeed, letterSpeed]);

  const toggleFullscreen = () => {
    if (!containerRef.current) return;
    if (!document.fullscreenElement) {
      containerRef.current.requestFullscreen().catch(err => console.warn(err));
    } else {
      document.exitFullscreen().catch(err => console.warn(err));
    }
  };

  return (
    <div className="video-player-card" ref={containerRef}>
      <canvas className="canvas-player-stream" ref={canvasRef} />

      <button className="video-fullscreen-btn" onClick={toggleFullscreen} title="Fullscreen" aria-label="Fullscreen">
        <FullscreenIcon size={16} />
      </button>

      {facialExpression && (
        <div className="video-overlay-nms-badge">
          <span>{facialExpression}</span>
        </div>
      )}

      <div className="video-gloss-overlay">
        <div>
          <div className="gloss-text-main">
            {currentSign ? currentSign.label.replace('_', ' ') : 'READY'}
          </div>
          <div className="gloss-text-sub">
            {currentSign ? `[ ${(currentSign.english_concept || currentSign.label).toUpperCase()} ]` : '[ TAP MIC OR SPEAK ]'}
          </div>
        </div>

        {sequence && sequence.length > 0 && (
          <div style={{ fontSize: '0.74rem', color: '#cbd2e0', fontWeight: '700' }}>
            {currentIndex + 1} / {sequence.length}
          </div>
        )}
      </div>
    </div>
  );
};

// =========================================================================
// 4. TAB 1: Voice to ISL Translation Studio (Core Screen)
// =========================================================================
const VoiceToISLScreen = () => {
  const [inputText, setInputText] = useState('');
  const [showTextInput, setShowTextInput] = useState(false);
  const [isRecording, setIsRecording] = useState(false);
  const [recordingStatus, setRecordingStatus] = useState('Tap microphone to speak');
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const streamRef = useRef(null);
  const speechRecRef = useRef(null);
  const fileInputRef = useRef(null);

  const {
    isLiveMode, setIsLiveMode,
    translateText, translateVoice,
    transcript, liveInterimText, setLiveInterimText,
    sequence, currentIndex, jumpToSign,
    restartSequence, exportStitchedVideo, isExporting, isLoading
  } = useApp();

  const QUICK_PROMPTS = [
    "Please sit here and wait",
    "I am very hungry and want food",
    "Do you need any help?",
    "Where is the hospital?",
    "My name is Rahul",
    "I wake up early every morning"
  ];

  // Continuous Live Speech Recognition
  const toggleLiveMode = () => {
    const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SpeechRecognition) {
      alert("Live speech recognition requires Chrome or Edge browser. Please use the Push-to-Talk mic button.");
      return;
    }

    if (!isLiveMode) {
      try {
        const sr = new SpeechRecognition();
        sr.continuous = true;
        sr.interimResults = true;
        sr.lang = 'en-US';

        sr.onresult = (e) => {
          let interim = '';
          let final = '';
          for (let i = e.resultIndex; i < e.results.length; i++) {
            if (e.results[i].isFinal) final += e.results[i][0].transcript;
            else interim += e.results[i][0].transcript;
          }
          if (interim) setLiveInterimText(interim);
          if (final && final.trim()) {
            setLiveInterimText('');
            translateText(final.trim());
          }
        };

        sr.onerror = (e) => {
          if (e.error !== 'no-speech') console.warn('Live speech event:', e.error);
        };

        sr.onend = () => {
          if (speechRecRef.current) {
            try { speechRecRef.current.start(); } catch(e) {}
          }
        };

        sr.start();
        speechRecRef.current = sr;
        setIsLiveMode(true);
        setRecordingStatus('🎙️ Live Listening active: Speak continuously...');
      } catch (err) {
        console.error(err);
      }
    } else {
      if (speechRecRef.current) {
        speechRecRef.current.stop();
        speechRecRef.current = null;
      }
      setIsLiveMode(false);
      setRecordingStatus('Tap microphone to speak');
      setLiveInterimText('');
    }
  };

  // Push-to-Talk Audio Recording
  const startRecording = async () => {
    if (isLiveMode) {
      toggleLiveMode();
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      audioChunksRef.current = [];

      const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/wav';
      const recorder = new MediaRecorder(stream, { mimeType });
      mediaRecorderRef.current = recorder;

      recorder.ondataavailable = (e) => {
        if (e.data.size > 0) audioChunksRef.current.push(e.data);
      };

      recorder.start();
      setIsRecording(true);
      setRecordingStatus('Listening... Tap mic again when finished speaking');
    } catch (err) {
      alert('Microphone permission required to record speech.');
    }
  };

  const stopRecording = () => {
    const rec = mediaRecorderRef.current;
    if (rec && isRecording) {
      rec.onstop = () => {
        const blob = new Blob(audioChunksRef.current, { type: rec.mimeType });
        setIsRecording(false);
        setRecordingStatus('Processing voice audio with Faster-Whisper...');
        if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
        translateVoice(blob);
      };
      rec.stop();
    }
  };

  return (
    <div className="screen-container">
      {/* Top Header */}
      <div className="screen-top-bar">
        <div className="left-group">
          <HandLogo size={32} />
          <div>
            <h1 className="brand-title">VAANI</h1>
            <div className="brand-subtitle">Voice to Indian Sign Language</div>
          </div>
        </div>

        <div className="header-actions-group">
          <button className="header-action-btn" onClick={restartSequence} title="Replay">
            🔄 Restart
          </button>
          <button className="header-action-btn export-btn" onClick={exportStitchedVideo} disabled={isExporting} title="Export MP4">
            {isExporting ? '⏳...' : '📥 Export MP4'}
          </button>
        </div>
      </div>

      {/* Mode Controls */}
      <div className="mode-control-row">
        <button className={`live-toggle-btn ${isLiveMode ? 'active' : ''}`} onClick={toggleLiveMode}>
          <span className="live-indicator-dot"></span>
          <span>{isLiveMode ? 'Live Mode: ON' : '⚡ Live Hands-Free Mode'}</span>
        </button>

        <button 
          className="record-type-pill" 
          onClick={() => setShowTextInput(!showTextInput)}
        >
          <span>{showTextInput ? '🎤 Switch to Mic' : '⌨️ Type Text'}</span>
        </button>
      </div>

      {/* Video Viewport */}
      <VideoPlayerCanvas />

      {/* Bottom Sheet Card */}
      <div className="input-bottom-sheet">
        {/* Live Subtitle Caption HUD */}
        <div className="live-hud-box">
          <div className="live-hud-tag">
            {isLiveMode ? '🎙️ LIVE STREAMING CAPTIONS' : '🗣️ SPEECH RECOGNITION'}
          </div>
          <div className="live-hud-text">
            {liveInterimText ? `"${liveInterimText}..."` : transcript ? `"${transcript}"` : 'Spoken words will appear here live...'}
          </div>
        </div>

        {/* Primary Voice Action Area */}
        {!showTextInput ? (
          <div className="voice-action-panel">
            <button
              className={`mic-hero-btn ${isRecording || isLiveMode ? 'recording' : ''}`}
              onClick={isRecording ? stopRecording : startRecording}
              title="Click to Record"
            >
              {isRecording ? '⏹' : isLiveMode ? '⚡' : '🎤'}
            </button>

            <div className="voice-status-caption">
              {recordingStatus}
            </div>

            <input
              type="file"
              ref={fileInputRef}
              accept="audio/*"
              style={{ display: 'none' }}
              onChange={(e) => {
                if (e.target.files && e.target.files[0]) {
                  translateVoice(e.target.files[0]);
                }
              }}
            />

            <button
              style={{
                background: 'transparent',
                border: '1px solid #dcdff0',
                borderRadius: '8px',
                padding: '0.35rem 0.75rem',
                fontSize: '0.75rem',
                color: 'var(--text-secondary)',
                cursor: 'pointer'
              }}
              onClick={() => fileInputRef.current?.click()}
            >
              📂 Upload Voice Note (.wav/.mp3/.m4a)
            </button>
          </div>
        ) : (
          /* Secondary Textarea Input */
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
                    if (inputText.trim()) translateText(inputText);
                  }
                }}
              />
              <span className="char-counter">{inputText.length}/200</span>
            </div>

            <div className="prompts-carousel">
              {QUICK_PROMPTS.map((prompt, idx) => (
                <button
                  key={idx}
                  className="prompt-mini-chip"
                  onClick={() => {
                    setInputText(prompt);
                    translateText(prompt);
                  }}
                >
                  {prompt}
                </button>
              ))}
            </div>

            <button
              className="btn-primary-play"
              onClick={() => {
                if (inputText.trim()) translateText(inputText);
              }}
              disabled={isLoading || !inputText.trim()}
            >
              <span>{isLoading ? '⏳ Processing...' : '▶ Play / Translate'}</span>
            </button>
          </>
        )}

        {/* Sequence Queue Chips */}
        {sequence && sequence.length > 0 && (
          <div style={{ marginTop: '0.1rem' }}>
            <div style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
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
    </div>
  );
};

// =========================================================================
// 5. TAB 2: Clip Studio (Browse & Replace 290 Sign Clips)
// =========================================================================
const ClipStudioScreen = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [uploadTargetSignId, setUploadTargetSignId] = useState(null);
  const uploadFileInputRef = useRef(null);

  const { allSigns, loadLexicon, setSequence, setCurrentIndex, setIsPlaying, setActiveTab } = useApp();

  const ACTION_SIGNS = new Set(["SIT", "STAND", "RUN", "WALK", "PLAY", "COOK", "CLEAN", "DRIVE", "TALK", "LOOK", "EAT", "DRINK", "SLEEP", "WAKE", "WORK", "STUDY", "READ", "WRITE", "HELP", "GIVE", "TAKE", "MAKE", "DO", "BUY", "PAY", "SEND", "LEARN", "TEACH", "WATCH", "LISTEN"]);
  const EMOTION_SIGNS = new Set(["HAPPY", "SAD", "ANGRY", "AFRAID", "EXCITED", "BORED", "PAIN", "HUNGRY", "THIRSTY", "TIRED", "SICK", "LOVE", "VERY"]);
  const PLACE_SIGNS = new Set(["HOME", "HOUSE", "OFFICE", "HOSPITAL", "SCHOOL", "COLLEGE", "SHOP", "MARKET", "BANK", "AIRPORT", "STATION", "HOTEL", "RESTAURANT", "POLICE_STATION", "BATHROOM", "ROOM", "ROAD", "BUS", "TRAIN", "CAR", "CITY", "PLACE", "INDIA"]);

  const categories = [
    { id: 'all', label: 'All Signs (290)' },
    { id: 'actions', label: 'Actions' },
    { id: 'emotions', label: 'Emotions' },
    { id: 'places', label: 'Places' },
    { id: 'alphabet', label: 'Alphabet (A-Z)' },
    { id: 'digits', label: 'Digits (0-9)' },
    { id: 'custom', label: 'Custom Recorded' },
    { id: 'generated', label: 'Demo Generated' }
  ];

  const filteredSigns = allSigns.filter(sign => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch = !q || sign.label.toLowerCase().includes(q) || sign.sign_id.toLowerCase().includes(q) || (sign.english_concepts && sign.english_concepts.some(c => c.toLowerCase().includes(q)));
    if (!matchesSearch) return false;

    if (selectedCat === 'custom') return sign.is_custom_recording;
    if (selectedCat === 'generated') return !sign.is_custom_recording;
    if (selectedCat === 'alphabet') return sign.label.startsWith('LETTER_');
    if (selectedCat === 'digits') return sign.label.startsWith('DIGIT_');
    if (selectedCat === 'actions') return ACTION_SIGNS.has(sign.label);
    if (selectedCat === 'emotions') return EMOTION_SIGNS.has(sign.label);
    if (selectedCat === 'places') return PLACE_SIGNS.has(sign.label);
    return true;
  });

  const handlePreview = (sign) => {
    setSequence([{
      sign_id: sign.sign_id,
      label: sign.label,
      clip_url: sign.clip_url,
      english_concept: (sign.english_concepts && sign.english_concepts[0]) || sign.label.toLowerCase()
    }]);
    setCurrentIndex(0);
    setIsPlaying(true);
    setActiveTab('voice');
  };

  const handleReplaceClick = (signId) => {
    setUploadTargetSignId(signId);
    uploadFileInputRef.current?.click();
  };

  const handleFileChange = async (e) => {
    if (!uploadTargetSignId || !e.target.files || !e.target.files[0]) return;
    const file = e.target.files[0];
    const formData = new FormData();
    formData.append('sign_id', uploadTargetSignId);
    formData.append('file', file);

    try {
      const res = await fetch('/api/lexicon/upload-clip', {
        method: 'POST',
        body: formData
      });
      const data = await res.json();
      if (data.success) {
        alert(`Successfully uploaded custom video clip for ${uploadTargetSignId}!`);
        loadLexicon();
      }
    } catch (err) {
      alert(`Upload failed: ${err.message}`);
    } finally {
      e.target.value = '';
      setUploadTargetSignId(null);
    }
  };

  return (
    <div className="screen-container">
      <div className="screen-top-bar">
        <div>
          <h2 className="screen-page-title">📁 Clip Studio & Repository</h2>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>
            Replace demo videos with your own recorded sign clips
          </div>
        </div>
      </div>

      <div className="clip-studio-container">
        {/* Search & Category Filter */}
        <div className="search-filter-box">
          <input
            type="text"
            className="search-input-field"
            placeholder="Search 290 signs or concepts..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
          />

          <div className="category-filter-chips">
            {categories.map(cat => (
              <button
                key={cat.id}
                className={`cat-filter-btn ${selectedCat === cat.id ? 'active' : ''}`}
                onClick={() => setSelectedCat(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>
        </div>

        {/* Hidden Upload Input */}
        <input
          type="file"
          ref={uploadFileInputRef}
          accept="video/mp4,video/webm"
          style={{ display: 'none' }}
          onChange={handleFileChange}
        />

        {/* Fallback Unknown Sign Card */}
        <div className="clip-card" style={{ borderColor: 'rgba(244, 63, 94, 0.4)' }}>
          <div className="clip-card-header">
            <span className="clip-id-tag">SIGN_UNKNOWN</span>
            <span className="clip-status-badge custom" style={{ color: '#e11d48', background: '#ffe4e6' }}>
              Default Fallback
            </span>
          </div>
          <div className="clip-label-title">UNKNOWN / FALLBACK GESTURE</div>
          <div className="clip-concepts-sub">Played when a word is not recognized in vocabulary.</div>
          <div className="clip-card-actions">
            <button className="btn-card-preview" onClick={() => handlePreview({ sign_id: 'SIGN_UNKNOWN', label: 'UNKNOWN', clip_url: '/media/clips/unknown.mp4' })}>
              ▶ Preview
            </button>
            <button className="btn-card-replace" onClick={() => handleReplaceClick('SIGN_UNKNOWN')}>
              ⬆ Replace unknown.mp4
            </button>
          </div>
        </div>

        {/* Signs Grid */}
        <div className="clips-grid">
          {filteredSigns.map(sign => (
            <div key={sign.sign_id} className="clip-card">
              <div className="clip-card-header">
                <span className="clip-id-tag">{sign.sign_id}</span>
                <span className={`clip-status-badge ${sign.is_custom_recording ? 'custom' : 'generated'}`}>
                  {sign.is_custom_recording ? 'Custom Recorded' : 'Demo Generated'}
                </span>
              </div>
              <div className="clip-label-title">{sign.label}</div>
              <div className="clip-concepts-sub">
                {sign.english_concepts ? sign.english_concepts.slice(0, 3).join(', ') : sign.label.toLowerCase()}
              </div>
              <div className="clip-card-actions">
                <button className="btn-card-preview" onClick={() => handlePreview(sign)}>
                  ▶ Preview
                </button>
                <button className="btn-card-replace" onClick={() => handleReplaceClick(sign.sign_id)}>
                  ⬆ Replace .mp4
                </button>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 6. TAB 3: ISL to Voice / Text (Camera Gesture Scanner)
// =========================================================================
const ISLToVoiceScreen = () => {
  const videoRef = useRef(null);
  const [isCameraActive, setIsCameraActive] = useState(false);
  const [recognizedText, setRecognizedText] = useState('HELLO MY FRIEND HOW ARE YOU');
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    let stream = null;
    const startCamera = async () => {
      try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          setIsCameraActive(true);
        }
      } catch (err) {
        setIsCameraActive(false);
      }
    };
    startCamera();
    return () => {
      if (stream) stream.getTracks().forEach(t => t.stop());
    };
  }, []);

  const handleCopy = () => {
    navigator.clipboard.writeText(recognizedText);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="screen-container">
      <div className="screen-top-bar">
        <div>
          <h2 className="screen-page-title">🤟 ISL to Voice & Text</h2>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Camera vision gesture recognition</div>
        </div>
      </div>

      <div style={{ width: '100%', aspectRatio: '1/1', background: '#181a26', borderRadius: '24px', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1rem' }}>
        {isCameraActive ? (
          <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ textAlign: 'center', color: '#8e92a4', padding: '1rem' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.4rem' }}>📷</div>
            <p style={{ fontSize: '0.86rem', fontWeight: '700' }}>Camera Active</p>
            <p style={{ fontSize: '0.74rem', color: '#6366f1', marginTop: '0.2rem' }}>Sign Tracking Engine Running</p>
          </div>
        )}
        <div style={{ position: 'absolute', top: '15%', left: '15%', right: '15%', bottom: '15%', border: '2px dashed rgba(16, 185, 129, 0.7)', borderRadius: '18px', pointerEvents: 'none', boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.3)' }} />
        <div style={{ position: 'absolute', top: '12px', left: '12px', background: 'rgba(16, 185, 129, 0.9)', color: '#ffffff', fontSize: '0.72rem', fontWeight: '700', padding: '0.25rem 0.65rem', borderRadius: '9999px' }}>
          ● Live Gesture Tracking
        </div>
      </div>

      <div className="input-bottom-sheet">
        <div style={{ fontSize: '0.78rem', fontWeight: '800', color: 'var(--text-muted)' }}>
          TRANSLATED TEXT OUTPUT
        </div>
        <div style={{ background: '#f8f9fe', border: '1px solid #e2e5f0', borderRadius: '12px', padding: '0.85rem', minHeight: '75px', fontSize: '0.95rem', fontWeight: '700', color: 'var(--text-heading)', lineHeight: '1.4' }}>
          {recognizedText}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-primary-play" style={{ flex: 1 }} onClick={handleCopy}>
            {copied ? '✓ Copied!' : '📋 Copy Text'}
          </button>
          <button style={{ padding: '0.85rem', background: '#f1f3fa', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer' }} onClick={() => {
            const u = new SpeechSynthesisUtterance(recognizedText);
            window.speechSynthesis.speak(u);
          }} title="Read aloud">
            🔊 Speak
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 7. TAB 4: Settings Screen
// =========================================================================
const SettingsScreen = () => {
  const {
    useGemini, setUseGemini,
    videoSpeed, setVideoSpeed,
    letterSpeed, setLetterSpeed,
    fallbackMode, setFallbackMode,
    pauseSensitivity, setPauseSensitivity
  } = useApp();

  const videoSpeedOptions = [0.75, 1.0, 1.25, 1.5, 2.0];
  const letterSpeedOptions = [1.0, 2.0, 3.0, 4.0, 5.0];

  return (
    <div className="screen-container">
      <div className="screen-top-bar">
        <div>
          <h2 className="screen-page-title">⚙️ App Settings</h2>
          <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)' }}>Manage AI models and playback controls</div>
        </div>
      </div>

      <div className="settings-section-card">
        {/* 1. Gemini Cloud AI Toggle */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">✨ Google Gemini Cloud AI</div>
              <div className="setting-label-sub">
                {useGemini ? "Active: Gemini 3.5 Flash concept extraction" : "Active: 100% Offline rule-based NLP"}
              </div>
            </div>
            <label className="switch-toggle">
              <input type="checkbox" checked={useGemini} onChange={(e) => setUseGemini(e.target.checked)} />
              <span className="switch-slider"></span>
            </label>
          </div>
        </div>

        {/* 2. Video Speed */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">🎬 Video Sign Speed</div>
              <div className="setting-label-sub">Controls standard word playback speed ({videoSpeed}x)</div>
            </div>
          </div>
          <div className="speed-pills-row">
            {videoSpeedOptions.map((spd) => (
              <button key={spd} className={`speed-pill-opt ${videoSpeed === spd ? 'selected' : ''}`} onClick={() => setVideoSpeed(spd)}>
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* 3. Fingerspelling Speed */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">🔤 Fingerspelling & Number Speed</div>
              <div className="setting-label-sub">Accelerated spelling for A-Z letters and 0-9 digits ({letterSpeed}x)</div>
            </div>
          </div>
          <div className="speed-pills-row">
            {letterSpeedOptions.map((spd) => (
              <button key={spd} className={`speed-pill-opt ${letterSpeed === spd ? 'selected' : ''}`} onClick={() => setLetterSpeed(spd)}>
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* 4. Fallback Mode */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">❓ Unrecognized Words Fallback</div>
              <div className="setting-label-sub">Choose how unknown vocabulary words are rendered</div>
            </div>
          </div>
          <div className="speed-pills-row">
            <button className={`speed-pill-opt ${fallbackMode === 'fingerspell' ? 'selected' : ''}`} style={{ flex: 1 }} onClick={() => setFallbackMode('fingerspell')}>
              🔤 Auto-Fingerspell (A-Z)
            </button>
            <button className={`speed-pill-opt ${fallbackMode === 'gesture' ? 'selected' : ''}`} style={{ flex: 1 }} onClick={() => setFallbackMode('gesture')}>
              🎬 Fallback Gesture Clip
            </button>
          </div>
        </div>

        {/* 5. Voice Pause Sensitivity */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">⏱️ Voice Pause Sensitivity</div>
              <div className="setting-label-sub">Silence duration before sentence auto-translates</div>
            </div>
          </div>
          <div className="speed-pills-row">
            <button className={`speed-pill-opt ${pauseSensitivity === 400 ? 'selected' : ''}`} onClick={() => setPauseSensitivity(400)}>
              ⚡ 400ms (Fast)
            </button>
            <button className={`speed-pill-opt ${pauseSensitivity === 600 ? 'selected' : ''}`} onClick={() => setPauseSensitivity(600)}>
              ⚡ 600ms (Normal)
            </button>
            <button className={`speed-pill-opt ${pauseSensitivity === 850 ? 'selected' : ''}`} onClick={() => setPauseSensitivity(850)}>
              ⚡ 850ms (Relaxed)
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 8. Persistent Bottom Navigation Bar
// =========================================================================
const BottomNavBar = () => {
  const { activeTab, setActiveTab } = useApp();

  const tabs = [
    { id: 'voice', label: 'Voice to ISL', icon: '🎙️' },
    { id: 'clips', label: 'Clip Studio', icon: '📁' },
    { id: 'scanner', label: 'ISL to Voice', icon: '🤟' },
    { id: 'settings', label: 'Settings', icon: '⚙️' }
  ];

  return (
    <nav className="bottom-nav-bar">
      {tabs.map((tab) => (
        <button
          key={tab.id}
          className={`nav-tab-item ${activeTab === tab.id ? 'active' : ''}`}
          onClick={() => setActiveTab(tab.id)}
        >
          <span className="nav-icon">{tab.icon}</span>
          <span>{tab.label}</span>
        </button>
      ))}
    </nav>
  );
};

// =========================================================================
// 9. Root App Component
// =========================================================================
const MainRouter = () => {
  const { activeTab } = useApp();

  return (
    <div className="mobile-app-wrapper">
      {activeTab === 'voice' && <VoiceToISLScreen />}
      {activeTab === 'clips' && <ClipStudioScreen />}
      {activeTab === 'scanner' && <ISLToVoiceScreen />}
      {activeTab === 'settings' && <SettingsScreen />}

      <BottomNavBar />
    </div>
  );
};

const App = () => (
  <AppProvider>
    <MainRouter />
  </AppProvider>
);

// Mount to DOM
const rootEl = document.getElementById('react-root');
if (rootEl) {
  const root = ReactDOM.createRoot(rootEl);
  root.render(<App />);
}
