# Development Phases

## Phase 0 — Repository and instrumentation
Goal: runnable browser shell.

Deliver:
- camera preview
- diagnostics panel
- clean project structure
- logging

Exit criteria:
- camera works in supported browser
- FPS and errors visible

## Phase 1 — Landmark extraction
Goal: stable hand landmarks.

Deliver:
- hand landmarks
- coordinate visualization
- pose integration
- optional face integration

Exit criteria:
- stable tracking across ordinary movement
- graceful loss/recovery

## Phase 2 — Recording tool
Goal: create reference patterns without manually editing JSON.

Workflow:
1. choose sign ID
2. start recording
3. capture landmark sequence
4. normalize
5. save JSON
6. repeat for many examples/signers

Exit criteria:
- at least several examples per sign
- examples can be loaded back and visualized

## Phase 3 — Pattern matching
Goal: recognize isolated signs.

Implement:
- feature distance
- DTW
- multiple references
- candidate ranking
- rejection threshold

Exit criteria:
- signer-independent holdout testing exists
- false positives are measured

## Phase 4 — Continuous signing
Goal: detect sign windows without requiring a pause between signs.

Implement:
- motion energy
- candidate windowing
- overlap handling
- stabilization/debounce
- duplicate suppression

Exit criteria:
- short sequences can be recognized reliably

## Phase 5 — Speech
Goal: accepted sequences become spoken output.

Implement:
- sentence buffer
- phrase rendering
- TTS queue
- replay/mute

Exit criteria:
- no repeated accidental speech
- UNKNOWN does not produce invented speech

## Phase 6 — Validation
Test with people not represented in reference data.

Measure:
- isolated sign accuracy
- sequence accuracy
- false acceptance rate
- rejection rate
- latency
- signer-independent performance

Exit criteria:
- results are documented
- failure cases are reproducible

## Phase 7 — Expansion decision
Only after measurement choose one:
A. improve normalization/features
B. improve reference dataset
C. add a learned temporal classifier
D. add a translation model

Do not add complexity based on intuition alone.
