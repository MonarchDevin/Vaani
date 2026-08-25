import React from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';

export const SettingsModal = () => {
  const {
    isSettingsOpen,
    setIsSettingsOpen,
    useGemini,
    setUseGemini,
    videoSpeed,
    setVideoSpeed,
    letterSpeed,
    setLetterSpeed,
    fallbackMode,
    setFallbackMode
  } = useApp();

  if (!isSettingsOpen) return null;

  const videoSpeedOptions = [0.75, 1.0, 1.25, 1.5, 2.0];
  const letterSpeedOptions = [1.0, 2.0, 3.0, 4.0, 5.0];

  return (
    <div className="modal-backdrop" onClick={() => setIsSettingsOpen(false)}>
      <div className="modal-sheet-card" onClick={(e) => e.stopPropagation()}>
        {/* Modal Header */}
        <div className="modal-header">
          <h3 className="modal-title">⚙️ App Settings</h3>
          <button 
            className="btn-close-modal" 
            onClick={() => setIsSettingsOpen(false)}
            aria-label="Close"
          >
            ✕
          </button>
        </div>

        {/* 1. AI Engine Mode Setting */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">✨ Google Gemini Cloud AI</div>
              <div className="setting-label-sub">
                {useGemini ? "Active: Gemini 3.5 Flash semantic concept extraction" : "Active: 100% Offline deterministic NLP rules"}
              </div>
            </div>
            <label className="switch-toggle">
              <input
                type="checkbox"
                checked={useGemini}
                onChange={(e) => setUseGemini(e.target.checked)}
              />
              <span className="switch-slider"></span>
            </label>
          </div>
        </div>

        {/* 2. Video Playback Speed Setting */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">🎬 Video Sign Speed</div>
              <div className="setting-label-sub">Controls standard word playback speed ({videoSpeed}x)</div>
            </div>
          </div>
          <div className="speed-pills-row">
            {videoSpeedOptions.map((spd) => (
              <button
                key={spd}
                className={`speed-pill-opt ${videoSpeed === spd ? 'selected' : ''}`}
                onClick={() => setVideoSpeed(spd)}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* 3. Fingerspelling & Number Speed Setting */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">🔤 Fingerspelling & Digit Speed</div>
              <div className="setting-label-sub">Rapid playback for letters A-Z and digits 0-9 ({letterSpeed}x)</div>
            </div>
          </div>
          <div className="speed-pills-row">
            {letterSpeedOptions.map((spd) => (
              <button
                key={spd}
                className={`speed-pill-opt ${letterSpeed === spd ? 'selected' : ''}`}
                onClick={() => setLetterSpeed(spd)}
              >
                {spd}x
              </button>
            ))}
          </div>
        </div>

        {/* 4. Unrecognized Words Fallback Mode */}
        <div className="setting-group-box">
          <div className="setting-row">
            <div>
              <div className="setting-label-title">❓ Unrecognized Word Mode</div>
              <div className="setting-label-sub">Choose how unknown vocabulary words are rendered</div>
            </div>
          </div>
          <div className="speed-pills-row">
            <button
              className={`speed-pill-opt ${fallbackMode === 'fingerspell' ? 'selected' : ''}`}
              style={{ flex: 1 }}
              onClick={() => setFallbackMode('fingerspell')}
            >
              🔤 Auto-Fingerspell (A-Z)
            </button>
            <button
              className={`speed-pill-opt ${fallbackMode === 'gesture' ? 'selected' : ''}`}
              style={{ flex: 1 }}
              onClick={() => setFallbackMode('gesture')}
            >
              🎬 Fallback Clip
            </button>
          </div>
        </div>

        <button
          className="btn-primary-play"
          style={{ marginTop: '0.5rem' }}
          onClick={() => setIsSettingsOpen(false)}
        >
          ✓ Done & Save Preferences
        </button>
      </div>
    </div>
  );
};
