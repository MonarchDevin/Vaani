const { useState, useEffect, useRef, useContext, createContext } = React;

// =========================================================================
// 1. VAANI Global State Management (AppContext)
// =========================================================================
const AppContext = createContext();

const AppProvider = ({ children }) => {
  // Navigation: 'home' | 'voice' | 'clips' | 'scanner' | 'settings'
  const [activeTab, setActiveTab] = useState('home');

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
// 2. SVG Icons Component Suite (Matching Reference Design)
// =========================================================================
const DoubleHandLogo = ({ size = 44 }) => (
  <svg width={size} height={size} viewBox="0 0 54 48" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Left Hand - Darker Purple */}
    <g transform="translate(2, 4)">
      <path d="M12 12C12 9.79 13.79 8 16 8C18.21 8 20 9.79 20 12V22H12V12Z" fill="#5E48E8" />
      <path d="M20 10C20 7.79 21.79 6 24 6C26.21 6 28 7.79 28 10V22H20V10Z" fill="#5E48E8" />
      <path d="M28 13C28 11.07 29.57 9.5 31.5 9.5C33.43 9.5 35 11.07 35 13V24C35 30.63 29.63 36 23 36H19C13.48 36 9 31.52 9 26V23C9 21.34 10.34 20 12 20C13.66 20 15 21.34 15 23V26H17V16C17 14.34 18.34 13 20 13V10Z" fill="#5E48E8" />
    </g>
    {/* Right Hand - Lighter Lavender Accent */}
    <g transform="translate(18, 10)">
      <path d="M10 10C10 8.34 11.34 7 13 7C14.66 7 16 8.34 16 10V18H10V10Z" fill="#9D8FFA" />
      <path d="M16 8C16 6.34 17.34 5 19 5C20.66 5 22 6.34 22 8V18H16V8Z" fill="#9D8FFA" />
      <path d="M22 11C22 9.5 23.3 8.3 24.8 8.3C26.3 8.3 27.5 9.5 27.5 11V20C27.5 25.5 23 30 17.5 30H14.5C10 30 6.5 26.5 6.5 22V19.5C6.5 18.1 7.6 17 9 17C10.4 17 11.5 18.1 11.5 19.5V22H13V14C13 12.6 14.1 11.5 15.5 11.5V8Z" fill="#9D8FFA" />
    </g>
  </svg>
);

const GearIcon = ({ size = 22 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3"></circle>
    <path d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 0 1 0 2.83 2 2 0 0 1-2.83 0l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 0 1-2 2 2 2 0 0 1-2-2v-.09A1.65 1.65 0 0 0 9 19.4a1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 0 1-2.83 0 2 2 0 0 1 0-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 0 1-2-2 2 2 0 0 1 2-2h.09A1.65 1.65 0 0 0 4.6 9a1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 0 1 0-2.83 2 2 0 0 1 2.83 0l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 0 1 2-2 2 2 0 0 1 2 2v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 0 1 2.83 0 2 2 0 0 1 0 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 0 1 2 2 2 2 0 0 1-2 2h-.09a1.65 1.65 0 0 0-1.51 1z"></path>
  </svg>
);

const TextToSignBadgeIcon = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Speech Bubble Base */}
    <rect x="2" y="3" width="18" height="20" rx="4" fill="#5E48E8" fillOpacity="0.15" />
    <path d="M6 8H16M11 8V18" stroke="#5E48E8" strokeWidth="2.5" strokeLinecap="round" />
    {/* Hand Icon */}
    <path d="M19 14C19 12.34 20.34 11 22 11C23.66 11 25 12.34 25 14V21C25 24.31 22.31 27 19 27H18C15.79 27 14 25.21 14 23V21" stroke="#5E48E8" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M25 16C25 14.9 25.9 14 27 14C28.1 14 29 14.9 29 16V23" stroke="#7C6BF0" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const SignToTextBadgeIcon = ({ size = 32 }) => (
  <svg width={size} height={size} viewBox="0 0 36 36" fill="none" xmlns="http://www.w3.org/2000/svg">
    {/* Targeting Brackets */}
    <path d="M4 11V6C4 4.9 4.9 4 6 4H11" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M25 4H30C31.1 4 32 4.9 32 6V11" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M4 25V30C4 31.1 4.9 32 6 32H11" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
    <path d="M25 32H30C31.1 32 32 31.1 32 30V25" stroke="#10B981" strokeWidth="2.5" strokeLinecap="round" />
    {/* Hand & T */}
    <path d="M12 13V23M16 13V23M9 16H19" stroke="#059669" strokeWidth="2" strokeLinecap="round" />
    <path d="M22 17H28M25 17V25" stroke="#10B981" strokeWidth="2" strokeLinecap="round" />
  </svg>
);

