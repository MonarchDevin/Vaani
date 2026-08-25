# Project Rules

1. Accuracy claims must identify the dataset, signer split, vocabulary, and metric.
2. Never train/test on the same signer and call the result production accuracy.
3. Never force a prediction when confidence is inadequate.
4. UNKNOWN is a valid and expected output.
5. Do not treat English word order as the definition of ISL grammar.
6. Reference data must be collected/validated with proficient ISL users.
7. Store anonymous signer IDs; avoid unnecessary personal information.
8. Do not upload camera frames unless a future feature explicitly requires it and the user has consented.
9. Do not introduce a database until a concrete requirement exists.
10. Do not introduce an LLM just to make the demo look smarter.
11. Do not use a single reference recording as the canonical sign.
12. Keep model/data versions explicit.
13. Keep recognition and translation separate.
14. Do not claim the MVP translates unrestricted ISL conversation.
15. Every new feature needs an exit criterion or measurable reason.
