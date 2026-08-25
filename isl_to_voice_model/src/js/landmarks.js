/**
 * Landmark Tracking and Skeleton Visualization Controller.
 * Initializes MediaPipe Hands and Pose, processes video frames in real time,
 * and renders glowing skeleton overlays on the canvas.
 */

class LandmarkTracker {
  constructor(canvasElement, onFrameData) {
    this.canvas = canvasElement;
    this.canvases = canvasElement ? [canvasElement] : [];
    this.ctx = canvasElement ? canvasElement.getContext('2d') : null;
    this.onFrameData = onFrameData;
    this.handsDetector = null;
    this.poseDetector = null;
    this.isRunning = false;
    this.lastHandsResult = null;
    this.lastPoseResult = null;
    this.showLandmarks = true;

    // Hand connection topology (pairs of landmark indices)
    this.HAND_CONNECTIONS = [
      [0, 1], [1, 2], [2, 3], [3, 4],       // Thumb
      [0, 5], [5, 6], [6, 7], [7, 8],       // Index
      [5, 9], [9, 10], [10, 11], [11, 12],  // Middle
      [9, 13], [13, 14], [14, 15], [15, 16], // Ring
      [13, 17], [17, 18], [18, 19], [19, 20], [0, 17] // Pinky & Palm
    ];

    // Upper body pose connections
    this.POSE_CONNECTIONS = [
      [11, 12], // Left shoulder - Right shoulder
      [11, 13], [13, 15], // Left arm: shoulder - elbow - wrist
      [12, 14], [14, 16]  // Right arm: shoulder - elbow - wrist
    ];
  }

  addCanvas(canvasElement) {
    if (canvasElement && !this.canvases.includes(canvasElement)) {
      this.canvases.push(canvasElement);
    }
  }

