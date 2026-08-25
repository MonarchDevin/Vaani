# ISL → Voice MVP

## Goal
Build a browser-based Indian Sign Language (ISL) to spoken voice prototype for common day-to-day communication.

## MVP pipeline

Camera → MediaPipe landmarks → normalization → temporal segmentation → reference-pattern matching → confidence → sign sequence → lightweight sentence rendering → browser TTS.

## Deliberate MVP constraints

- Frontend: HTML, CSS, JavaScript.
- No Flutter.
- No database.
- Local JSON files for reference patterns.
- Prefer client-side processing.
- MediaPipe-style hand/pose/face landmarks.
- Pattern matching first; learned temporal model later.
- Start with a small, validated vocabulary.
- The system must be able to return UNKNOWN instead of forcing a sign.

## Important terminology
This MVP is a sign/concept recognizer with voice output. It must not be marketed as complete/general ISL translation until it has been validated on continuous natural ISL by independent signers and linguistic evaluators.
