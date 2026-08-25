/**
 * Camera Stream and Quality Gate Controller.
 * Manages getUserMedia stream, camera device selection, mirroring, and lighting quality checks.
 */

class CameraManager {
  constructor(videoElement) {
    this.video = videoElement;
    this.secondaryVideos = [];
    this.stream = null;
    this.isStreaming = false;
    this.isMirrored = true;
    this.selectedDeviceId = null;
    this.devices = [];
  }

  registerSecondaryVideo(videoElem) {
    if (videoElem && !this.secondaryVideos.includes(videoElem)) {
      this.secondaryVideos.push(videoElem);
      if (this.stream) {
        videoElem.srcObject = this.stream;
        videoElem.play().catch(() => {});
      }
    }
  }

  async enumerateDevices() {
    try {
      const allDevices = await navigator.mediaDevices.enumerateDevices();
      this.devices = allDevices.filter(d => d.kind === 'videoinput');
      return this.devices;
    } catch (err) {
      console.warn('Could not enumerate video devices:', err);
      return [];
    }
  }

  async startCamera(deviceId = null) {
    if (this.stream) {
      this.stopCamera();
    }

    const constraintTiers = [
      {
        video: {
          width: { ideal: 1280 },
          height: { ideal: 720 },
          facingMode: deviceId ? undefined : 'user',
          deviceId: deviceId ? { exact: deviceId } : undefined
        },
        audio: false
      },
      {
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          deviceId: deviceId ? { exact: deviceId } : undefined
        },
        audio: false
      },
      {
        video: deviceId ? { deviceId: { exact: deviceId } } : true,
        audio: false
      }
    ];

    let lastError = null;
    for (const constraints of constraintTiers) {
      try {
        this.stream = await navigator.mediaDevices.getUserMedia(constraints);
        break;
      } catch (err) {
        lastError = err;
        console.warn('Camera constraint tier failed, trying next tier...', constraints, err);
      }
    }

    if (!this.stream) {
      console.error('All camera constraint tiers failed:', lastError);
      throw new Error(lastError ? lastError.message || 'Unable to access camera' : 'Camera stream failed to initialize');
    }

    try {
      this.video.srcObject = this.stream;
      await this.video.play();
      this.isStreaming = true;
      this.selectedDeviceId = deviceId;

      // Also attach to any secondary video elements (like studio live preview)
      for (const secVideo of this.secondaryVideos) {
        try {
          secVideo.srcObject = this.stream;
          await secVideo.play();
        } catch (e) {
          console.warn('Secondary video play error:', e);
        }
      }

      await this.enumerateDevices();
      return true;
    } catch (err) {
      console.error('Camera play error:', err);
      throw err;
    }
  }

  stopCamera() {
    if (this.stream) {
      this.stream.getTracks().forEach(track => track.stop());
      this.stream = null;
    }
    if (this.video) {
      this.video.srcObject = null;
    }
    for (const secVideo of this.secondaryVideos) {
      secVideo.srcObject = null;
    }
    this.isStreaming = false;
  }

  toggleMirror() {
    this.isMirrored = !this.isMirrored;
    const allVideos = [this.video, ...this.secondaryVideos].filter(Boolean);
    allVideos.forEach(v => {
      if (this.isMirrored) {
        v.classList.remove('no-mirror');
      } else {
        v.classList.add('no-mirror');
      }
    });
    return this.isMirrored;
  }

  checkLightingQuality(sampleCanvas) {
    if (!this.isStreaming || !this.video || this.video.videoWidth === 0) {
      return { brightness: 0, status: 'POOR' };
    }

    const ctx = sampleCanvas.getContext('2d');
    sampleCanvas.width = 64;
    sampleCanvas.height = 36;
    ctx.drawImage(this.video, 0, 0, 64, 36);

    try {
      const imgData = ctx.getImageData(0, 0, 64, 36).data;
      let totalLuma = 0;
      const count = imgData.length / 4;

      for (let i = 0; i < imgData.length; i += 4) {
        const r = imgData[i];
        const g = imgData[i + 1];
        const b = imgData[i + 2];
        totalLuma += (0.299 * r + 0.587 * g + 0.114 * b);
      }

      const avgLuma = totalLuma / count;
      let status = 'GOOD';
      if (avgLuma < 40) status = 'TOO_DARK';
      else if (avgLuma > 225) status = 'TOO_BRIGHT';

      return { brightness: Math.round(avgLuma), status };
    } catch (e) {
      return { brightness: 120, status: 'GOOD' };
    }
  }
}

window.CameraManager = CameraManager;
