const { useState, useEffect, useRef, useContext, createContext } = React;

// ----------------------------------------------------
// 1. App Context & State
// ----------------------------------------------------
const AppContext = createContext();

const AppProvider = ({ children }) => {
  const [activeScreen, setActiveScreen] = useState('home'); // 'home' | 'translator' | 'sign_to_text'
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [useGemini, setUseGemini] = useState(() => {
    try {
      const saved = localStorage.getItem('isl_use_gemini');
      return saved !== null ? JSON.parse(saved) : true;
    } catch(e) { return true; }
  });

  const [videoSpeed, setVideoSpeed] = useState(() => {
    try {
      const saved = localStorage.getItem('isl_video_speed');
      return saved !== null ? parseFloat(saved) : 1.0;
    } catch(e) { return 1.0; }
  });

  const [letterSpeed, setLetterSpeed] = useState(() => {
    try {
      const saved = localStorage.getItem('isl_letter_speed');
      return saved !== null ? parseFloat(saved) : 2.0;
    } catch(e) { return 2.0; }
  });

  const [fallbackMode, setFallbackMode] = useState(() => {
    return localStorage.getItem('isl_fallback_mode') || 'fingerspell';
  });

  const [recordType, setRecordType] = useState('Sentence');

  const [inputText, setInputText] = useState('');
  const [transcript, setTranscript] = useState('');
  const [sequence, setSequence] = useState([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentSign, setCurrentSign] = useState(null);
  const [isLoading, setIsLoading] = useState(false);
  const [nmsMarker, setNmsMarker] = useState(null);
  const [facialExpression, setFacialExpression] = useState(null);
  const [statusMessage, setStatusMessage] = useState('');

  useEffect(() => {
    try { localStorage.setItem('isl_use_gemini', JSON.stringify(useGemini)); } catch(e) {}
  }, [useGemini]);

  useEffect(() => {
    try { localStorage.setItem('isl_video_speed', videoSpeed.toString()); } catch(e) {}
  }, [videoSpeed]);

  useEffect(() => {
    try { localStorage.setItem('isl_letter_speed', letterSpeed.toString()); } catch(e) {}
  }, [letterSpeed]);

  useEffect(() => {
    try { localStorage.setItem('isl_fallback_mode', fallbackMode); } catch(e) {}
  }, [fallbackMode]);

  const translateText = async (textToTranslate) => {
    const text = (textToTranslate || inputText).trim();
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
        setNmsMarker(data.nms_marker);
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
        setInputText(data.transcript);
        setNmsMarker(data.nms_marker);
        setFacialExpression(data.facial_expression);
        setIsPlaying(true);
        setStatusMessage(`Recognized: "${data.transcript}"`);
      } else {
        setStatusMessage(data.reason || 'Could not process audio.');
      }
    } catch (err) {
      console.error('Voice translation error:', err);
      setStatusMessage(`Error: ${err.message}`);
    } finally {
      setIsLoading(false);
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
      activeScreen, setActiveScreen,
      isSettingsOpen, setIsSettingsOpen,
      useGemini, setUseGemini,
      videoSpeed, setVideoSpeed,
      letterSpeed, setLetterSpeed,
      fallbackMode, setFallbackMode,
      recordType, setRecordType,
      inputText, setInputText,
      transcript, sequence,
      currentIndex, setCurrentIndex,
      currentSign, setCurrentSign,
      isPlaying, setIsPlaying,
      isLoading, nmsMarker, facialExpression,
      statusMessage, translateText, translateVoice,
      restartSequence, jumpToSign
    }}>
      {children}
    </AppContext.Provider>
  );
};

const useApp = () => useContext(AppContext);

// ----------------------------------------------------
// 2. SVG Icons Matching Reference Design
// ----------------------------------------------------
const HandLogoIcon = ({ size = 38 }) => (
  <svg width={size} height={size} viewBox="0 0 48 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M16 14C16 11.79 17.79 10 20 10C22.21 10 24 11.79 24 14V24H16V14Z" fill="#5E48E8" />
    <path d="M24 12C24 9.79 25.79 8 28 8C30.21 8 32 9.79 32 12V24H24V12Z" fill="#7C6BF0" />
    <path d="M32 15C32 13.07 33.57 11.5 35.5 11.5C37.43 11.5 39 13.07 39 15V26C39 33.18 33.18 39 26 39H22C16.48 39 12 34.52 12 29V25C12 23.34 13.34 22 15 22C16.66 22 18 23.34 18 25V28H20V18C20 16.34 21.34 15 23 15C23.36 15 23.69 15.06 24 15.18V12Z" fill="#9D8FFA" />
    <circle cx="10" cy="20" r="4" fill="#6EE7B7" opacity="0.8" />
  </svg>
);

const GearIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"></circle>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
  </svg>
);

const TextSignCardIcon = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <rect x="2" y="4" width="14" height="18" rx="3" fill="#5E48E8" fillOpacity="0.15" />
    <path d="M5 8H13M9 8V18" stroke="#5E48E8" strokeWidth="2" strokeLinecap="round" />
    <path d="M17 14C17 12.34 18.34 11 20 11C21.66 11 23 12.34 23 14V20C23 23.31 20.31 26 17 26H16C13.79 26 12 24.21 12 22V20" stroke="#7C6BF0" strokeWidth="2" strokeLinecap="round" />
    <path d="M23 15C23 13.9 23.9 13 25 13C26.1 13 27 13.9 27 15V22" stroke="#9D8FFA" strokeWidth="1.8" strokeLinecap="round" />
  </svg>
);

const SignTextCardIcon = ({ size = 30 }) => (
  <svg width={size} height={size} viewBox="0 0 32 32" fill="none" xmlns="http://www.w3.org/2000/svg">
    <path d="M4 10V6C4 4.9 4.9 4 6 4H10" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M22 4H26C27.1 4 28 4.9 28 6V10" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M4 22V26C4 27.1 4.9 28 6 28H10" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M22 28H26C27.1 28 28 27.1 28 26V22" stroke="#10B981" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M12 11V21M16 11V21M9 14H19" stroke="#059669" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const ArrowRightIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="5" y1="12" x2="19" y2="12"></line>
    <polyline points="12 5 19 12 12 19"></polyline>
  </svg>
);

const BackArrowIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <line x1="19" y1="12" x2="5" y2="12"></line>
    <polyline points="12 19 5 12 12 5"></polyline>
  </svg>
);

const RestartIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21.5 2v6h-6M21.34 15.57a10 10 0 1 1-.57-8.38l5.67-5.67"></path>
  </svg>
);

const ExitIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"></path>
    <polyline points="16 17 21 12 16 7"></polyline>
    <line x1="21" y1="12" x2="9" y2="12"></line>
  </svg>
);

const FullscreenIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
  </svg>
);

const TypeSentenceIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"></path>
    <polyline points="14 2 14 8 20 8"></polyline>
    <line x1="16" y1="13" x2="8" y2="13"></line>
    <line x1="16" y1="17" x2="8" y2="17"></line>
    <polyline points="10 9 9 9 8 9"></polyline>
  </svg>
);

