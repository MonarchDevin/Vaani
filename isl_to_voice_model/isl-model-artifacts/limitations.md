# Known Limitations and Loopholes

## 1. Pattern matching is not full language understanding
DTW can recognize motion similarity. It does not understand all ISL grammar or discourse.

## 2. Signs can be context-dependent
A motion may not map cleanly to one English word in every context.

## 3. Non-manual signals matter
Hands alone are insufficient for many linguistic distinctions. Face and body features should be added and validated.

## 4. Co-articulation breaks naive templates
Signs performed inside a sentence may differ from isolated examples.

## 5. Landmark errors propagate
Bad hand tracking creates bad features, which creates bad matches.

## 6. Browser/device variability
Different cameras and hardware can change performance.

## 7. Dataset bias
A dataset dominated by one signer, age group, style, or recording environment will not represent general users.

## 8. Threshold tuning can overfit
Do not tune thresholds on the final test set.

## 9. TTS is not the hard part
Recognition and linguistic translation are the hard parts.

## 10. No database is fine for MVP
Local JSON becomes inconvenient when many contributors, versions, annotations, and evaluations exist. Add a database only when that operational problem appears.

## 11. General day-to-day conversation is a much larger target than a vocabulary list
The project must eventually handle continuous signing, timing, context, grammar, and unknown signs.

## 12. Production claims
Until external validation exists, describe the system as an MVP/prototype rather than a general ISL translator.