  async initMediaPipe() {
    // Wait briefly if MediaPipe scripts are still initializing
    let attempts = 0;
    while ((typeof window.Hands === 'undefined' || typeof window.Pose === 'undefined') && attempts < 20) {
      await new Promise(r => setTimeout(r, 100));
      attempts++;
    }

    // Initialize Hands
    if (typeof window.Hands !== 'undefined' && !this.handsDetector) {
      try {
        this.handsDetector = new window.Hands({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });

        this.handsDetector.setOptions({
          maxNumHands: 2,
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        this.handsDetector.onResults((results) => {
          this.lastHandsResult = results;
        });
        console.log('MediaPipe Hands initialized.');
      } catch (err) {
        console.warn('MediaPipe Hands init error:', err);
      }
    }

    // Initialize Pose
    if (typeof window.Pose !== 'undefined' && !this.poseDetector) {
      try {
        this.poseDetector = new window.Pose({
          locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });

        this.poseDetector.setOptions({
          modelComplexity: 1,
          smoothLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });

        this.poseDetector.onResults((results) => {
          this.lastPoseResult = results;
        });
        console.log('MediaPipe Pose initialized.');
      } catch (err) {
        console.warn('MediaPipe Pose init error:', err);
      }
    }
  }

  async processFrame(video) {
    if (!this.isRunning || !video || video.readyState < 2) return;
    if (this.isProcessing) return; // Skip frame if previous MediaPipe inference is still in-flight
    this.isProcessing = true;

    try {
      const vWidth = video.videoWidth || 1280;
      const vHeight = video.videoHeight || 720;

      for (const c of this.canvases) {
        if (c.width !== vWidth) c.width = vWidth;
        if (c.height !== vHeight) c.height = vHeight;
      }

      // Send to MediaPipe hands and pose
      if (this.handsDetector) {
        try {
          await this.handsDetector.send({ image: video });
        } catch (e) {
          console.warn('Hands detection frame drop:', e);
        }
      }

      if (this.poseDetector) {
        try {
          await this.poseDetector.send({ image: video });
        } catch (e) {
          console.warn('Pose detection frame drop:', e);
        }
      }

      // Extract normalized JSON payload for backend
      const framePayload = this.extractCurrentFramePayload();

      // Render skeleton overlay across all active canvases
      this.renderSkeleton(framePayload);

      if (this.onFrameData) {
        this.onFrameData(framePayload);
      }
    } finally {
      this.isProcessing = false;
    }
  }

  extractCurrentFramePayload() {
    const handsData = [];
    const poseData = [];

    if (this.lastHandsResult && this.lastHandsResult.multiHandLandmarks) {
      const landmarksList = this.lastHandsResult.multiHandLandmarks;
      const handednessList = this.lastHandsResult.multiHandedness || [];

      for (let i = 0; i < landmarksList.length; i++) {
        const lms = landmarksList[i];
        const label = handednessList[i] ? handednessList[i].label : (i === 0 ? 'Right' : 'Left');
        handsData.push({
          label: label,
          landmarks: lms.map(p => ({ x: p.x, y: p.y, z: p.z || 0.0 }))
        });
      }
    }

    if (this.lastPoseResult && this.lastPoseResult.poseLandmarks) {
      poseData.push(...this.lastPoseResult.poseLandmarks.map(p => ({
        x: p.x,
        y: p.y,
        z: p.z || 0.0,
        visibility: p.visibility || 0.99
      })));
    }

    return {
      t: performance.now() / 1000.0,
      hands: handsData,
      pose: poseData
    };
  }

  renderSkeleton(framePayload) {
    for (const c of this.canvases) {
      if (c && c.getContext) {
        const ctx = c.getContext('2d');
        this.renderSkeletonToContext(ctx, c.width, c.height, framePayload);
      }
    }
  }

  renderSkeletonToContext(ctx, w, h, framePayload) {
    ctx.clearRect(0, 0, w, h);
    if (!this.showLandmarks) return;

    // 1. Draw Upper Body Pose
    const pose = framePayload.pose;
    if (pose && pose.length > 16) {
      ctx.strokeStyle = 'rgba(16, 185, 129, 0.6)';
      ctx.lineWidth = 3;
      for (const [i, j] of this.POSE_CONNECTIONS) {
        if (pose[i] && pose[j] && pose[i].visibility > 0.4 && pose[j].visibility > 0.4) {
          ctx.beginPath();
          ctx.moveTo(pose[i].x * w, pose[i].y * h);
          ctx.lineTo(pose[j].x * w, pose[j].y * h);
          ctx.stroke();
        }
      }

      // Draw shoulder joints
      for (const idx of [11, 12, 13, 14]) {
        if (pose[idx] && pose[idx].visibility > 0.4) {
          ctx.fillStyle = '#10b981';
          ctx.beginPath();
          ctx.arc(pose[idx].x * w, pose[idx].y * h, 5, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }

    // 2. Draw Hands
    const hands = framePayload.hands || [];
    for (const hand of hands) {
      const isRight = hand.label && hand.label.toLowerCase().includes('right');
      const lineColor = isRight ? 'rgba(6, 182, 212, 0.85)' : 'rgba(139, 92, 246, 0.85)';
      const jointColor = isRight ? '#06b6d4' : '#8b5cf6';
      const glowColor = isRight ? 'rgba(6, 182, 212, 0.5)' : 'rgba(139, 92, 246, 0.5)';

      const lms = hand.landmarks;
      if (!lms || lms.length < 21) continue;

      // Draw hand connections
      ctx.strokeStyle = lineColor;
      ctx.lineWidth = 3.5;
      ctx.shadowColor = glowColor;
      ctx.shadowBlur = 8;

      for (const [a, b] of this.HAND_CONNECTIONS) {
        ctx.beginPath();
        ctx.moveTo(lms[a].x * w, lms[a].y * h);
        ctx.lineTo(lms[b].x * w, lms[b].y * h);
        ctx.stroke();
      }

      // Draw hand joint spheres
      ctx.shadowBlur = 4;
      for (let i = 0; i < lms.length; i++) {
        const pt = lms[i];
        const isTip = [4, 8, 12, 16, 20].includes(i);
        const radius = isTip ? 6 : (i === 0 ? 7 : 4);

        ctx.fillStyle = isTip ? '#ffffff' : jointColor;
        ctx.beginPath();
        ctx.arc(pt.x * w, pt.y * h, radius, 0, 2 * Math.PI);
        ctx.fill();
      }
      ctx.shadowBlur = 0;
    }
  }
}

window.LandmarkTracker = LandmarkTracker;
