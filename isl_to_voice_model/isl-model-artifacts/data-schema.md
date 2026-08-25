# Local Dataset Schema

## Directory

```text
data/
  signs/
    hello/
      metadata.json
      examples/
        signer_001_example_001.json
        signer_002_example_001.json
```

## metadata.json

```json
{
  "sign_id": "HELLO",
  "display_name": "Hello",
  "language": "ISL",
  "version": 1,
  "notes": "",
  "examples": 2
}
```

## example JSON

```json
{
  "schema_version": 1,
  "sign_id": "HELLO",
  "signer_id": "signer_001",
  "recorded_at": "2026-01-01T00:00:00Z",
  "fps": 30,
  "features": [
    {
      "t": 0.0,
      "hands": [],
      "pose": [],
      "face": []
    }
  ]
}
```

### Privacy
`signer_id` must be anonymous. Do not store names, phone numbers, addresses, or raw video in the reference dataset unless there is a documented reason and consent.

### Important
The schema is a starting point. Do not fabricate landmark values. The recording tool must generate them.
