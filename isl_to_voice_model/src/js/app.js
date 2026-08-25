/**
 * Main Application Orchestrator.
 * Coordinates UI views, Camera, Landmark Tracking, WebSocket Telemetry,
 * Audio Synthesis, Sentence Token Buffer, Recording Studio, and Benchmark Dashboard.
 */

document.addEventListener('DOMContentLoaded', async () => {
  // DOM Elements - Navigation
  const navTabs = document.querySelectorAll('.nav-tab');
  const viewSections = document.querySelectorAll('.view-section');

  // DOM Elements - Camera & Live View
  const videoElem = document.getElementById('cameraVideo');
  const overlayCanvas = document.getElementById('overlayCanvas');
  const sampleCanvas = document.createElement('canvas');
  const btnStartCamera = document.getElementById('btnStartCamera');
  const btnStopCamera = document.getElementById('btnStopCamera');
  const btnToggleMirror = document.getElementById('btnToggleMirror');
  const cameraDeviceSelect = document.getElementById('cameraDeviceSelect');
  const simulatedSignSelect = document.getElementById('simulatedSignSelect');
  const btnSimulateSign = document.getElementById('btnSimulateSign');
  const btnToggleLandmarks = document.getElementById('btnToggleLandmarks');
  const badgeLighting = document.getElementById('badgeLighting');
  const badgeHands = document.getElementById('badgeHands');
  const badgeFPS = document.getElementById('badgeFPS');
  const connectionStatusPill = document.getElementById('connectionStatusPill');

  // DOM Elements - Recording Studio
  const studioVideo = document.getElementById('studioVideo');
  const studioOverlayCanvas = document.getElementById('studioOverlayCanvas');
  const btnStartStudioCamera = document.getElementById('btnStartStudioCamera');
  const btnStopStudioCamera = document.getElementById('btnStopStudioCamera');
  const btnToggleStudioMirror = document.getElementById('btnToggleStudioMirror');
  const studioCameraDeviceSelect = document.getElementById('studioCameraDeviceSelect');
  const studioBadgeLighting = document.getElementById('studioBadgeLighting');
  const studioBadgeHands = document.getElementById('studioBadgeHands');
  const studioBadgeFPS = document.getElementById('studioBadgeFPS');
  const recordSignIdInput = document.getElementById('recordSignId');
  const recordDisplayNameInput = document.getElementById('recordDisplayName');
  const recordSpokenPhraseInput = document.getElementById('recordSpokenPhrase');
  const recordSignerIdInput = document.getElementById('recordSignerId');
  const btnStartRecord = document.getElementById('btnStartRecord');
  const countdownOverlay = document.getElementById('countdownOverlay');
  const recordPreviewCanvas = document.getElementById('recordPreviewCanvas');
  const recordQualityMsg = document.getElementById('recordQualityMsg');
  const btnSaveRecording = document.getElementById('btnSaveRecording');

  // DOM Elements - Live Translation & Sentence Output
  const heroSignName = document.getElementById('heroSignName');
  const confidenceBadge = document.getElementById('confidenceBadge');
  const spokenPhraseText = document.getElementById('spokenPhraseText');
  const tokenStreamElem = document.getElementById('tokenStream');
  const chkAutoSpeak = document.getElementById('chkAutoSpeak');
  const btnSpeakSentence = document.getElementById('btnSpeakSentence');
  const btnClearSentence = document.getElementById('btnClearSentence');
  const btnDeleteLastToken = document.getElementById('btnDeleteLastToken');
  const btnMuteToggle = document.getElementById('btnMuteToggle');
  const voiceSelect = document.getElementById('voiceSelect');
  const speechRateSelect = document.getElementById('speechRateSelect');

  // DOM Elements - Telemetry HUD
  const hudFPSVal = document.getElementById('hudFPSVal');
  const hudEnergyVal = document.getElementById('hudEnergyVal');
  const hudStatusVal = document.getElementById('hudStatusVal');
  const energyGraphCanvas = document.getElementById('energyGraphCanvas');
  const candidatesTableBody = document.getElementById('candidatesTableBody');

  // DOM Elements - Benchmark View
  const btnRunBenchmark = document.getElementById('btnRunBenchmark');
  const btnRunLOSO = document.getElementById('btnRunLOSO');
  const benchmarkHoldoutSelect = document.getElementById('benchmarkHoldoutSelect');
  const benchmarkResultsContainer = document.getElementById('benchmarkResultsContainer');

  // DOM Elements - Video Upload Mode
  const btnModeCamera = document.getElementById('btnModeCamera');
  const btnModeVideo = document.getElementById('btnModeVideo');
  const videoUploadControls = document.getElementById('videoUploadControls');
  const videoFileInput = document.getElementById('videoFileInput');
  const btnUploadVideo = document.getElementById('btnUploadVideo');
  const videoFileName = document.getElementById('videoFileName');
  const btnPlayVideo = document.getElementById('btnPlayVideo');
  const btnPauseVideo = document.getElementById('btnPauseVideo');
  const btnStopVideo = document.getElementById('btnStopVideo');
  const videoSpeedSelect = document.getElementById('videoSpeedSelect');
  const videoProgressLabel = document.getElementById('videoProgressLabel');
  const videoProgressBarWrapper = document.getElementById('videoProgressBarWrapper');
  const videoProgressBarFill = document.getElementById('videoProgressBarFill');

  // DOM Elements - Vocabulary Guide
  const vocabCardsContainer = document.getElementById('vocabCardsContainer');

  // Core System Modules
  const client = new ISLBackendClient();
  const camera = new CameraManager(videoElem);
  if (studioVideo) {
    camera.registerSecondaryVideo(studioVideo);
  }
  const audio = new AudioManager(client);
  let tracker = null;
  let studio = null;

  // Telemetry buffer for energy sparkline
  const energyHistory = new Array(40).fill(0);
  const energyCtx = energyGraphCanvas ? energyGraphCanvas.getContext('2d') : null;

  // Staged recording memory
  let stagedRecordingFrames = null;

  // 1. Initialize Modules & Landmark Tracker
  tracker = new LandmarkTracker(overlayCanvas, (frameData) => {
    client.sendFrame(frameData);
    if (studio && studio.isRecording) {
      studio.recordFrame(frameData);
    }
  });

  if (studioOverlayCanvas) {
    tracker.addCanvas(studioOverlayCanvas);
  }

  studio = new RecordingStudio(client, tracker);

  // Initialize MediaPipe
  await tracker.initMediaPipe();

  // Connect WebSocket to Python backend
  client.connectWebSocket();

  // 2. Tab Navigation Handling
  navTabs.forEach(tab => {
    tab.addEventListener('click', () => {
      navTabs.forEach(t => t.classList.remove('active'));
      viewSections.forEach(s => s.classList.remove('active'));

      tab.classList.add('active');
      const targetViewId = tab.getAttribute('data-view');
      const targetSection = document.getElementById(targetViewId);
      if (targetSection) targetSection.classList.add('active');

      if (targetViewId === 'viewVocab') {
        loadVocabularyGuide();
      }
    });
  });

  // 3. WebSocket Telemetry & Recognition Handler
  client.onTelemetry = (data) => {
    // Update Telemetry values
    if (hudFPSVal) hudFPSVal.textContent = data.fps || 0;
    if (badgeFPS) badgeFPS.textContent = `${data.fps || 0} FPS`;
    if (studioBadgeFPS) studioBadgeFPS.textContent = `${data.fps || 0} FPS`;
    if (hudEnergyVal) hudEnergyVal.textContent = data.smoothed_energy || 0.0;
    if (hudStatusVal) hudStatusVal.textContent = data.status || 'IDLE';

    // Update Motion Energy Graph
    if (energyCtx && data.motion_energy !== undefined) {
      energyHistory.push(data.motion_energy);
      energyHistory.shift();
      drawEnergySparkline(energyCtx, energyGraphCanvas.width, energyGraphCanvas.height, energyHistory);
    }

    // Update Quality Badges
    const updateHandBadge = (badge) => {
      if (!badge) return;
      if (data.status === 'POOR_INPUT') {
        badge.textContent = 'Hands: Missing';
        badge.className = 'badge warn';
      } else {
        badge.textContent = 'Hands: Tracked';
        badge.className = 'badge good';
      }
    };
    updateHandBadge(badgeHands);
    updateHandBadge(studioBadgeHands);

    // Update Current Recognized Sign
    if (data.accepted_sign) {
      heroSignName.textContent = data.accepted_sign.replace(/_/g, ' ');
      heroSignName.classList.remove('idle');

      const confPct = Math.round((data.confidence_score || 0) * 100);
      confidenceBadge.textContent = `${confPct}% MATCH`;
      confidenceBadge.className = 'confidence-indicator high';

      if (data.spoken_phrase && data.new_token_added) {
        if (!chkAutoSpeak || chkAutoSpeak.checked) {
          audio.speak(data.spoken_phrase);
        }
      }
    } else if (data.status === 'UNKNOWN') {
      heroSignName.textContent = 'UNKNOWN SIGN';
      heroSignName.classList.remove('idle');
      confidenceBadge.textContent = 'REJECTED';
      confidenceBadge.className = 'confidence-indicator unknown';
    } else if (data.status === 'AMBIGUOUS') {
      heroSignName.textContent = 'AMBIGUOUS';
      heroSignName.classList.remove('idle');
      confidenceBadge.textContent = 'AMBIGUOUS';
      confidenceBadge.className = 'confidence-indicator med';
    }

    // Update Spoken Phrase Output
    if (spokenPhraseText) {
      if (data.spoken_sentence) {
        spokenPhraseText.textContent = data.spoken_sentence;
        spokenPhraseText.classList.remove('placeholder');
      } else {
        spokenPhraseText.textContent = 'Signed sentences will be synthesized to speech...';
        spokenPhraseText.classList.add('placeholder');
      }
    }

    // Update Token Chips
    renderTokenChips(data.tokens || []);

    // Update Top Candidates Table
    renderTopCandidates(data.top_candidates || []);
  };

  client.onStatusChange = (connected) => {
    if (connectionStatusPill) {
      if (connected) {
        connectionStatusPill.innerHTML = '<span class="status-dot"></span> ML ENGINE READY';
        connectionStatusPill.style.color = 'var(--success)';
      } else {
        connectionStatusPill.innerHTML = '<span class="status-dot" style="background:var(--danger);box-shadow:0 0 8px var(--danger);"></span> DISCONNECTED';
        connectionStatusPill.style.color = 'var(--danger)';
      }
    }
  };

  // 4. Unified Camera Controls & Animation Frame Loop
  let cameraFrameLoopId = null;
  let isCameraLoopRunning = false;

  async function startCameraStream(deviceId = null) {
    const dId = deviceId || (cameraDeviceSelect ? cameraDeviceSelect.value : null) || (studioCameraDeviceSelect ? studioCameraDeviceSelect.value : null);

    if (btnStartCamera) { btnStartCamera.disabled = true; btnStartCamera.textContent = 'Starting...'; }
    if (btnStartStudioCamera) { btnStartStudioCamera.disabled = true; btnStartStudioCamera.textContent = 'Starting...'; }

    try {
      // Cancel any existing loop before starting a fresh stream
      if (cameraFrameLoopId) {
        cancelAnimationFrame(cameraFrameLoopId);
        cameraFrameLoopId = null;
      }

      await camera.startCamera(dId);
      tracker.isRunning = true;
      isCameraLoopRunning = true;

      // Update recognizer buttons
      if (btnStartCamera) { btnStartCamera.style.display = 'none'; btnStartCamera.disabled = false; btnStartCamera.textContent = 'Start Camera'; }
      if (btnStopCamera) btnStopCamera.style.display = 'inline-flex';

      // Update studio buttons
      if (btnStartStudioCamera) { btnStartStudioCamera.style.display = 'none'; btnStartStudioCamera.disabled = false; btnStartStudioCamera.textContent = 'Start Camera'; }
      if (btnStopStudioCamera) btnStopStudioCamera.style.display = 'inline-flex';

      // Populate device selectors
      [cameraDeviceSelect, studioCameraDeviceSelect].forEach(sel => {
        if (sel && sel.options.length <= 1) {
          sel.innerHTML = '';
          camera.devices.forEach((d, idx) => {
            const opt = document.createElement('option');
            opt.value = d.deviceId;
            opt.textContent = d.label || `Camera ${idx + 1}`;
            if (d.deviceId === camera.selectedDeviceId) opt.selected = true;
            sel.appendChild(opt);
          });
        }
      });

      runCameraFrameLoop();
      return true;
    } catch (err) {
      alert(`Camera access failed: ${err.message}`);
      if (btnStartCamera) { btnStartCamera.disabled = false; btnStartCamera.textContent = 'Start Camera'; }
      if (btnStartStudioCamera) { btnStartStudioCamera.disabled = false; btnStartStudioCamera.textContent = 'Start Camera'; }
      return false;
    }
  }

  function stopCameraStream() {
    isCameraLoopRunning = false;
    if (cameraFrameLoopId) {
      cancelAnimationFrame(cameraFrameLoopId);
      cameraFrameLoopId = null;
    }
    camera.stopCamera();
    tracker.isRunning = false;

    if (btnStartCamera) { btnStartCamera.style.display = 'inline-flex'; btnStartCamera.disabled = false; btnStartCamera.textContent = 'Start Camera'; }
    if (btnStopCamera) btnStopCamera.style.display = 'none';

    if (btnStartStudioCamera) { btnStartStudioCamera.style.display = 'inline-flex'; btnStartStudioCamera.disabled = false; btnStartStudioCamera.textContent = 'Start Camera'; }
    if (btnStopStudioCamera) btnStopStudioCamera.style.display = 'none';
  }

  if (btnStartCamera) {
    btnStartCamera.addEventListener('click', () => startCameraStream());
  }
  if (btnStartStudioCamera) {
    btnStartStudioCamera.addEventListener('click', () => startCameraStream());
  }

  if (btnStopCamera) {
    btnStopCamera.addEventListener('click', () => stopCameraStream());
  }
  if (btnStopStudioCamera) {
    btnStopStudioCamera.addEventListener('click', () => stopCameraStream());
  }

  if (btnToggleMirror) {
    btnToggleMirror.addEventListener('click', () => camera.toggleMirror());
  }
  if (btnToggleStudioMirror) {
    btnToggleStudioMirror.addEventListener('click', () => camera.toggleMirror());
  }

  [cameraDeviceSelect, studioCameraDeviceSelect].forEach(sel => {
    if (sel) {
      sel.addEventListener('change', async () => {
        if (camera.isStreaming) {
          await startCameraStream(sel.value);
        }
      });
    }
  });

  // 4b. Virtual Sign Simulator
  let isSimulating = false;
  async function simulateSign(signId) {
    if (isSimulating) return;
    isSimulating = true;
    if (btnSimulateSign) {
      btnSimulateSign.disabled = true;
      btnSimulateSign.textContent = 'Simulating...';
    }

    try {
      let frames = [];
      if (signId === 'NOISE') {
        for (let f = 0; f < 25; f++) {
          const noiseHand = Array.from({ length: 21 }, () => ({
            x: 0.5 + (Math.random() - 0.5) * 0.25,
            y: 0.5 + (Math.random() - 0.5) * 0.25,
            z: (Math.random() - 0.5) * 0.05
          }));
          frames.push({
            t: f / 30.0,
            hands: [{ label: 'Right', landmarks: noiseHand }],
            pose: Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.3, z: 0.0, visibility: 0.99 }))
          });
        }
      } else {
        const sampleData = await client.getSignSample(signId);
        frames = sampleData.features || [];
      }

      overlayCanvas.width = 640;
      overlayCanvas.height = 360;
      const ctx = overlayCanvas.getContext('2d');

      for (let i = 0; i < frames.length; i++) {
        const frame = frames[i];
        tracker.renderSkeletonToContext(ctx, overlayCanvas.width, overlayCanvas.height, frame);
        client.sendFrame(frame);
        await new Promise(r => setTimeout(r, 33)); // ~30 fps
      }
    } catch (err) {
      console.error('Simulation error:', err);
      alert(`Could not simulate sign: ${err.message}`);
    } finally {
      isSimulating = false;
      if (btnSimulateSign) {
        btnSimulateSign.disabled = false;
        btnSimulateSign.textContent = 'Test Sign';
      }
    }
  }

  if (btnSimulateSign) {
    btnSimulateSign.addEventListener('click', () => {
      const selected = simulatedSignSelect ? simulatedSignSelect.value : 'HELLO';
      simulateSign(selected);
    });
  }

  if (btnToggleLandmarks) {
    btnToggleLandmarks.addEventListener('click', () => {
      tracker.showLandmarks = !tracker.showLandmarks;
      btnToggleLandmarks.style.background = tracker.showLandmarks ? 'var(--primary)' : 'rgba(30,41,59,0.8)';
    });
  }

  async function runCameraFrameLoop() {
    if (!camera.isStreaming || !isCameraLoopRunning) return;

    // Check lighting quality
    const light = camera.checkLightingQuality(sampleCanvas);
    [badgeLighting, studioBadgeLighting].forEach(b => {
      if (!b) return;
      if (light.status === 'GOOD') {
        b.textContent = 'Lighting: Good';
        b.className = 'badge good';
      } else {
        b.textContent = `Lighting: ${light.status}`;
        b.className = 'badge warn';
      }
    });

    // Process frame through MediaPipe and dispatch
    await tracker.processFrame(videoElem);

    if (camera.isStreaming && isCameraLoopRunning) {
      cameraFrameLoopId = requestAnimationFrame(runCameraFrameLoop);
    }
  }

  // 4c. Input Mode Toggle (Camera vs. Video Upload)
  let currentInputMode = 'camera'; // 'camera' or 'video'
  let videoObjectURL = null;
  let isVideoPlaying = false;
  let videoFrameLoopId = null;

  function switchInputMode(mode) {
    currentInputMode = mode;

    // Toggle active state on mode buttons
    if (btnModeCamera) btnModeCamera.classList.toggle('active-mode', mode === 'camera');
    if (btnModeVideo) btnModeVideo.classList.toggle('active-mode', mode === 'video');

    if (mode === 'camera') {
      // Show camera controls, hide video controls
      if (videoUploadControls) videoUploadControls.style.display = 'none';
      if (btnStartCamera) btnStartCamera.style.display = 'inline-flex';
      if (btnToggleMirror) btnToggleMirror.style.display = 'inline-flex';
      if (cameraDeviceSelect) cameraDeviceSelect.parentElement.style.display = '';

      // Stop any playing video
      stopVideoPlayback();

      // Restore camera video element defaults
      videoElem.removeAttribute('src');
      videoElem.srcObject = camera.stream || null;
      videoElem.loop = false;
      videoElem.muted = true;
    } else {
      // Stop camera if running
      if (camera.isStreaming) {
        camera.stopCamera();
        tracker.isRunning = false;
        btnStopCamera.style.display = 'none';
      }

      // Hide camera-specific controls, show video controls
      if (btnStartCamera) btnStartCamera.style.display = 'none';
      if (btnStopCamera) btnStopCamera.style.display = 'none';
      if (btnToggleMirror) btnToggleMirror.style.display = 'none';
      if (cameraDeviceSelect) cameraDeviceSelect.parentElement.style.display = 'none';
      if (videoUploadControls) videoUploadControls.style.display = 'flex';

      // Remove mirror for uploaded video
      videoElem.classList.add('no-mirror');
    }
  }

  if (btnModeCamera) {
    btnModeCamera.addEventListener('click', () => switchInputMode('camera'));
  }
  if (btnModeVideo) {
    btnModeVideo.addEventListener('click', () => switchInputMode('video'));
  }

  // 4d. Video File Upload & Playback Recognition
  if (btnUploadVideo) {
    btnUploadVideo.addEventListener('click', () => {
      if (videoFileInput) videoFileInput.click();
    });
  }

  if (videoFileInput) {
    videoFileInput.addEventListener('change', (e) => {
      const file = e.target.files[0];
      if (!file) return;

      // Revoke previous object URL
      if (videoObjectURL) {
        URL.revokeObjectURL(videoObjectURL);
        videoObjectURL = null;
      }

      videoObjectURL = URL.createObjectURL(file);

      // Load into the existing video element
      videoElem.srcObject = null;
      videoElem.src = videoObjectURL;
      videoElem.muted = true;
      videoElem.loop = false;
      videoElem.playbackRate = parseFloat(videoSpeedSelect ? videoSpeedSelect.value : 1);

      if (videoFileName) {
        videoFileName.textContent = file.name;
        videoFileName.style.color = 'var(--secondary)';
        videoFileName.style.fontStyle = 'normal';
      }
      if (btnPlayVideo) btnPlayVideo.disabled = false;

      // Wait for metadata to display duration
      videoElem.addEventListener('loadedmetadata', () => {
        updateVideoProgressLabel();
        if (videoProgressBarWrapper) videoProgressBarWrapper.style.display = 'block';
      }, { once: true });
    });
  }

  function formatTime(seconds) {
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }

  function updateVideoProgressLabel() {
    const current = videoElem.currentTime || 0;
    const duration = videoElem.duration || 0;
    if (videoProgressLabel) {
      videoProgressLabel.textContent = `${formatTime(current)} / ${formatTime(duration)}`;
    }
    if (videoProgressBarFill && duration > 0) {
      videoProgressBarFill.style.width = `${(current / duration) * 100}%`;
    }
  }

  // Scrubber click on progress bar
  if (videoProgressBarWrapper) {
    videoProgressBarWrapper.addEventListener('click', (e) => {
      if (!videoElem.duration) return;
      const rect = videoProgressBarWrapper.getBoundingClientRect();
      const ratio = (e.clientX - rect.left) / rect.width;
      videoElem.currentTime = ratio * videoElem.duration;
      updateVideoProgressLabel();
    });
  }

  // Speed change
  if (videoSpeedSelect) {
    videoSpeedSelect.addEventListener('change', () => {
      videoElem.playbackRate = parseFloat(videoSpeedSelect.value);
    });
  }

  async function runVideoFrameLoop() {
    if (!isVideoPlaying || videoElem.paused || videoElem.ended) {
      if (videoElem.ended) {
        stopVideoPlayback();
      }
      return;
    }

    updateVideoProgressLabel();

    // Process current video frame through MediaPipe
    if (videoElem.readyState >= 2) {
      await tracker.processFrame(videoElem);
    }

    videoFrameLoopId = requestAnimationFrame(runVideoFrameLoop);
  }

  if (btnPlayVideo) {
    btnPlayVideo.addEventListener('click', async () => {
      if (!videoObjectURL) return;

      // Reset sentence state for fresh recognition
      client.sendReset();

      videoElem.playbackRate = parseFloat(videoSpeedSelect ? videoSpeedSelect.value : 1);
      tracker.isRunning = true;
      isVideoPlaying = true;

      try {
        await videoElem.play();
      } catch (err) {
        console.error('Video play failed:', err);
        isVideoPlaying = false;
        return;
      }

      btnPlayVideo.style.display = 'none';
      if (btnPauseVideo) btnPauseVideo.style.display = 'inline-flex';
      if (btnStopVideo) btnStopVideo.style.display = 'inline-flex';

      runVideoFrameLoop();
    });
  }

  if (btnPauseVideo) {
    btnPauseVideo.addEventListener('click', () => {
      if (videoElem.paused) {
        videoElem.play();
        btnPauseVideo.innerHTML = '<span>⏸</span> Pause';
        isVideoPlaying = true;
        runVideoFrameLoop();
      } else {
        videoElem.pause();
        btnPauseVideo.innerHTML = '<span>▶</span> Resume';
        isVideoPlaying = false;
      }
    });
  }

  function stopVideoPlayback() {
    isVideoPlaying = false;
    if (videoFrameLoopId) {
      cancelAnimationFrame(videoFrameLoopId);
      videoFrameLoopId = null;
    }
    videoElem.pause();
    videoElem.currentTime = 0;
    tracker.isRunning = false;
    updateVideoProgressLabel();

    if (btnPlayVideo) {
      btnPlayVideo.style.display = 'inline-flex';
      btnPlayVideo.disabled = !!videoObjectURL === false;
    }
    if (btnPauseVideo) {
      btnPauseVideo.style.display = 'none';
      btnPauseVideo.innerHTML = '<span>⏸</span> Pause';
    }
    if (btnStopVideo) btnStopVideo.style.display = 'none';
  }

  if (btnStopVideo) {
    btnStopVideo.addEventListener('click', () => {
      stopVideoPlayback();
    });
  }

  // 5. Sentence & TTS Action Controls
  btnSpeakSentence.addEventListener('click', () => {
    if (spokenPhraseText && !spokenPhraseText.classList.contains('placeholder')) {
      audio.speak(spokenPhraseText.textContent, true);
    }
  });

  btnClearSentence.addEventListener('click', async () => {
    await client.modifySentence('clear');
    client.sendReset();
    heroSignName.textContent = 'Ready for Signing';
    heroSignName.classList.add('idle');
    confidenceBadge.textContent = 'WAITING';
    confidenceBadge.className = 'confidence-indicator med';
  });

  btnDeleteLastToken.addEventListener('click', async () => {
    await client.modifySentence('delete');
  });

  btnMuteToggle.addEventListener('click', () => {
    const isMuted = audio.toggleMute();
    btnMuteToggle.textContent = isMuted ? '🔇 Unmute' : '🔊 Mute';
  });

  if (voiceSelect) {
    voiceSelect.addEventListener('change', () => {
      audio.selectedVoice = voiceSelect.value;
    });
  }

  if (speechRateSelect) {
    speechRateSelect.addEventListener('change', () => {
      audio.speechRate = speechRateSelect.value;
    });
  }

  // 6. Token Chips Renderer
  function renderTokenChips(tokens) {
    if (!tokenStreamElem) return;
    if (!tokens || tokens.length === 0) {
      tokenStreamElem.innerHTML = '<span class="buffer-empty-hint">No sign tokens in buffer. Perform an ISL sign to begin...</span>';
      return;
    }

    tokenStreamElem.innerHTML = '';
    tokens.forEach((t) => {
      const chip = document.createElement('div');
      chip.className = 'token-chip';
      chip.innerHTML = `
        <span>${t.display_name || t.sign_id}</span>
        <span class="remove-token" title="Remove">&times;</span>
      `;
      chip.querySelector('.remove-token').addEventListener('click', async (e) => {
        e.stopPropagation();
        await client.modifySentence('delete');
      });
      tokenStreamElem.appendChild(chip);
    });
  }

  // 7. Top Candidates Table Renderer
  function renderTopCandidates(candidates) {
    if (!candidatesTableBody) return;
    if (!candidates || candidates.length === 0) {
      candidatesTableBody.innerHTML = '<tr><td colspan="4" style="text-align:center;color:var(--text-dim);">No active candidates</td></tr>';
      return;
    }

    candidatesTableBody.innerHTML = '';
    candidates.forEach((cand, idx) => {
      const simPct = Math.round(cand.similarity * 100);
      const row = document.createElement('tr');
      row.innerHTML = `
        <td><strong>#${idx + 1}</strong> ${cand.display_name || cand.sign_id}</td>
        <td><code>${cand.distance}</code></td>
        <td>
          <div>${simPct}%</div>
          <div class="similarity-bar-wrapper">
            <div class="similarity-bar-fill" style="width:${simPct}%"></div>
          </div>
        </td>
      `;
      candidatesTableBody.appendChild(row);
    });
  }

  // 8. Motion Energy Sparkline Drawing
  function drawEnergySparkline(ctx, w, h, history) {
    ctx.clearRect(0, 0, w, h);
    ctx.strokeStyle = 'rgba(99, 102, 241, 0.8)';
    ctx.lineWidth = 2;
    ctx.beginPath();

    const maxVal = Math.max(0.2, ...history);
    const step = w / (history.length - 1);

    for (let i = 0; i < history.length; i++) {
      const x = i * step;
      const y = h - (history[i] / maxVal) * (h - 4) - 2;
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
    ctx.stroke();

    // Baseline threshold line
    ctx.strokeStyle = 'rgba(239, 68, 68, 0.4)';
    ctx.setLineDash([4, 4]);
    ctx.beginPath();
    const threshY = h - (0.08 / maxVal) * (h - 4) - 2;
    ctx.moveTo(0, threshY);
    ctx.lineTo(w, threshY);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  // 9. Recording Studio Workflow
  if (recordSignIdInput) {
    recordSignIdInput.addEventListener('input', () => {
      const raw = (recordSignIdInput.value || '').trim();
      const titleCase = raw.toLowerCase().split(/[_\s]+/).map(w => w.charAt(0).toUpperCase() + w.slice(1)).join(' ');
      if (recordDisplayNameInput && !recordDisplayNameInput.dataset.userEdited) {
        recordDisplayNameInput.value = titleCase;
      }
      if (recordSpokenPhraseInput && !recordSpokenPhraseInput.dataset.userEdited) {
        recordSpokenPhraseInput.value = titleCase ? `${titleCase}!` : '';
      }
    });
  }

  if (recordDisplayNameInput) {
    recordDisplayNameInput.addEventListener('input', () => {
      recordDisplayNameInput.dataset.userEdited = 'true';
    });
  }

  if (recordSpokenPhraseInput) {
    recordSpokenPhraseInput.addEventListener('input', () => {
      recordSpokenPhraseInput.dataset.userEdited = 'true';
    });
  }

  btnStartRecord.addEventListener('click', async () => {
    if (!camera.isStreaming) {
      const ok = await startCameraStream();
      if (!ok) return;
      // Brief pause to allow camera stream & landmarks to initialize
      await new Promise(r => setTimeout(r, 600));
    }

    const signId = recordSignIdInput.value;
    const signerId = recordSignerIdInput.value;

    studio.startCountdownAndRecord(signId, signerId, countdownOverlay, recordPreviewCanvas, (quality, frames) => {
      stagedRecordingFrames = frames;
      recordQualityMsg.textContent = `${quality.message} (${quality.totalFrames} frames recorded)`;
      recordQualityMsg.className = quality.isValid ? 'badge good' : 'badge warn';
      btnSaveRecording.disabled = !quality.isValid;

      // Playback review on preview canvas
      studio.playRecordedPreview(recordPreviewCanvas, frames);
    });
  });

  btnSaveRecording.addEventListener('click', async () => {
    if (!stagedRecordingFrames || stagedRecordingFrames.length === 0) return;

    btnSaveRecording.disabled = true;
    btnSaveRecording.textContent = 'Saving to Model...';

    try {
      const signId = recordSignIdInput.value.toUpperCase().trim();
      const signerId = recordSignerIdInput.value.trim() || 'signer_user';
      const displayName = recordDisplayNameInput ? recordDisplayNameInput.value.trim() : signId.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
      const spokenPhrase = recordSpokenPhraseInput ? recordSpokenPhraseInput.value.trim() : displayName;

      const resp = await client.saveRecording(signId, signerId, 30, stagedRecordingFrames, displayName, spokenPhrase);
      recordQualityMsg.textContent = `✓ ${resp.message} (${resp.total_signs} signs in model)`;
      recordQualityMsg.className = 'badge good';
      btnSaveRecording.textContent = 'Saved to Model ✓';
      btnSaveRecording.disabled = true;

      // Auto-reset save button text after 2 seconds
      setTimeout(() => {
        if (btnSaveRecording) {
          btnSaveRecording.textContent = 'Save Example to Model';
        }
      }, 2000);

      // Dynamically update sign selection dropdown in simulatedSignSelect
      if (simulatedSignSelect) {
        let exists = false;
        for (let i = 0; i < simulatedSignSelect.options.length; i++) {
          if (simulatedSignSelect.options[i].value === signId) {
            exists = true;
            break;
          }
        }
        if (!exists) {
          const opt = document.createElement('option');
          opt.value = signId;
          opt.textContent = displayName || signId;
          simulatedSignSelect.appendChild(opt);
        }
      }
    } catch (err) {
      alert(`Failed to save recording: ${err.message}`);
      btnSaveRecording.disabled = false;
      btnSaveRecording.textContent = 'Save Example to Model';
    }
  });

  // 10. Signer-Independent Benchmark Suite
  btnRunBenchmark.addEventListener('click', async () => {
    btnRunBenchmark.disabled = true;
    btnRunBenchmark.textContent = 'Evaluating Holdout Data...';
    benchmarkResultsContainer.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-muted);">Running multi-signer DTW evaluation and noise rejection benchmark...</div>';

    try {
      const holdout = benchmarkHoldoutSelect ? benchmarkHoldoutSelect.value : 'signer_test_003';
      const rep = await client.runEvaluation(holdout);

      benchmarkResultsContainer.innerHTML = `
        <div class="metrics-summary-grid">
          <div class="summary-tile">
            <div class="metric-title">Isolated Sign Accuracy</div>
            <div class="summary-tile-val success">${rep.isolated_sign_accuracy_pct}%</div>
          </div>
          <div class="summary-tile">
            <div class="metric-title">Macro F1 Score</div>
            <div class="summary-tile-val">${rep.macro_f1_score}</div>
          </div>
          <div class="summary-tile">
            <div class="metric-title">UNKNOWN Rejection Rate</div>
            <div class="summary-tile-val success">${rep.unknown_rejection_rate_pct}%</div>
          </div>
          <div class="summary-tile">
            <div class="metric-title">False Acceptance Rate (FAR)</div>
            <div class="summary-tile-val">${rep.false_acceptance_rate_pct}%</div>
          </div>
          <div class="summary-tile">
            <div class="metric-title">Mean Match Latency</div>
            <div class="summary-tile-val">${rep.mean_latency_ms} ms</div>
          </div>
        </div>

        <div style="margin-top:1.5rem;">
          <h4 style="font-family:var(--font-heading);margin-bottom:0.75rem;">Per-Sample Validation Breakdown</h4>
          <table class="candidates-table">
            <thead>
              <tr>
                <th>True Label</th>
                <th>Predicted</th>
                <th>Status</th>
                <th>Confidence</th>
                <th>Latency</th>
              </tr>
            </thead>
            <tbody>
              ${rep.detailed_results.map(r => `
                <tr>
                  <td><strong>${r.true_label}</strong></td>
                  <td>${r.pred_label}</td>
                  <td><span class="badge ${r.status === 'HIGH_CONFIDENCE' || r.status === 'UNKNOWN' ? 'good' : 'warn'}">${r.status}</span></td>
                  <td>${Math.round(r.confidence * 100)}%</td>
                  <td>${r.latency_ms} ms</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    } catch (err) {
      benchmarkResultsContainer.innerHTML = `<div style="color:var(--danger);padding:1rem;">Evaluation failed: ${err.message}</div>`;
    } finally {
      btnRunBenchmark.disabled = false;
      btnRunBenchmark.textContent = 'Run Holdout Test';
    }
  });

  if (btnRunLOSO) {
    btnRunLOSO.addEventListener('click', async () => {
      btnRunLOSO.disabled = true;
      btnRunLOSO.textContent = 'Evaluating All Signer Folds...';
      benchmarkResultsContainer.innerHTML = '<div style="text-align:center;padding:2rem;color:var(--text-muted);">Running Leave-One-Signer-Out Cross-Validation (LOSO-CV) across all dataset signers...</div>';

      try {
        const losoRep = await client.runLOSOEvaluation();

        const classRows = Object.entries(losoRep.aggregated_class_breakdown || {}).map(([cid, st]) => {
          const total = st.tp + st.fn;
          const acc = total > 0 ? Math.round((st.tp / total) * 100) : 0;
          return `
            <tr>
              <td><strong>${cid}</strong></td>
              <td style="color:var(--success);">${st.tp}</td>
              <td style="color:var(--danger);">${st.fp}</td>
              <td style="color:var(--warn);">${st.fn}</td>
              <td><strong>${acc}%</strong></td>
            </tr>
          `;
        }).join('');

        const foldCards = (losoRep.fold_reports || []).map((f, idx) => `
          <div class="glass-card" style="padding:1rem;background:rgba(30,41,59,0.5);">
            <div style="font-weight:700;font-size:0.95rem;margin-bottom:0.5rem;color:var(--primary);">Fold ${idx + 1}: ${f.holdout_signer}</div>
            <div style="font-size:0.85rem;color:var(--text-muted);display:flex;justify-content:space-between;margin-bottom:0.25rem;">
              <span>Accuracy:</span>
              <strong style="color:var(--success);">${f.isolated_sign_accuracy_pct}%</strong>
            </div>
            <div style="font-size:0.85rem;color:var(--text-muted);display:flex;justify-content:space-between;margin-bottom:0.25rem;">
              <span>Macro F1:</span>
              <strong>${f.macro_f1_score}</strong>
            </div>
            <div style="font-size:0.85rem;color:var(--text-muted);display:flex;justify-content:space-between;margin-bottom:0.25rem;">
              <span>Rejection:</span>
              <strong>${f.unknown_rejection_rate_pct}%</strong>
            </div>
            <div style="font-size:0.85rem;color:var(--text-muted);display:flex;justify-content:space-between;">
              <span>Latency:</span>
              <strong>${f.mean_latency_ms} ms</strong>
            </div>
          </div>
        `).join('');

        benchmarkResultsContainer.innerHTML = `
          <div style="margin-bottom:1rem;display:flex;align-items:center;justify-content:space-between;">
            <h3 style="font-family:var(--font-heading);font-size:1.1rem;color:var(--text);">Leave-One-Signer-Out Cross-Validation (LOSO-CV)</h3>
            <span class="badge good">${losoRep.total_signers} Signer Folds Evaluated</span>
          </div>

          <div class="metrics-summary-grid">
            <div class="summary-tile">
              <div class="metric-title">Mean Sign Accuracy</div>
              <div class="summary-tile-val success">${losoRep.mean_isolated_sign_accuracy_pct}%</div>
            </div>
            <div class="summary-tile">
              <div class="metric-title">Mean Macro F1</div>
              <div class="summary-tile-val">${losoRep.mean_macro_f1_score}</div>
            </div>
            <div class="summary-tile">
              <div class="metric-title">Mean UNKNOWN Rejection</div>
              <div class="summary-tile-val success">${losoRep.mean_unknown_rejection_rate_pct}%</div>
            </div>
            <div class="summary-tile">
              <div class="metric-title">Mean False Acceptance</div>
              <div class="summary-tile-val">${losoRep.mean_false_acceptance_rate_pct}%</div>
            </div>
            <div class="summary-tile">
              <div class="metric-title">Mean Match Latency</div>
              <div class="summary-tile-val">${losoRep.mean_match_latency_ms} ms</div>
            </div>
          </div>

          <div style="margin-top:1.5rem;">
            <h4 style="font-family:var(--font-heading);margin-bottom:0.75rem;">Fold Performance Breakdown</h4>
            <div style="display:grid;grid-template-columns:repeat(auto-fit, minmax(200px, 1fr));gap:1rem;">
              ${foldCards}
            </div>
          </div>

          <div style="margin-top:1.75rem;">
            <h4 style="font-family:var(--font-heading);margin-bottom:0.75rem;">Aggregated Class Confusion Statistics</h4>
            <table class="candidates-table">
              <thead>
                <tr>
                  <th>ISL Class</th>
                  <th>True Positives (TP)</th>
                  <th>False Positives (FP)</th>
                  <th>False Negatives (FN)</th>
                  <th>Class Recall</th>
                </tr>
              </thead>
              <tbody>
                ${classRows}
              </tbody>
            </table>
          </div>
        `;
      } catch (err) {
        benchmarkResultsContainer.innerHTML = `<div style="color:var(--danger);padding:1rem;">LOSO Evaluation failed: ${err.message}</div>`;
      } finally {
        btnRunLOSO.disabled = false;
        btnRunLOSO.textContent = 'Run Full LOSO Cross-Validation';
      }
    });
  }

  // 11. Vocabulary Guide, Editing, Deleting, and Studio Training Integration
  const editVocabModal = document.getElementById('editVocabModal');
  const editSignId = document.getElementById('editSignId');
  const editDisplayName = document.getElementById('editDisplayName');
  const editSpokenPhrase = document.getElementById('editSpokenPhrase');
  const editNotes = document.getElementById('editNotes');
  const btnCancelEditModal = document.getElementById('btnCancelEditModal');
  const btnCancelEdit = document.getElementById('btnCancelEdit');
  const btnSaveEdit = document.getElementById('btnSaveEdit');

  const deleteVocabModal = document.getElementById('deleteVocabModal');
  const deleteVocabConfirmMsg = document.getElementById('deleteVocabConfirmMsg');
  const btnCancelDeleteModal = document.getElementById('btnCancelDeleteModal');
  const btnCancelDelete = document.getElementById('btnCancelDelete');
  const btnConfirmDelete = document.getElementById('btnConfirmDelete');
  const btnAddNewVocab = document.getElementById('btnAddNewVocab');

  let pendingDeleteSignId = null;

  function closeEditModal() {
    if (editVocabModal) editVocabModal.style.display = 'none';
  }

  function openEditModal(sign) {
    if (!editVocabModal) return;
    editSignId.value = sign.sign_id;
    editDisplayName.value = sign.display_name || '';
    editSpokenPhrase.value = sign.spoken_phrase || sign.display_name || '';
    editNotes.value = sign.notes || '';
    editVocabModal.style.display = 'flex';
  }

  if (btnCancelEditModal) btnCancelEditModal.addEventListener('click', closeEditModal);
  if (btnCancelEdit) btnCancelEdit.addEventListener('click', closeEditModal);

  if (btnSaveEdit) {
    btnSaveEdit.addEventListener('click', async () => {
      const signId = editSignId.value;
      if (!signId) return;

      btnSaveEdit.disabled = true;
      btnSaveEdit.textContent = 'Saving...';

      try {
        await client.updateSign(signId, {
          display_name: editDisplayName.value.trim() || signId,
          spoken_phrase: editSpokenPhrase.value.trim() || editDisplayName.value.trim(),
          notes: editNotes.value.trim()
        });
        closeEditModal();
        await loadVocabularyGuide();
        await refreshSimulatedSigns();
      } catch (err) {
        alert(`Failed to update sign: ${err.message}`);
      } finally {
        btnSaveEdit.disabled = false;
        btnSaveEdit.textContent = 'Save Changes';
      }
    });
  }

  function closeDeleteModal() {
    pendingDeleteSignId = null;
    if (deleteVocabModal) deleteVocabModal.style.display = 'none';
  }

  function openDeleteModal(sign) {
    if (!deleteVocabModal) return;
    pendingDeleteSignId = sign.sign_id;
    const count = (sign.examples && Array.isArray(sign.examples)) ? sign.examples.length : (sign.examples || 0);
    deleteVocabConfirmMsg.innerHTML = `Are you sure you want to permanently delete <strong>"${sign.display_name || sign.sign_id}"</strong> (${sign.sign_id}) and its <strong>${count}</strong> recorded training example(s)?`;
    deleteVocabModal.style.display = 'flex';
  }

  if (btnCancelDeleteModal) btnCancelDeleteModal.addEventListener('click', closeDeleteModal);
  if (btnCancelDelete) btnCancelDelete.addEventListener('click', closeDeleteModal);

  if (btnConfirmDelete) {
    btnConfirmDelete.addEventListener('click', async () => {
      if (!pendingDeleteSignId) return;

      btnConfirmDelete.disabled = true;
      btnConfirmDelete.textContent = 'Deleting...';

      try {
        await client.deleteSign(pendingDeleteSignId);
        closeDeleteModal();
        await loadVocabularyGuide();
        await refreshSimulatedSigns();
      } catch (err) {
        alert(`Failed to delete sign: ${err.message}`);
      } finally {
        btnConfirmDelete.disabled = false;
        btnConfirmDelete.textContent = 'Delete Permanently';
      }
    });
  }

  function navigateToStudioForTraining(signId = '', displayName = '', spokenPhrase = '') {
    const studioTab = document.querySelector('.nav-tab[data-view="viewStudio"]');
    if (studioTab) studioTab.click();

    if (recordSignIdInput) {
      recordSignIdInput.value = signId;
    }
    if (recordDisplayNameInput) {
      recordDisplayNameInput.value = displayName || signId;
      recordDisplayNameInput.dataset.userEdited = 'true';
    }
    if (recordSpokenPhraseInput) {
      recordSpokenPhraseInput.value = spokenPhrase || displayName || (signId ? `${signId}!` : '');
      recordSpokenPhraseInput.dataset.userEdited = 'true';
    }
    if (recordQualityMsg) {
      recordQualityMsg.textContent = signId ? `Ready to record new training examples for ${displayName || signId}` : '';
      recordQualityMsg.className = 'badge';
    }

    // Scroll to recording studio
    const studioSection = document.getElementById('viewStudio');
    if (studioSection) {
      studioSection.scrollIntoView({ behavior: 'smooth' });
    }
  }

  if (btnAddNewVocab) {
    btnAddNewVocab.addEventListener('click', () => {
      navigateToStudioForTraining('', '', '');
    });
  }

  async function refreshSimulatedSigns() {
    if (!simulatedSignSelect) return;
    try {
      const data = await client.getSigns();
      const currentVal = simulatedSignSelect.value;
      simulatedSignSelect.innerHTML = '';
      data.signs.forEach(s => {
        const opt = document.createElement('option');
        opt.value = s.sign_id;
        opt.textContent = `${s.display_name} (${s.sign_id})`;
        if (s.sign_id === currentVal) opt.selected = true;
        simulatedSignSelect.appendChild(opt);
      });
    } catch (e) {
      console.warn('Failed to refresh simulated signs:', e);
    }
  }

  async function loadVocabularyGuide() {
    if (!vocabCardsContainer) return;
    try {
      const data = await client.getSigns();
      vocabCardsContainer.innerHTML = '';

      if (!data.signs || data.signs.length === 0) {
        vocabCardsContainer.innerHTML = `
          <div style="grid-column: 1 / -1; text-align: center; padding: 3rem 1rem; color: var(--text-muted); background: rgba(15, 23, 42, 0.4); border-radius: var(--radius-md); border: 1px dashed var(--border-glass);">
            <div style="font-size: 2.5rem; margin-bottom: 0.75rem;">🎙️</div>
            <h3 style="color: var(--text); font-family: var(--font-heading); margin-bottom: 0.5rem;">No Vocabulary Signs Registered</h3>
            <p style="font-size: 0.9rem; margin-bottom: 1.25rem;">Start by training your first hand gesture in the Recording Studio.</p>
            <button id="btnEmptyTrainFirst" class="btn btn-primary" style="margin: 0 auto;">
              <span>●</span> Start Recording Studio
            </button>
          </div>
        `;
        const btnTrainFirst = document.getElementById('btnEmptyTrainFirst');
        if (btnTrainFirst) {
          btnTrainFirst.addEventListener('click', () => navigateToStudioForTraining());
        }
        return;
      }

      data.signs.forEach(s => {
        const card = document.createElement('div');
        card.className = 'vocab-card';
        const exCount = (s.examples && Array.isArray(s.examples)) ? s.examples.length : (s.examples || 0);

        card.innerHTML = `
          <div>
            <div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 0.35rem;">
              <div class="vocab-id">${s.sign_id}</div>
              <span class="badge" style="font-size: 0.72rem; padding: 2px 8px;">${exCount} ${exCount === 1 ? 'sample' : 'samples'}</span>
            </div>
            <div class="vocab-name">${s.display_name}</div>
            <div class="vocab-notes">${s.notes || 'Custom trained ISL gesture concept.'}</div>
            <div style="margin-top: 0.6rem; font-size: 0.82rem; color: var(--secondary); font-weight: 600;">
              Spoken: "${s.spoken_phrase || s.display_name}"
            </div>
          </div>

          <div class="vocab-card-actions">
            <button class="btn btn-test-card" title="Simulate sign in live model">
              <span>⚡</span> Test in Model
            </button>
            <button class="btn btn-train-card" title="Record more training repetitions for this sign in Studio">
              <span>🎙️</span> Train / Add Examples
            </button>
            <div class="vocab-edit-delete-row">
              <button class="btn btn-edit-card" title="Edit label, phrase, or notes">
                <span>✏️</span> Edit
              </button>
              <button class="btn btn-delete-card" title="Delete sign and training data">
                <span>🗑️</span> Delete
              </button>
            </div>
          </div>
        `;

        // 1. Test in Model
        card.querySelector('.btn-test-card').addEventListener('click', async (e) => {
          e.stopPropagation();
          const recognizerTab = document.querySelector('.nav-tab[data-view="viewRecognizer"]');
          if (recognizerTab) recognizerTab.click();
          if (simulatedSignSelect) simulatedSignSelect.value = s.sign_id;
          await simulateSign(s.sign_id);
        });

        // 2. Train below Test in Model
        card.querySelector('.btn-train-card').addEventListener('click', (e) => {
          e.stopPropagation();
          navigateToStudioForTraining(s.sign_id, s.display_name, s.spoken_phrase);
        });

        // 3. Edit
        card.querySelector('.btn-edit-card').addEventListener('click', (e) => {
          e.stopPropagation();
          openEditModal(s);
        });

        // 4. Delete
        card.querySelector('.btn-delete-card').addEventListener('click', (e) => {
          e.stopPropagation();
          openDeleteModal(s);
        });

        vocabCardsContainer.appendChild(card);
      });
    } catch (err) {
      console.warn('Could not load vocabulary:', err);
    }
  }

  // Load voices list
  try {
    const vData = await client.getVoices();
    if (voiceSelect && vData.voices) {
      voiceSelect.innerHTML = '';
      for (const [vId, vName] of Object.entries(vData.voices)) {
        const opt = document.createElement('option');
        opt.value = vId;
        opt.textContent = vName;
        if (vId === vData.default) opt.selected = true;
        voiceSelect.appendChild(opt);
      }
    }
  } catch (e) {
    console.warn('Voices load failed:', e);
  }
});
