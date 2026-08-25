# Features

## MVP features

### F01 Camera
- Start/stop camera.
- Front camera selection where supported.
- Permission/error handling.
- Mirror preview for user comfort.
- Processing should not assume the preview is mirrored; normalize coordinates consistently.

### F02 Landmark extraction
- Detect left/right hands.
- Detect body pose.
- Optional face features.
- Track landmark visibility/confidence.

### F03 Quality gate
Reject or pause recognition when:
- hands are outside the useful frame
- too few landmarks are visible
- lighting/visibility is poor
- multiple people are detected
- camera is unavailable

### F04 Feature normalization
Produce signer/camera-independent features.

### F05 Temporal segmentation
Detect candidate sign windows from continuous motion.

### F06 Pattern matching
Compare each candidate window with multiple stored reference examples.

### F07 Confidence and rejection
States:
- HIGH_CONFIDENCE
- MEDIUM_CONFIDENCE
- LOW_CONFIDENCE
- UNKNOWN
- POOR_INPUT

Only high-confidence predictions should automatically enter the speech queue.

### F08 Sign sequence
Maintain an editable/visible sequence such as:
`HELLO | WATER | PLEASE`

### F09 Speech
- Speak only stabilized text.
- Prevent repeated speech from the same sign.
- Provide mute/replay controls.

### F10 Developer diagnostics
Display:
- FPS
- landmark confidence
- current buffer length
- top candidates
- distances/similarity
- accepted/rejected state
- current sentence

## Explicitly NOT MVP
- User accounts
- Cloud database
- Training dashboard
- Full conversational LLM
- Automatic collection of personal videos
- Universal ISL coverage
- Multi-person conversations
- Medical/legal translation
- Guaranteed production accuracy
- Flutter/mobile app
