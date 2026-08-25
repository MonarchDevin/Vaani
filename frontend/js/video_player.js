class ISLVideoPlayer {
  constructor(canvasOrContainer, callbacks = {}) {
    if (canvasOrContainer instanceof HTMLCanvasElement) {
      this.canvas = canvasOrContainer;
    } else if (canvasOrContainer && canvasOrContainer.querySelector("canvas")) {
      this.canvas = canvasOrContainer.querySelector("canvas");
    } else {
      this.canvas = document.getElementById("main-video-canvas");
    }

    if (!this.canvas) {
      console.error("Canvas element not found for ISLVideoPlayer");
      return;
    }

    this.ctx = this.canvas.getContext("2d", { alpha: false, desynchronized: true });
    this.canvas.width = 720;
    this.canvas.height = 720;

    // Create 2 offscreen hardware video decoders (never added to DOM)
    this.videoA = document.createElement("video");
    this.videoA.playsInline = true;
    this.videoA.muted = true;
    this.videoA.preload = "auto";

    this.videoB = document.createElement("video");
    this.videoB.playsInline = true;
    this.videoB.muted = true;
    this.videoB.preload = "auto";

    this.activeVideo = this.videoA;
    this.inactiveVideo = this.videoB;

    this.playlist = [];
    this.currentIndex = 0;
    this.isPlaying = false;
    this.playbackRate = 1.0;     // General words speed (0.75x to 5.0x)
    this.letterSpeed = 2.0;      // Fingerspelling & digits speed (1.0x to 5.0x)
    this.callbacks = callbacks;  // onSignChange, onComplete, onQueueUpdate

    // End-of-clip event handlers
    this.videoA.addEventListener("ended", () => this.handleClipEnded(this.videoA));
    this.videoB.addEventListener("ended", () => this.handleClipEnded(this.videoB));

    this.videoA.addEventListener("error", (e) => this.handleClipError(e));
    this.videoB.addEventListener("error", (e) => this.handleClipError(e));

    // Paint initial dark gradient background
    this.paintInitial();

    // Start 60fps continuous Canvas Compositor loop
    this.startRenderLoop();
  }

  paintInitial() {
    if (!this.ctx) return;
    const gradient = this.ctx.createLinearGradient(0, 0, 0, 720);
    gradient.addColorStop(0, "#0a0c16");
    gradient.addColorStop(1, "#141829");
    this.ctx.fillStyle = gradient;
    this.ctx.fillRect(0, 0, 720, 720);
  }

  startRenderLoop() {
    const render = () => {
      if (this.activeVideo && this.activeVideo.readyState >= 2 && !this.activeVideo.paused) {
        this.ctx.drawImage(this.activeVideo, 0, 0, 720, 720);
      }
      requestAnimationFrame(render);
    };
    requestAnimationFrame(render);
  }

  loadSequence(sequence) {
    this.playlist = sequence || [];
    this.currentIndex = 0;
    this.isPlaying = false;

    if (this.callbacks.onQueueUpdate) {
      this.callbacks.onQueueUpdate(this.playlist, this.currentIndex);
    }

    if (this.playlist.length > 0) {
      this.loadCurrentClip(false);
    }
  }

  enqueueSequence(sequence, clearExisting = false) {
    if (clearExisting || this.playlist.length === 0 || this.currentIndex >= this.playlist.length) {
      this.loadSequence(sequence);
      this.play();
      return;
    }

    const startIdx = this.playlist.length;
    this.playlist.push(...sequence);

    if (this.callbacks.onQueueUpdate) {
      this.callbacks.onQueueUpdate(this.playlist, this.currentIndex);
    }

    if (!this.isPlaying) {
      this.currentIndex = startIdx;
      this.loadCurrentClip(true);
    }
  }

  getEffectiveRate(currentSign) {
    if (!currentSign) return this.playbackRate;
    const isRapidItem = (currentSign.label && (currentSign.label.startsWith("LETTER_") || currentSign.label.startsWith("DIGIT_"))) ||
                        currentSign.nms_marker === "FINGERSPELLING" ||
                        currentSign.nms_marker === "DIGIT";
    return isRapidItem ? this.letterSpeed : this.playbackRate;
  }

  loadCurrentClip(autoPlay = true) {
    if (!this.playlist || this.currentIndex >= this.playlist.length) {
      this.isPlaying = false;
      if (this.callbacks.onComplete) this.callbacks.onComplete();
      return;
    }

    const currentSign = this.playlist[this.currentIndex];
    const vidToPlay = this.inactiveVideo;
    const oldVid = this.activeVideo;
    const effectiveRate = this.getEffectiveRate(currentSign);

    // Set src and configure playbackRate
    vidToPlay.src = currentSign.clip_url;
    vidToPlay.defaultPlaybackRate = effectiveRate;
    vidToPlay.playbackRate = effectiveRate;

    // Callback notification
    if (this.callbacks.onSignChange) {
      this.callbacks.onSignChange(currentSign, this.currentIndex, this.playlist.length);
    }
    if (this.callbacks.onQueueUpdate) {
      this.callbacks.onQueueUpdate(this.playlist, this.currentIndex);
    }

    // Force re-assert speed upon metadata load and play start
    const enforceSpeed = () => {
      vidToPlay.defaultPlaybackRate = effectiveRate;
      vidToPlay.playbackRate = effectiveRate;
    };

    vidToPlay.addEventListener("loadedmetadata", enforceSpeed, { once: true });
    vidToPlay.addEventListener("play", enforceSpeed);

    // When the first frame is ready, switch active video
    const startPlayback = () => {
      enforceSpeed();
      this.activeVideo = vidToPlay;
      this.inactiveVideo = oldVid;
      oldVid.pause();

      // Preload subsequent clip in the now-inactive decoder
      if (this.currentIndex + 1 < this.playlist.length) {
        const subsequent = this.playlist[this.currentIndex + 1];
        oldVid.src = subsequent.clip_url;
      }
    };

    if (autoPlay || this.isPlaying) {
      vidToPlay.play()
        .then(() => {
          this.isPlaying = true;
          enforceSpeed();
          startPlayback();
        })
        .catch(err => {
          console.warn("Autoplay notice:", err.message);
          enforceSpeed();
          startPlayback();
        });
    } else {
      vidToPlay.addEventListener("loadeddata", startPlayback, { once: true });
    }
  }

  play() {
    if (this.playlist.length === 0) return;
    if (this.currentIndex >= this.playlist.length) {
      this.currentIndex = 0;
    }
    this.isPlaying = true;
    this.loadCurrentClip(true);
  }

  pause() {
    this.isPlaying = false;
    this.activeVideo.pause();
    this.inactiveVideo.pause();
  }

  togglePlay() {
    if (this.isPlaying) {
      this.pause();
      return false;
    } else {
      this.play();
      return true;
    }
  }

  next() {
    if (this.currentIndex < this.playlist.length - 1) {
      this.currentIndex++;
      this.loadCurrentClip(this.isPlaying);
    }
  }

  prev() {
    if (this.currentIndex > 0) {
      this.currentIndex--;
      this.loadCurrentClip(this.isPlaying);
    }
  }

  jumpTo(index) {
    if (index >= 0 && index < this.playlist.length) {
      this.currentIndex = index;
      this.loadCurrentClip(true);
    }
  }

  replay() {
    this.currentIndex = 0;
    this.loadCurrentClip(true);
  }

  setSpeed(speed) {
    this.playbackRate = parseFloat(speed) || 1.0;
    this.applyCurrentSpeed();
  }

  setLetterSpeed(speed) {
    this.letterSpeed = parseFloat(speed) || 2.0;
    this.applyCurrentSpeed();
  }

  applyCurrentSpeed() {
    const currentSign = this.playlist && this.playlist[this.currentIndex];
    const effectiveRate = this.getEffectiveRate(currentSign);
    if (this.activeVideo) {
      this.activeVideo.defaultPlaybackRate = effectiveRate;
      this.activeVideo.playbackRate = effectiveRate;
    }
    if (this.inactiveVideo) {
      this.inactiveVideo.defaultPlaybackRate = effectiveRate;
      this.inactiveVideo.playbackRate = effectiveRate;
    }
  }

  handleClipEnded(endedVideo) {
    // Only respond to the currently active video
    if (endedVideo !== this.activeVideo) return;

    if (this.currentIndex < this.playlist.length - 1) {
      this.currentIndex++;
      this.loadCurrentClip(true);
    } else {
      this.isPlaying = false;
      if (this.callbacks.onComplete) {
        this.callbacks.onComplete();
      }
    }
  }

  handleClipError(e) {
    console.warn(`Clip notice at index ${this.currentIndex}:`, e);
    setTimeout(() => {
      if (this.currentIndex < this.playlist.length - 1) {
        this.currentIndex++;
        this.loadCurrentClip(true);
      }
    }, 100);
  }
}
