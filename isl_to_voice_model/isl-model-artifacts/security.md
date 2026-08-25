# Security and Privacy

## MVP principle
Process camera data locally whenever possible.

## Data minimization
Store:
- anonymous signer ID
- necessary feature sequences
- dataset/version metadata

Avoid:
- names
- contact information
- unnecessary raw video
- unrelated camera frames

## Browser permissions
Request camera access only when the user starts the feature.

## Local files
Reference files are not a secure multi-user data store. Do not put private user recordings into the public web root.

## Future server
If a backend is introduced:
- use HTTPS
- authenticate dataset-management operations
- validate uploaded files
- separate raw media from derived features
- implement retention/deletion policies
- audit access