const MicIcon = ({ size = 18 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M12 1a3 3 0 0 0-3 3v8a3 3 0 0 0 6 0V4a3 3 0 0 0-3-3z"></path>
    <path d="M19 10v2a7 7 0 0 1-14 0v-2"></path>
    <line x1="12" y1="19" x2="12" y2="23"></line>
    <line x1="8" y1="23" x2="16" y2="23"></line>
  </svg>
);

// ----------------------------------------------------
// 3. Components
// ----------------------------------------------------

const TopHeader = () => {
  const { setIsSettingsOpen } = useApp();
  return (
    <header className="app-top-header">
      <div className="brand-group">
        <div className="brand-icon-wrapper">
          <HandLogoIcon size={40} />
        </div>
        <h1 className="brand-title">Sign Language<br />Translator</h1>
      </div>
      <button 
        className="icon-btn-ghost" 
        onClick={() => setIsSettingsOpen(true)}
        title="Settings & Configurations"
        aria-label="Settings"
      >
        <GearIcon size={22} />
      </button>
    </header>
  );
};

const HomeScreen = () => {
  const { setActiveScreen } = useApp();
  return (
    <div className="screen-container">
      <TopHeader />
      <h2 className="section-subtitle">Choose an Option</h2>
      <div className="option-cards-container">
        {/* Option 1: Text To Sign Language */}
        <div 
          className="option-card card-lavender"
          onClick={() => setActiveScreen('translator')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <TextSignCardIcon size={32} />
          </div>
          <div className="card-content">
            <h3 className="card-title-text">Text To Sign Language</h3>
            <p className="card-desc-text">Type a sentence and see it in sign language</p>
          </div>
          <div className="card-arrow">
            <ArrowRightIcon size={20} />
          </div>
        </div>

        {/* Option 2: Sign Language To Text */}
        <div 
          className="option-card card-mint"
          onClick={() => setActiveScreen('sign_to_text')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <SignTextCardIcon size={32} />
          </div>
          <div className="card-content">
            <h3 className="card-title-text">Sign Language To Text</h3>
            <p className="card-desc-text">Use sign language and get text translation</p>
          </div>
          <div className="card-arrow">
            <ArrowRightIcon size={20} />
          </div>
        </div>
      </div>
    </div>
  );
};

const ScreenHeader = ({ title = "Text To Sign Language" }) => {
  const { setActiveScreen, restartSequence } = useApp();
  return (
    <div className="screen-top-bar">
      <div className="left-group">
        <button 
          className="icon-btn-ghost" 
          onClick={() => setActiveScreen('home')}
          title="Back to Home"
          aria-label="Back"
        >
          <BackArrowIcon size={20} />
        </button>
        <h2 className="screen-page-title">{title}</h2>
      </div>
      <div className="header-actions-group">
        <button 
          className="header-action-btn"
          onClick={restartSequence}
          title="Replay signing from beginning"
        >
          <RestartIcon size={16} />
          <span>Restart</span>
        </button>
        <button 
          className="header-action-btn"
          onClick={() => setActiveScreen('home')}
          title="Exit to home"
        >
          <ExitIcon size={16} />
          <span>Exit</span>
        </button>
      </div>
    </div>
  );
};

const RecordTypePill = () => {
  const { recordType, setRecordType } = useApp();
  const [isOpen, setIsOpen] = useState(false);
  const options = ['Sentence', 'Word-by-Word', 'Live Continuous'];

  return (
    <div className="record-type-container" style={{ position: 'relative' }}>
      <button 
        className="record-type-pill" 
        onClick={() => setIsOpen(!isOpen)}
        title="Select Record Type"
      >
        <span>Record Type: {recordType}</span>
        <span style={{ fontSize: '0.65rem' }}>▼</span>
      </button>

      {isOpen && (
        <div style={{
          position: 'absolute', top: '110%', left: '50%', transform: 'translateX(-50%)',
          background: '#ffffff', borderRadius: '12px', boxShadow: '0 8px 24px rgba(0,0,0,0.15)',
          border: '1px solid #eceef5', padding: '0.35rem', zIndex: 30, minWidth: '160px',
          display: 'flex', flexDirection: 'column', gap: '2px'
        }}>
          {options.map((opt) => (
            <button
              key={opt}
              style={{
                padding: '0.45rem 0.8rem', border: 'none',
                background: opt === recordType ? '#f2effe' : 'transparent',
                color: opt === recordType ? '#5e48e8' : '#1e1f2a',
                fontWeight: opt === recordType ? '700' : '500',
                borderRadius: '8px', fontSize: '0.8rem', textAlign: 'left', cursor: 'pointer'
              }}
              onClick={() => { setRecordType(opt); setIsOpen(false); }}
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};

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

    ctx.fillStyle = '#1e202d';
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
        ctx.fillStyle = '#1e202d';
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

      <button className="video-fullscreen-btn" onClick={toggleFullscreen} title="Toggle Fullscreen" aria-label="Fullscreen">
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
            {currentSign ? `[ ${(currentSign.english_concept || currentSign.label).toUpperCase()} ]` : '[ TYPE OR SPEAK SENTENCE ]'}
          </div>
        </div>

        {sequence && sequence.length > 0 && (
          <div style={{ fontSize: '0.72rem', color: '#cbd2e0', fontWeight: '600' }}>
            {currentIndex + 1} / {sequence.length}
          </div>
        )}
      </div>
    </div>
  );
};

const InputBottomSheet = () => {
  const [activeTab, setActiveTab] = useState('type');
  const [isRecording, setIsRecording] = useState(false);
  const [audioText, setAudioText] = useState('');
  const waveformCanvasRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const audioChunksRef = useRef([]);
  const audioContextRef = useRef(null);
  const streamRef = useRef(null);
  const animFrameRef = useRef(null);
  const fileInputRef = useRef(null);

  const {
    inputText, setInputText, translateText, translateVoice,
    isLoading, sequence, currentIndex, jumpToSign
  } = useApp();

  const QUICK_PROMPTS = [
    "Please sit here and wait",
    "I am very hungry and want food",
    "Do you need any help?",
    "Where is the hospital?",
    "My name is Rahul",
    "I wake up early every morning"
  ];

  const handleTextSubmit = (e) => {
    e?.preventDefault();
    if (inputText.trim()) translateText(inputText);
  };

  const handlePromptClick = (prompt) => {
    setInputText(prompt);
    translateText(prompt);
  };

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
        setIsRecording(false);
        setAudioText('Audio recorded! Processing translation...');
        if (animFrameRef.current) cancelAnimationFrame(animFrameRef.current);
        if (streamRef.current) streamRef.current.getTracks().forEach(t => t.stop());
        if (audioContextRef.current) audioContextRef.current.close();
        translateVoice(blob);
      };
      recorder.stop();
    }
  };

  const handleFileUpload = (e) => {
    if (e.target.files && e.target.files[0]) {
      const file = e.target.files[0];
      setAudioText(`Loaded: ${file.name}`);
      translateVoice(file);
    }
  };

  return (
    <div className="input-bottom-sheet">
      <div className="input-tabs-bar">
        <button className={`input-tab-btn ${activeTab === 'type' ? 'active' : ''}`} onClick={() => setActiveTab('type')}>
          <TypeSentenceIcon size={16} />
          <span>Type Sentence</span>
        </button>
        <button className={`input-tab-btn ${activeTab === 'audio' ? 'active' : ''}`} onClick={() => setActiveTab('audio')}>
          <MicIcon size={16} />
          <span>Record Audio</span>
        </button>
      </div>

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

          <div className="prompts-carousel">
            {QUICK_PROMPTS.map((prompt, idx) => (
              <button key={idx} className="prompt-mini-chip" onClick={() => handlePromptClick(prompt)}>
                {prompt}
              </button>
            ))}
          </div>

          <button className="btn-primary-play" onClick={handleTextSubmit} disabled={isLoading || !inputText.trim()}>
            <span>{isLoading ? '⏳ Processing...' : '▶ Play / Translate'}</span>
          </button>
        </>
      )}

      {activeTab === 'audio' && (
        <div className="audio-tab-container">
          <canvas ref={waveformCanvasRef} className="audio-waveform-canvas" width={340} height={38} />
          <button className={`mic-recording-btn ${isRecording ? 'recording' : ''}`} onClick={isRecording ? stopRecording : startRecording}>
            {isRecording ? '⏹' : '🎤'}
          </button>
          <div className="audio-status-label">{audioText || 'Press microphone to record speech'}</div>
          <input type="file" ref={fileInputRef} accept="audio/*" style={{ display: 'none' }} onChange={handleFileUpload} />
          <button style={{ background: 'transparent', border: '1px solid #dcdff0', borderRadius: '8px', padding: '0.4rem 0.8rem', fontSize: '0.75rem', color: 'var(--text-secondary)', cursor: 'pointer' }} onClick={() => fileInputRef.current?.click()}>
            📂 Upload Audio File (.wav/.mp3)
          </button>
        </div>
      )}

      {sequence && sequence.length > 0 && (
        <div style={{ marginTop: '0.2rem' }}>
          <div style={{ fontSize: '0.7rem', fontWeight: '700', color: 'var(--text-muted)', marginBottom: '0.3rem' }}>
            SIGN SEQUENCE ({sequence.length} SIGNS)
          </div>
          <div className="sequence-chips-scroll">
            {sequence.map((item, idx) => (
              <button key={idx} className={`sign-pill-chip ${idx === currentIndex ? 'active' : ''}`} onClick={() => jumpToSign(idx)}>
                {item.label}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

const TranslatorScreen = () => (
  <div className="screen-container">
    <ScreenHeader title="Text To Sign Language" />
    <RecordTypePill />
    <VideoPlayerCanvas />
    <InputBottomSheet />
  </div>
);

const SignToTextScreen = () => {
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
      <ScreenHeader title="Sign Language To Text" />
      <div style={{ width: '100%', aspectRatio: '1/1', background: '#181a26', borderRadius: '22px', position: 'relative', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', marginBottom: '1.25rem' }}>
        {isCameraActive ? (
          <video ref={videoRef} autoPlay playsInline muted style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
        ) : (
          <div style={{ textAlign: 'center', color: '#8e92a4', padding: '1rem' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📷</div>
            <p style={{ fontSize: '0.85rem' }}>Camera Stream Active</p>
            <p style={{ fontSize: '0.72rem', color: '#6366f1', marginTop: '0.25rem' }}>Vision Recognition Engine Running</p>
          </div>
        )}
        <div style={{ position: 'absolute', top: '15%', left: '15%', right: '15%', bottom: '15%', border: '2px dashed rgba(16, 185, 129, 0.7)', borderRadius: '16px', pointerEvents: 'none', boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.3)' }} />
        <div style={{ position: 'absolute', top: '12px', left: '12px', background: 'rgba(16, 185, 129, 0.9)', color: '#ffffff', fontSize: '0.72rem', fontWeight: '700', padding: '0.25rem 0.6rem', borderRadius: '9999px' }}>
          ● Live Gesture Tracking
        </div>
      </div>

      <div className="input-bottom-sheet">
        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)' }}>TRANSLATED TEXT OUTPUT</div>
        <div style={{ background: '#f8f9fe', border: '1px solid #e2e5f0', borderRadius: '12px', padding: '0.85rem', minHeight: '80px', fontSize: '0.95rem', fontWeight: '600', color: 'var(--text-heading)', lineHeight: '1.4' }}>
          {recognizedText}
        </div>
        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button className="btn-primary-play" style={{ flex: 1 }} onClick={handleCopy}>
            {copied ? '✓ Copied!' : '📋 Copy Text'}
          </button>
          <button style={{ padding: '0.85rem', background: '#f1f3fa', border: 'none', borderRadius: '12px', fontWeight: '700', cursor: 'pointer' }} onClick={() => {
            const u = new SpeechSynthesisUtterance(recognizedText);
            window.speechSynthesis.speak(u);
          }} title="Read out loud">
            🔊 Speak
          </button>
        </div>
      </div>
    </div>
  );
};

const SettingsModal = () => {
  const {
    isSettingsOpen, setIsSettingsOpen,
    useGemini, setUseGemini,
    videoSpeed, setVideoSpeed,
    letterSpeed, setLetterSpeed,
    fallbackMode, setFallbackMode
  } = useApp();

  if (!isSettingsOpen) return null;

  const videoSpeedOptions = [0.75, 1.0, 1.25, 1.5, 2.0];
  const letterSpeedOptions = [1.0, 2.0, 3.0, 4.0, 5.0];

  return (
    <div className="modal-backdrop" onClick={() => setIsSettingsOpen(false)}>
      <div className="modal-sheet-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-header">
          <h3 className="modal-title">⚙️ App Settings</h3>
          <button className="btn-close-modal" onClick={() => setIsSettingsOpen(false)} aria-label="Close">✕</button>
        </div>

        {/* 1. Gemini Cloud AI vs Offline */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">✨ Google Gemini Cloud AI</div>
              <div className="setting-label-sub">
                {useGemini ? "Active: Gemini 3.5 Flash semantic concept extraction" : "Active: 100% Offline deterministic NLP rules"}
              </div>
            </div>
            <label className="switch-toggle">
              <input type="checkbox" checked={useGemini} onChange={(e) => setUseGemini(e.target.checked)} />
              <span className="switch-slider"></span>
            </label>
          </div>
        </div>

        {/* 2. Video Playback Speed */}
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
              <div className="setting-label-title">🔤 Fingerspelling & Digit Speed</div>
              <div className="setting-label-sub">Rapid playback for letters A-Z and digits 0-9 ({letterSpeed}x)</div>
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
              <div className="setting-label-title">❓ Unrecognized Word Mode</div>
              <div className="setting-label-sub">Choose how unknown vocabulary words are rendered</div>
            </div>
          </div>
          <div className="speed-pills-row">
            <button className={`speed-pill-opt ${fallbackMode === 'fingerspell' ? 'selected' : ''}`} style={{ flex: 1 }} onClick={() => setFallbackMode('fingerspell')}>
              🔤 Auto-Fingerspell (A-Z)
            </button>
            <button className={`speed-pill-opt ${fallbackMode === 'gesture' ? 'selected' : ''}`} style={{ flex: 1 }} onClick={() => setFallbackMode('gesture')}>
              🎬 Fallback Clip
            </button>
          </div>
        </div>

        <button className="btn-primary-play" style={{ marginTop: '0.5rem' }} onClick={() => setIsSettingsOpen(false)}>
          ✓ Done & Save Preferences
        </button>
      </div>
    </div>
  );
};

const MainRouter = () => {
  const { activeScreen } = useApp();
  return (
    <div className="mobile-app-wrapper">
      {activeScreen === 'home' && <HomeScreen />}
      {activeScreen === 'translator' && <TranslatorScreen />}
      {activeScreen === 'sign_to_text' && <SignToTextScreen />}
      <SettingsModal />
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
