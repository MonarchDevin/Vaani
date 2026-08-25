# Testing and Evaluation

## Test categories

### Unit tests
- coordinate normalization
- feature generation
- DTW
- score aggregation
- thresholding
- duplicate suppression
- sentence buffering

### Integration tests
- camera → landmarks
- landmarks → features
- features → matcher
- matcher → sentence
- sentence → TTS

### Robustness tests
- slow signing
- fast signing
- signer farther from camera
- signer closer to camera
- left/right dominant hand
- different lighting
- different backgrounds
- partial occlusion
- temporary landmark loss

## Dataset split

The primary test split must be signer-independent.

Example:

```text
train signers:      A-H
validation signers: I-J
test signers:       K-L
```

Never mix recordings from the same signer across splits.

## Metrics

Track at minimum:
- isolated-sign accuracy
- macro F1 for imbalanced classes
- unknown/rejection precision and recall
- false acceptance rate
- sequence accuracy
- end-to-end latency

For translation quality, use human evaluation by proficient ISL users/linguistic reviewers.

## Acceptance rule

A model is not considered improved merely because one aggregate accuracy number increased. Check false positives, unknown detection, and unseen-signer performance.
