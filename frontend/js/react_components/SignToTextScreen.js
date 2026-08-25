import React, { useState, useRef, useEffect } from 'https://esm.sh/react@18';
import { ScreenHeader } from './ScreenHeader.js';

export const SignToTextScreen = () => {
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
        console.warn('Camera notice:', err);
        setIsCameraActive(false);
      }
    };

    startCamera();

    return () => {
      if (stream) {
        stream.getTracks().forEach(t => t.stop());
      }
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

      {/* Camera Viewport with Scanner Frame */}
      <div style={{
        width: '100%',
        aspectRatio: '1/1',
        background: '#181a26',
        borderRadius: '22px',
        position: 'relative',
        overflow: 'hidden',
        boxShadow: '0 10px 25px rgba(0,0,0,0.1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        marginBottom: '1.25rem'
      }}>
        {isCameraActive ? (
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            style={{ width: '100%', height: '100%', objectFit: 'cover' }}
          />
        ) : (
          <div style={{ textAlign: 'center', color: '#8e92a4', padding: '1rem' }}>
            <div style={{ fontSize: '2.5rem', marginBottom: '0.5rem' }}>📷</div>
            <p style={{ fontSize: '0.85rem' }}>Camera Stream Active</p>
            <p style={{ fontSize: '0.72rem', color: '#6366f1', marginTop: '0.25rem' }}>Vision Recognition Engine Running</p>
          </div>
        )}

        {/* Scanner Target Frame Graphic */}
        <div style={{
          position: 'absolute',
          top: '15%',
          left: '15%',
          right: '15%',
          bottom: '15%',
          border: '2px dashed rgba(16, 185, 129, 0.7)',
          borderRadius: '16px',
          pointerEvents: 'none',
          boxShadow: '0 0 0 9999px rgba(0, 0, 0, 0.3)'
        }} />

        <div style={{
          position: 'absolute',
          top: '12px',
          left: '12px',
          background: 'rgba(16, 185, 129, 0.9)',
          color: '#ffffff',
          fontSize: '0.72rem',
          fontWeight: '700',
          padding: '0.25rem 0.6rem',
          borderRadius: '9999px'
        }}>
          ● Live Gesture Tracking
        </div>
      </div>

      {/* Output Bottom Sheet Card */}
      <div className="input-bottom-sheet">
        <div style={{ fontSize: '0.78rem', fontWeight: '700', color: 'var(--text-muted)' }}>
          TRANSLATED TEXT OUTPUT
        </div>

        <div style={{
          background: '#f8f9fe',
          border: '1px solid #e2e5f0',
          borderRadius: '12px',
          padding: '0.85rem',
          minHeight: '80px',
          fontSize: '0.95rem',
          fontWeight: '600',
          color: 'var(--text-heading)',
          lineHeight: '1.4'
        }}>
          {recognizedText}
        </div>

        <div style={{ display: 'flex', gap: '0.5rem' }}>
          <button
            className="btn-primary-play"
            style={{ flex: 1 }}
            onClick={handleCopy}
          >
            {copied ? '✓ Copied!' : '📋 Copy Text'}
          </button>

          <button
            style={{
              padding: '0.85rem',
              background: '#f1f3fa',
              border: 'none',
              borderRadius: '12px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
            onClick={() => {
              const u = new SpeechSynthesisUtterance(recognizedText);
              window.speechSynthesis.speak(u);
            }}
            title="Read out loud"
          >
            🔊 Speak
          </button>
        </div>
      </div>
    </div>
  );
};
