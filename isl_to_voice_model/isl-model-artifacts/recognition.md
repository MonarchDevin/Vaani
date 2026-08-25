# Recognition Design

## Feature vector

The matcher should use normalized geometry rather than raw image coordinates.

Candidate feature groups:
- relative joint coordinates
- bone/vector directions
- joint angles
- palm orientation
- hand-to-hand distance
- hand-to-body distance
- hand-to-face distance
- movement velocity
- movement acceleration
- pose-relative hand location
- selected non-manual facial features

Start small. Add a feature only when testing shows it improves generalization.

## DTW

For each captured candidate sequence:
1. normalize it
2. compare against every reference example
3. compute DTW distance
4. aggregate the best/nearest reference scores per sign
5. rank signs
6. apply a rejection threshold

Pseudo-flow:

```text
sequence
  ↓
normalize
  ↓
for each sign:
    compare against examples
    keep best/robust aggregate distance
  ↓
rank candidates
  ↓
if best score fails threshold:
    UNKNOWN
else:
    candidate + confidence
```

## Confidence

Do not call raw DTW distance a probability.

Use validation data to choose thresholds and, if needed, calibrate scores.

## Duplicate suppression

If `HELLO` is accepted, keep it in a cooldown/stability window so the same physical motion is not appended five times.

## Continuous recognition

Do not assume a clean rest pose exists between every sign.

The segmentation algorithm must tolerate co-articulation and variable pauses.

## Future learned model

If DTW becomes the bottleneck, preserve the same normalized feature interface so a temporal classifier can replace the matcher without rewriting the entire application.
