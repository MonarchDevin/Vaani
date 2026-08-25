import React, { createContext, useContext, useState, useEffect } from 'https://esm.sh/react@18';

const AppContext = createContext();

export const AppProvider = ({ children }) => {
  // Navigation State
  const [activeScreen, setActiveScreen] = useState('home'); // 'home' | 'translator' | 'sign_to_text'
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  // Settings State with LocalStorage Persistence
  const [useGemini, setUseGemini] = useState(() => {
    const saved = localStorage.getItem('isl_use_gemini');
    return saved !== null ? JSON.parse(saved) : true;
  });

  const [videoSpeed, setVideoSpeed] = useState(() => {
    const saved = localStorage.getItem('isl_video_speed');
    return saved !== null ? parseFloat(saved) : 1.0;
  });

  const [letterSpeed, setLetterSpeed] = useState(() => {
    const saved = localStorage.getItem('isl_letter_speed');
    return saved !== null ? parseFloat(saved) : 2.0;
  });

  const [fallbackMode, setFallbackMode] = useState(() => {
    return localStorage.getItem('isl_fallback_mode') || 'fingerspell';
  });

  const [recordType, setRecordType] = useState('Sentence'); // 'Sentence' | 'Word-by-Word' | 'Live'

  // Translation & Playback State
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

  // Persist settings
  useEffect(() => {
    localStorage.setItem('isl_use_gemini', JSON.stringify(useGemini));
  }, [useGemini]);

  useEffect(() => {
    localStorage.setItem('isl_video_speed', videoSpeed.toString());
  }, [videoSpeed]);

  useEffect(() => {
    localStorage.setItem('isl_letter_speed', letterSpeed.toString());
  }, [letterSpeed]);

  useEffect(() => {
    localStorage.setItem('isl_fallback_mode', fallbackMode);
  }, [fallbackMode]);

  // Translate sentence API call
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

  // Translate audio file or blob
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
      activeScreen,
      setActiveScreen,
      isSettingsOpen,
      setIsSettingsOpen,
      useGemini,
      setUseGemini,
      videoSpeed,
      setVideoSpeed,
      letterSpeed,
      setLetterSpeed,
      fallbackMode,
      setFallbackMode,
      recordType,
      setRecordType,
      inputText,
      setInputText,
      transcript,
      sequence,
      currentIndex,
      setCurrentIndex,
      currentSign,
      setCurrentSign,
      isPlaying,
      setIsPlaying,
      isLoading,
      nmsMarker,
      facialExpression,
      statusMessage,
      translateText,
      translateVoice,
      restartSequence,
      jumpToSign
    }}>
      {children}
    </AppContext.Provider>
  );
};

export const useApp = () => useContext(AppContext);
