# Architecture Decision Record

## ADR-001: HTML/CSS/JS frontend
Decision: use standard web technologies.

Reason:
- simplest MVP
- browser camera support
- easy debugging

## ADR-002: No database initially
Decision: use local JSON files.

Reason:
- tiny initial dataset
- simpler iteration
- no deployment overhead

Revisit when:
- multiple contributors need shared dataset access
- dataset versions become difficult to manage
- annotations/evaluation results need querying

## ADR-003: Pattern matching before neural training
Decision: use normalized landmark sequences + DTW initially.

Reason:
- validates the core hypothesis
- explainable failures
- low training cost
- no large dataset required

Revisit when:
- continuous signing accuracy plateaus
- reference corpus becomes large
- measurable benefit from learned temporal representation is demonstrated

## ADR-004: TTS is separate
Decision: browser speech synthesis.

Reason:
- existing capability
- not an ML research problem for this project
