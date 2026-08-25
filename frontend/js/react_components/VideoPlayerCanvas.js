import React, { useRef, useEffect } from 'https://esm.sh/react@18';
import { useApp } from './AppContext.js';
import { FullscreenIcon } from './Icons.js';

export const VideoPlayerCanvas = () => {
  const canvasRef = useRef(null);
  const containerRef = useRef(null);
  const videoARef = useRef(null);
  const videoBRef = useRef(null);
  const activeVideoRef = useRef(null);
  const inactiveVideoRef = useRef(null);
  const reqAnimRef = useRef(null);

  const {
    sequence,
    currentIndex,
    setCurrentIndex,
    currentSign,
    setCurrentSign,
    isPlaying,
    setIsPlaying,
    videoSpeed,
    letterSpeed,
    nmsMarker,
    facialExpression
  } = useApp();

  // Initialize offscreen video elements & render loop
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    canvas.width = 720;
    canvas.height = 720;
    const ctx = canvas.getContext('2d', { alpha: false, desynchronized: true });

    // Paint initial dark background
    ctx.fillStyle = '#1e202d';
    ctx.fillRect(0, 0, 720, 720);

    const vidA = document.createElement('video');
    vidA.playsInline = true;
    vidA.muted = true;
    vidA.preload = 'auto';

    const vidB = document.createElement('video');
    vidB.playsInline = true;
    vidB.muted = true;
    vidB.preload = 'auto';

    videoARef.current = vidA;
    videoBRef.current = vidB;
    activeVideoRef.current = vidA;
    inactiveVideoRef.current = vidB;

    // Continuous 60fps render loop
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

  // Handle sequence and index changes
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

    // Calculate effective speed based on sign type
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

      // Preload next clip in inactive decoder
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
      console.warn(`Clip error at ${currentIndex}, skipping`);
      setTimeout(onEnded, 150);
    };

    if (isPlaying) {
      vidToPlay.play()
        .then(onFirstFrame)
        .catch(() => onFirstFrame());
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

      {/* Fullscreen Button */}
      <button 
        className="video-fullscreen-btn" 
        onClick={toggleFullscreen}
        title="Toggle Fullscreen"
        aria-label="Fullscreen"
      >
        <FullscreenIcon size={16} />
      </button>

      {/* NMS Facial / Marker Badge */}
      {facialExpression && (
        <div className="video-overlay-nms-badge">
          <span>{facialExpression}</span>
        </div>
      )}

      {/* Dynamic Gloss / Sign Badge */}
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