const ArrowRightIcon = ({ size = 20 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round">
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

const FullscreenIcon = ({ size = 16 }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
    <path d="M8 3H5a2 2 0 0 0-2 2v3m18 0V5a2 2 0 0 0-2-2h-3m0 18h3a2 2 0 0 0 2-2v-3M3 16v3a2 2 0 0 0 2 2h3"></path>
  </svg>
);

// =========================================================================
// 3. HOME SCREEN (Matching Exact Reference Screenshot)
// =========================================================================
const HomeScreen = () => {
  const { setActiveTab } = useApp();

  return (
    <div className="screen-container">
      {/* Top Header */}
      <header className="app-top-header">
        <div className="brand-group">
          <div className="brand-icon-wrapper">
            <DoubleHandLogo size={46} />
          </div>
          <div>
            <h1 className="brand-title">Sign Language<br />Translator</h1>
          </div>
        </div>

        <button 
          className="icon-btn-ghost" 
          onClick={() => setActiveTab('settings')}
          title="Settings & Speed Controls"
          aria-label="Settings"
        >
          <GearIcon size={22} />
        </button>
      </header>

      {/* Centered Heading */}
      <h2 className="section-subtitle">Choose an Option</h2>

      {/* 2 Option Cards */}
      <div className="option-cards-container">
        {/* Card 1: Text / Voice To Sign Language */}
        <div 
          className="option-card card-lavender"
          onClick={() => setActiveTab('voice')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <TextToSignBadgeIcon size={34} />
          </div>
          <div className="card-content">
            <h3 className="card-title-text">Text To Sign Language</h3>
            <p className="card-desc-text">Type a sentence and see it in sign language</p>
          </div>
          <div className="card-arrow">
            <ArrowRightIcon size={20} />
          </div>
        </div>

        {/* Card 2: Sign Language To Text */}
        <div 
          className="option-card card-mint"
          onClick={() => setActiveTab('scanner')}
          role="button"
          tabIndex={0}
        >
          <div className="card-icon-badge">
            <SignToTextBadgeIcon size={34} />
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

// =========================================================================
// 4. Canvas 60fps Video Player Viewport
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
// 5. TAB 1: Voice / Text to ISL Translation Studio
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
    setActiveTab,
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
      {/* Top Header with Back Button */}
      <div className="screen-top-bar">
        <div className="left-group">
          <button className="icon-btn-ghost" onClick={() => setActiveTab('home')} title="Back to Home">
            <BackArrowIcon size={20} />
          </button>
          <div>
            <h2 className="screen-page-title">Text To Sign Language</h2>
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
          <span>{showTextInput ? '🎤 Switch to Voice Mic' : '⌨️ Type Sentence'}</span>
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
            {liveInterimText ? `"${liveInterimText}..."` : transcript ? `"${transcript}"` : 'Spoken words or typed sentence will appear here...'}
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
// 6. TAB 2: Clip Studio (Browse & Replace 335 Sign Clips)
// =========================================================================
const ClipStudioScreen = () => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCat, setSelectedCat] = useState('all');
  const [uploadTargetSignId, setUploadTargetSignId] = useState(null);
  const uploadFileInputRef = useRef(null);

  const { allSigns, loadLexicon, setSequence, setCurrentIndex, setIsPlaying, setActiveTab } = useApp();

  const ACTION_SIGNS = new Set(["SIT", "STAND", "RUN", "WALK", "PLAY", "COOK", "CLEAN", "DRIVE", "TALK", "LOOK", "EAT", "DRINK", "SLEEP", "WAKE", "WORK", "STUDY", "READ", "WRITE", "HELP", "GIVE", "TAKE", "MAKE", "DO", "BUY", "PAY", "SEND", "LEARN", "TEACH", "WATCH", "LISTEN", "ARREST", "BUILD", "CHANGE", "COMMUNICATE", "COMPARE", "DECIDE", "DEPOSIT", "DISCUSS", "EXPLAIN", "IDENTIFY", "IMPROVE", "INTRODUCE", "KEEP", "REGISTER", "SHOW", "SMILE"]);
  const EMOTION_SIGNS = new Set(["HAPPY", "SAD", "ANGRY", "AFRAID", "EXCITED", "BORED", "PAIN", "HUNGRY", "THIRSTY", "TIRED", "SICK", "LOVE", "VERY", "SMILE", "SORRY"]);
  const PLACE_SIGNS = new Set(["HOME", "HOUSE", "OFFICE", "HOSPITAL", "SCHOOL", "COLLEGE", "SHOP", "MARKET", "BANK", "AIRPORT", "STATION", "HOTEL", "RESTAURANT", "POLICE_STATION", "BATHROOM", "ROOM", "ROAD", "BUS", "TRAIN", "CAR", "CITY", "PLACE", "INDIA"]);

  const categories = [
    { id: 'all', label: `All Signs (${allSigns.length || 335})` },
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
        <div className="left-group">
          <button className="icon-btn-ghost" onClick={() => setActiveTab('home')} title="Back to Home">
            <BackArrowIcon size={20} />
          </button>
          <div>
            <h2 className="screen-page-title">📁 Clip Studio</h2>
          </div>
        </div>
      </div>

      <div className="clip-studio-container">
        {/* Search & Category Filter */}
        <div className="search-filter-box">
          <input
            type="text"
            className="search-input-field"
            placeholder="Search 335 signs or concepts..."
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
// 7. TAB 3: ISL to Voice / Text (Live MediaPipe & WebSocket DTW Recognition)
// =========================================================================
const ISLToVoiceScreen = () => {
  const { setActiveTab } = useApp();
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const wsRef = useRef(null);
  const cameraRef = useRef(null);

  const [isCameraActive, setIsCameraActive] = useState(false);
  const [liveStatus, setLiveStatus] = useState('Standby');
  const [liveConfidence, setLiveConfidence] = useState(0);
  const [liveSignName, setLiveSignName] = useState('');
  const [sentenceTokens, setSentenceTokens] = useState([]);
  const [spokenSentence, setSpokenSentence] = useState('Position hands to begin signing...');
  const [selectedVoice, setSelectedVoice] = useState('en-IN-NeerjaNeural');
  const [fps, setFps] = useState(0);
  const [energy, setEnergy] = useState(0);
  const [copied, setCopied] = useState(false);
  const [isPlayingAudio, setIsPlayingAudio] = useState(false);

  // Hand skeleton pairs
  const HAND_CONNECTIONS = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20], [0, 17]
  ];

  const POSE_CONNECTIONS = [
    [11, 12], [11, 13], [13, 15], [12, 14], [14, 16]
  ];

  // Draw glowing skeleton overlay
  const drawLandmarks = (ctx, width, height, hands, pose) => {
    ctx.clearRect(0, 0, width, height);

    // 1. Draw Upper Body Pose (Cyan glow)
    if (pose && pose.length > 0) {
      ctx.lineWidth = 3;
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.85)';
      for (const [i, j] of POSE_CONNECTIONS) {
        if (pose[i] && pose[j]) {
          ctx.beginPath();
          ctx.moveTo(pose[i].x * width, pose[i].y * height);
          ctx.lineTo(pose[j].x * width, pose[j].y * height);
          ctx.stroke();
        }
      }
      for (const idx of [11, 12, 13, 14, 15, 16]) {
        if (pose[idx]) {
          ctx.fillStyle = '#38bdf8';
          ctx.beginPath();
          ctx.arc(pose[idx].x * width, pose[idx].y * height, 5, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }

    // 2. Draw Hand Skeletons (Emerald Green glow)
    if (hands && hands.length > 0) {
      for (const handItem of hands) {
        const pts = handItem.landmarks || handItem;
        if (!pts || !pts.length) continue;

        ctx.lineWidth = 2.5;
        ctx.strokeStyle = 'rgba(52, 211, 153, 0.9)';
        for (const [i, j] of HAND_CONNECTIONS) {
          if (pts[i] && pts[j]) {
            ctx.beginPath();
            ctx.moveTo(pts[i].x * width, pts[i].y * height);
            ctx.lineTo(pts[j].x * width, pts[j].y * height);
            ctx.stroke();
          }
        }
        for (let i = 0; i < pts.length; i++) {
          const pt = pts[i];
          ctx.fillStyle = (i === 4 || i === 8 || i === 12 || i === 16 || i === 20) ? '#f59e0b' : '#10b981';
          ctx.beginPath();
          ctx.arc(pt.x * width, pt.y * height, (i === 4 || i === 8 || i === 12 || i === 16 || i === 20) ? 4.5 : 3.5, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
  };

  // Initialize WebSocket, Camera, and MediaPipe
  useEffect(() => {
    let ws = null;
    let handsDetector = null;
    let poseDetector = null;
    let cameraInstance = null;
    let isSubscribed = true;

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/recognize`;

    try {
      ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        setLiveStatus('Tracking Active');
      };

      ws.onmessage = (event) => {
        if (!isSubscribed) return;
        try {
          const msg = JSON.parse(event.data);

          if (msg.type === 'telemetry') {
            setFps(msg.fps || 0);
            setEnergy(msg.motion_energy || 0);
            if (msg.status) setLiveStatus(msg.status);

            if (msg.accepted_sign) {
              setLiveSignName(msg.spoken_phrase || msg.accepted_sign);
              const rawConf = msg.confidence_score !== undefined ? msg.confidence_score : 0.95;
              const confPct = Math.round(rawConf <= 1.0 ? rawConf * 100 : rawConf);
              setLiveConfidence(confPct);

              if (msg.new_token_added) {
                playNeuralTTS(msg.spoken_phrase || msg.accepted_sign);
              }
            } else if (msg.top_candidates && msg.top_candidates.length > 0) {
              const top = msg.top_candidates[0];
              if (top.status !== 'UNKNOWN') {
                setLiveSignName(top.spoken_phrase || top.display_name || top.sign_id);
                const rawC = top.similarity !== undefined ? top.similarity : (top.confidence !== undefined ? top.confidence : 0.5);
                const confPct = Math.round(rawC <= 1.0 ? rawC * 100 : rawC);
                setLiveConfidence(confPct);
              }
            }

            if (msg.tokens) setSentenceTokens(msg.tokens);
            if (msg.spoken_sentence) setSpokenSentence(msg.spoken_sentence);
          }

          if (msg.type === 'reset_ack') {
            setSentenceTokens([]);
            setSpokenSentence('');
            setLiveSignName('');
            setLiveConfidence(0);
          }
        } catch (err) {
          console.warn('WS Message Error:', err);
        }
      };

      ws.onerror = (e) => {
        console.warn('WS error:', e);
        setLiveStatus('WS Offline');
      };
    } catch (err) {
      console.warn('WS Init Error:', err);
    }

    // Start Camera & MediaPipe
    const initCameraAndTracking = async () => {
      // Wait for MediaPipe globals
      let attempts = 0;
      while ((typeof window.Hands === 'undefined' || typeof window.Pose === 'undefined') && attempts < 25) {
        await new Promise(r => setTimeout(r, 100));
        attempts++;
      }

      if (typeof window.Hands !== 'undefined') {
        handsDetector = new window.Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });
        handsDetector.setOptions({
          maxNumHands: 2,
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
      }

      if (typeof window.Pose !== 'undefined') {
        poseDetector = new window.Pose({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });
        poseDetector.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
      }

      let lastHands = [];
      let lastPose = [];

      if (handsDetector) {
        handsDetector.onResults((results) => {
          lastHands = [];
          if (results.multiHandLandmarks) {
            const landmarksList = results.multiHandLandmarks;
            const handednessList = results.multiHandedness || [];
            for (let i = 0; i < landmarksList.length; i++) {
              const lms = landmarksList[i];
              const label = (handednessList[i] && handednessList[i].label) ? handednessList[i].label : (i === 0 ? 'Right' : 'Left');
              lastHands.push({
                label: label,
                landmarks: lms.map(p => ({ x: p.x, y: p.y, z: p.z || 0.0 }))
              });
            }
          }
        });
      }

      if (poseDetector) {
        poseDetector.onResults((results) => {
          lastPose = [];
          if (results.poseLandmarks) {
            lastPose = results.poseLandmarks.map(p => ({ x: p.x, y: p.y, z: p.z || 0.0, visibility: p.visibility || 0.99 }));
          }
        });
      }

      const video = videoRef.current;
      const canvas = canvasRef.current;
      if (!video) return;

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: 'user' }
        });
        video.srcObject = stream;
        await video.play();
        setIsCameraActive(true);

        let isProcessing = false;
        let animFrameId = null;

        const processLoop = async () => {
          if (!isSubscribed) return;
          if (video && video.readyState >= 2 && !isProcessing) {
            isProcessing = true;
            try {
              if (handsDetector) await handsDetector.send({ image: video });
              if (poseDetector) await poseDetector.send({ image: video });

              // Draw on canvas overlay
              if (canvas) {
                const vw = video.videoWidth || 640;
                const vh = video.videoHeight || 480;
                if (canvas.width !== vw || canvas.height !== vh) {
                  canvas.width = vw;
                  canvas.height = vh;
                }
                const ctx = canvas.getContext('2d');
                drawLandmarks(ctx, canvas.width, canvas.height, lastHands, lastPose);
              }

              // Send over WebSocket to Python DTW Matcher
              if (ws && ws.readyState === WebSocket.OPEN && ws.bufferedAmount === 0) {
                ws.send(JSON.stringify({
                  type: 'frame',
                  data: { hands: lastHands, pose: lastPose }
                }));
              }
            } catch (err) {
              console.warn('Frame processing warning:', err);
            } finally {
              isProcessing = false;
            }
          }

          if (isSubscribed) {
            animFrameId = requestAnimationFrame(processLoop);
          }
        };

        animFrameId = requestAnimationFrame(processLoop);
      } catch (err) {
        console.warn('Camera stream notice:', err);
        setIsCameraActive(false);
      }
    };

    initCameraAndTracking();

    return () => {
      isSubscribed = false;
      if (animFrameId) cancelAnimationFrame(animFrameId);
      if (ws) ws.close();
      if (videoRef.current && videoRef.current.srcObject) {
        videoRef.current.srcObject.getTracks().forEach(t => t.stop());
      }
    };
  }, []);

  // Neural TTS speech synthesizer
  const playNeuralTTS = async (textToSpeak) => {
    const text = (textToSpeak || spokenSentence).trim();
    if (!text || text.toUpperCase() === 'UNKNOWN') return;

    setIsPlayingAudio(true);
    try {
      const res = await fetch('/api/isl-vision/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: text,
          voice: selectedVoice,
          rate: '+0%',
          pitch: '+0Hz'
        })
      });

      if (res.ok) {
        const blob = await res.blob();
        const audioUrl = URL.createObjectURL(blob);
        const audio = new Audio(audioUrl);
        audio.onended = () => setIsPlayingAudio(false);
        audio.onerror = () => fallbackBrowserTTS(text);
        audio.play().catch(() => fallbackBrowserTTS(text));
      } else {
        fallbackBrowserTTS(text);
      }
    } catch (err) {
      fallbackBrowserTTS(text);
    }
  };

  const fallbackBrowserTTS = (text) => {
    try {
      const u = new SpeechSynthesisUtterance(text);
      u.rate = 1.0;
      u.onend = () => setIsPlayingAudio(false);
      window.speechSynthesis.speak(u);
    } catch (e) {
      setIsPlayingAudio(false);
    }
  };

  const handleAction = async (actionType) => {
    try {
      const res = await fetch('/api/isl-vision/sentence/action', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: actionType })
      });
      const data = await res.json();
      if (data.tokens) setSentenceTokens(data.tokens);
      if (data.spoken_sentence) setSpokenSentence(data.spoken_sentence);
    } catch (e) {
      if (actionType === 'clear') {
        setSentenceTokens([]);
        setSpokenSentence('');
      }
    }
  };

  const handleCopy = () => {
    navigator.clipboard.writeText(spokenSentence);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="screen-container">
      {/* Top Header */}
      <div className="screen-top-bar">
        <div className="left-group">
          <button className="icon-btn-ghost" onClick={() => setActiveTab('home')} title="Back to Home">
            <BackArrowIcon size={20} />
          </button>
          <div>
            <h2 className="screen-page-title">Sign Language To Text</h2>
          </div>
        </div>

        <div className="header-actions-group">
          <button className="header-action-btn" onClick={() => handleAction('clear')} title="Clear Sentence">
            🗑️ Clear
          </button>
        </div>
      </div>

      {/* Camera Viewport with Real-Time Glowing Skeletal Overlay */}
      <div style={{
        width: '100%',
        aspectRatio: '1/1',
        background: '#141622',
        borderRadius: '24px',
        position: 'relative',
        overflow: 'hidden',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '0.85rem',
        boxShadow: '0 10px 30px rgba(0,0,0,0.2)'
      }}>
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          style={{ width: '100%', height: '100%', objectFit: 'cover', transform: 'scaleX(-1)' }}
        />

        <canvas
          ref={canvasRef}
          style={{
            position: 'absolute',
            top: 0,
            left: 0,
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            pointerEvents: 'none',
            transform: 'scaleX(-1)'
          }}
        />

        {/* Live Diagnostics HUD Overlays */}
        <div style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          background: 'rgba(16, 185, 129, 0.9)',
          backdropFilter: 'blur(8px)',
          color: '#ffffff',
          fontSize: '0.72rem',
          fontWeight: '800',
          padding: '0.25rem 0.65rem',
          borderRadius: '9999px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '5px'
        }}>
          <span>● {liveStatus}</span>
          {fps > 0 && <span style={{ opacity: 0.8 }}>({fps} FPS)</span>}
        </div>

        {/* Live Recognized Sign Badge */}
        {liveSignName && (
          <div style={{
            position: 'absolute',
            bottom: '12px',
            left: '12px',
            right: '12px',
            background: 'rgba(15, 23, 42, 0.88)',
            backdropFilter: 'blur(12px)',
            borderRadius: '14px',
            padding: '0.5rem 0.85rem',
            border: '1px solid rgba(255, 255, 255, 0.12)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center'
          }}>
            <div>
              <div style={{ color: '#ffffff', fontSize: '0.92rem', fontWeight: '800', letterSpacing: '0.5px' }}>
                {liveSignName}
              </div>
              <div style={{ color: '#34d399', fontSize: '0.7rem', fontWeight: '700' }}>
                MATCH CONFIDENCE: {liveConfidence}%
              </div>
            </div>
            <div style={{
              width: '32px', height: '32px', borderRadius: '50%',
              background: liveConfidence >= 80 ? '#10b981' : '#f59e0b',
              color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontWeight: '800', fontSize: '0.75rem'
            }}>
              ✓
            </div>
          </div>
        )}
      </div>

      {/* Voice & Language Selector Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.65rem' }}>
        <div style={{ fontSize: '0.74rem', fontWeight: '800', color: 'var(--text-muted)' }}>
          NEURAL SPEECH VOICE
        </div>
        <select
          value={selectedVoice}
          onChange={(e) => setSelectedVoice(e.target.value)}
          style={{
            background: '#ffffff',
            border: '1.5px solid #e2e5f0',
            borderRadius: '8px',
            padding: '0.25rem 0.5rem',
            fontSize: '0.74rem',
            fontWeight: '700',
            color: 'var(--primary-purple)',
            outline: 'none',
            cursor: 'pointer'
          }}
        >
          <option value="en-IN-NeerjaNeural">🇮🇳 Indian English (Neerja)</option>
          <option value="hi-IN-SwaraNeural">🇮🇳 Hindi Voice (Swara)</option>
          <option value="en-IN-PrabhatNeural">🇮🇳 Indian Male (Prabhat)</option>
        </select>
      </div>

      {/* Output Bottom Sheet Card */}
      <div className="input-bottom-sheet">
        {/* Token Sequence Chips */}
        {sentenceTokens && sentenceTokens.length > 0 && (
          <div>
            <div style={{ fontSize: '0.7rem', fontWeight: '800', color: 'var(--text-muted)', marginBottom: '0.25rem' }}>
              RECOGNIZED SIGN TOKENS
            </div>
            <div className="sequence-chips-scroll">
              {sentenceTokens.map((t, idx) => (
                <span key={idx} className="sign-pill-chip active">
                  {t.display_name || t.sign_id}
                </span>
              ))}
            </div>
          </div>
        )}

        <div style={{
          background: '#f8f9fe',
          border: '1.5px solid #e2e5f0',
          borderRadius: '14px',
          padding: '0.85rem',
          minHeight: '75px',
          fontSize: '0.98rem',
          fontWeight: '700',
          color: 'var(--text-heading)',
          lineHeight: '1.4',
          display: 'flex',
          alignItems: 'center'
        }}>
          {spokenSentence || 'Perform sign gestures to build sentence...'}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className="btn-primary-play"
            style={{ flex: 2 }}
            onClick={() => playNeuralTTS(spokenSentence)}
            disabled={isPlayingAudio || !spokenSentence}
          >
            <span>{isPlayingAudio ? '🔊 Speaking...' : '🔊 Speak (Neural Voice)'}</span>
          </button>

          <button
            style={{
              flex: 1,
              padding: '0.85rem',
              background: '#f1f3fa',
              border: '1px solid #dcdff0',
              borderRadius: '12px',
              fontWeight: '700',
              fontSize: '0.82rem',
              color: 'var(--text-heading)',
              cursor: 'pointer'
            }}
            onClick={handleCopy}
          >
            {copied ? '✓ Copied' : '📋 Copy'}
          </button>
        </div>
      </div>
    </div>
  );
};

// =========================================================================
// 8. TAB 4: Settings Screen
// =========================================================================
const SettingsScreen = () => {
  const {
    setActiveTab,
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
        <div className="left-group">
          <button className="icon-btn-ghost" onClick={() => setActiveTab('home')} title="Back to Home">
            <BackArrowIcon size={20} />
          </button>
          <div>
            <h2 className="screen-page-title">⚙️ App Settings</h2>
          </div>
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
// 9. Persistent Bottom Navigation Bar (Home, Voice to ISL, Clip Studio, Settings)
// =========================================================================
const BottomNavBar = () => {
  const { activeTab, setActiveTab } = useApp();

  const tabs = [
    { id: 'home', label: 'Home', icon: '🏠' },
    { id: 'voice', label: 'Translate', icon: '🎙️' },
    { id: 'clips', label: 'Clips', icon: '📁' },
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
// 10. Root App Router Component
// =========================================================================
const MainRouter = () => {
  const { activeTab } = useApp();

  return (
    <div className="mobile-app-wrapper">
      {activeTab === 'home' && <HomeScreen />}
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
