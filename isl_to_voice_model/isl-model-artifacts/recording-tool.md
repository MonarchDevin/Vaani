# Recording Tool

## Purpose
Create reference examples consistently.

## UI

```text
Sign ID: [ HELLO ]
Signer ID: [ signer_001 ]

[ Start recording ]

Camera preview

Frames: 42
FPS: 29
Hands: detected
Pose: detected

[ Stop and save ]
```

## Recording rules

- Ask the signer to perform the intended sign naturally.
- Capture multiple repetitions.
- Collect examples from multiple signers.
- Record variations in speed and small changes in position.
- Do not coach every signer into an identical trajectory.
- Reject recordings with missing/poor landmarks.
- Save normalized features rather than only raw coordinates.

## Dataset quality

A larger number of nearly identical examples from one signer is less useful than diverse examples from many signers.

## Consent
If recordings are stored, the recording workflow must clearly state what is stored and why.
