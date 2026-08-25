/**
 * Text-to-Speech (TTS) and Audio Manager.
 * Streams neural Edge-TTS audio from backend with browser SpeechSynthesis fallback,
 * managing queue debouncing, mute states, and audio playback indicators.
 */

class AudioManager {
  constructor(backendClient) {
    this.client = backendClient;
    this.audioElement = new Audio();
    this.isMuted = false;
    this.isPlaying = false;
    this.lastSpokenText = '';
    this.selectedVoice = 'en-IN-NeerjaNeural';
    this.speechRate = '+0%';
    this.speechPitch = '+0Hz';
    this.onStateChange = null;

    this.audioCache = new Map();
    this.currentAudioUrl = null;

    this.audioElement.onplay = () => {
      this.isPlaying = true;
      if (this.onStateChange) this.onStateChange(true);
    };

    this.audioElement.onended = () => {
      this.isPlaying = false;
      if (this.onStateChange) this.onStateChange(false);
    };

    this.audioElement.onerror = (e) => {
      console.warn('Audio playback error:', e);
      this.isPlaying = false;
      if (this.onStateChange) this.onStateChange(false);
    };
  }

  toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.isMuted && this.isPlaying) {
      this.audioElement.pause();
    }
    return this.isMuted;
  }

  async speak(text, force = false) {
    text = (text || '').trim();
    if (!text || text.toUpperCase() === 'UNKNOWN') return;
    if (this.isMuted) return;

    // Prevent immediate duplicate replay unless forced
    if (!force && this.lastSpokenText === text && this.isPlaying) {
      return;
    }

    this.lastSpokenText = text;

    try {
      const cacheKey = `${text}_${this.selectedVoice}_${this.speechRate}_${this.speechPitch}`;
      let audioUrl = this.audioCache.get(cacheKey);

      if (!audioUrl) {
        // 1. Try Backend Neural Edge-TTS
        const audioBlob = await this.client.fetchSpeechAudio(
          text,
          this.selectedVoice,
          this.speechRate,
          this.speechPitch
        );
        audioUrl = URL.createObjectURL(audioBlob);
        this.audioCache.set(cacheKey, audioUrl);
      }

      if (this.isPlaying) {
        this.audioElement.pause();
        this.audioElement.currentTime = 0;
      }

      this.audioElement.src = audioUrl;
      const playPromise = this.audioElement.play();
      if (playPromise !== undefined) {
        playPromise.catch(e => {
          if (e.name !== 'AbortError') {
            console.warn('Audio play exception:', e);
          }
        });
      }
    } catch (err) {
      console.warn('Backend neural TTS failed, falling back to Web Speech API:', err);
      this.speakWebSpeechFallback(text);
    }
  }

  speakWebSpeechFallback(text) {
    if (!window.speechSynthesis) return;

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = 'en-IN';

    utterance.onstart = () => {
      this.isPlaying = true;
      if (this.onStateChange) this.onStateChange(true);
    };

    utterance.onend = () => {
      this.isPlaying = false;
      if (this.onStateChange) this.onStateChange(false);
    };

    window.speechSynthesis.speak(utterance);
  }

  replay() {
    if (this.lastSpokenText) {
      this.speak(this.lastSpokenText, true);
    }
  }
}

window.AudioManager = AudioManager;
