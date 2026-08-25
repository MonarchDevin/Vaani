/**
 * Reference Dataset Recording Studio Controller.
 * Facilitates countdown-based gesture recording, quality verification,
 * skeleton playback review, and dataset persistence.
 */

class RecordingStudio {
  constructor(backendClient, tracker) {
    this.client = backendClient;
    this.tracker = tracker;
    this.isRecording = false;
    this.recordedFrames = [];
    this.recordStartTime = 0;
    this.maxRecordDurationMs = 2800; // ~2.8s per gesture example
    this.playbackTimer = null;

    this.onStateChange = null;
  }

  startCountdownAndRecord(signId, signerId, countdownElem, previewCanvas, onFinish) {
    if (this.isRecording) return;

    signId = (signId || '').toUpperCase().trim();
    signerId = (signerId || 'signer_user').trim();
    if (!signId) {
      alert('Please enter a valid Sign ID (e.g., HELLO, WATER).');
      return;
    }

    this.stopPreview();

    countdownElem.style.display = 'flex';
    const numDisplay = countdownElem.querySelector('.countdown-number') || document.getElementById('countdownNumber');
    const barWrapper = document.getElementById('recordingProgressBarWrapper');
    const barFill = document.getElementById('recordingProgressBarFill');

    if (barWrapper) barWrapper.style.display = 'none';
    if (barFill) barFill.style.width = '0%';

    let count = 3;
    if (numDisplay) {
      numDisplay.textContent = count;
      numDisplay.style.color = 'var(--primary)';
    }

    const timer = setInterval(() => {
      count--;
      if (count > 0) {
        if (numDisplay) numDisplay.textContent = count;
      } else if (count === 0) {
        if (numDisplay) {
          numDisplay.textContent = 'RECORD!';
          numDisplay.style.color = '#ef4444';
        }
        if (barWrapper) barWrapper.style.display = 'block';
        clearInterval(timer);
        this.beginCapture(signId, signerId, countdownElem, previewCanvas, onFinish);
      }
    }, 1000);
  }

  beginCapture(signId, signerId, countdownElem, previewCanvas, onFinish) {
    this.isRecording = true;
    this.recordedFrames = [];
    this.recordStartTime = performance.now();

    if (this.onStateChange) this.onStateChange('RECORDING');

    const barFill = document.getElementById('recordingProgressBarFill');

    const checkDuration = () => {
      if (!this.isRecording) return;
      const elapsed = performance.now() - this.recordStartTime;
      const progressRatio = Math.min(1.0, elapsed / this.maxRecordDurationMs);

      if (barFill) {
        barFill.style.width = `${progressRatio * 100}%`;
      }

      if (elapsed >= this.maxRecordDurationMs) {
        countdownElem.style.display = 'none';
        const numDisplay = countdownElem.querySelector('.countdown-number') || document.getElementById('countdownNumber');
        if (numDisplay) numDisplay.style.color = 'var(--primary)';
        const barWrapper = document.getElementById('recordingProgressBarWrapper');
        if (barWrapper) barWrapper.style.display = 'none';
        this.stopCapture(signId, signerId, previewCanvas, onFinish);
      } else {
        requestAnimationFrame(checkDuration);
      }
    };
    requestAnimationFrame(checkDuration);
  }

  recordFrame(frameData) {
    if (!this.isRecording) return;
    const relTime = (performance.now() - this.recordStartTime) / 1000.0;
    this.recordedFrames.push({
      t: Math.round(relTime * 1000) / 1000,
      hands: frameData.hands || [],
      pose: frameData.pose || [],
      face: []
    });
  }

  stopCapture(signId, signerId, previewCanvas, onFinish) {
    this.isRecording = false;
    if (this.onStateChange) this.onStateChange('IDLE');

    // Quality check
    const framesWithHands = this.recordedFrames.filter(f => f.hands && f.hands.length > 0).length;
    const handRatio = this.recordedFrames.length > 0 ? (framesWithHands / this.recordedFrames.length) : 0;

    const quality = {
      totalFrames: this.recordedFrames.length,
      framesWithHands: framesWithHands,
      isValid: this.recordedFrames.length >= 10 && handRatio >= 0.4,
      message: handRatio >= 0.4 ? 'Good quality recording' : 'Too few hand landmarks detected. Please try again.'
    };

    if (onFinish) {
      onFinish(quality, this.recordedFrames);
    }
  }

  playRecordedPreview(previewCanvas, frames) {
    if (!previewCanvas || !frames || frames.length === 0) return;
    this.stopPreview();

    const emptyHint = document.getElementById('replayEmptyHint');
    if (emptyHint) emptyHint.style.display = 'none';

    const countBadge = document.getElementById('replayFrameCount');
    if (countBadge) {
      countBadge.textContent = `${frames.length} frames`;
      countBadge.style.display = 'inline-block';
    }

    const ctx = previewCanvas.getContext('2d');
    let frameIdx = 0;

    this.playbackTimer = setInterval(() => {
      const frame = frames[frameIdx];
      if (frame) {
        this.tracker.renderSkeletonToContext(ctx, previewCanvas.width, previewCanvas.height, frame);
      }
      frameIdx = (frameIdx + 1) % frames.length;
    }, 1000 / 30);
  }

  stopPreview() {
    if (this.playbackTimer) {
      clearInterval(this.playbackTimer);
      this.playbackTimer = null;
    }
  }
}

window.RecordingStudio = RecordingStudio;
