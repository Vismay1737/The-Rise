# COLD SIGHT — Security & Traceability Architecture

## 1. Authentication & Authorization
- Passwords hashed with `bcryptjs` (salt rounds >= 10/12); plaintext passwords are never stored.
- Stateless JWT (`HS256`) verified by `authenticateJwt`, paired with `requireRole(...)` and shipment/facility ownership checks (`shipmentAccess.js`, `marketplaceController.js`).
- IoT ingestion keys are stored as SHA-256 digests (`apiKeyHash`) and compared with `crypto.timingSafeEqual`.

## 2. Tamper-Evident Shipment Records (`cryptoRecordService.js`)
- Each `ShipmentEvent` serializes `eventData` via recursive key-sorted canonical JSON (`canonicalStringify`).
- `currentEventHash` is computed with SHA-256 over `previousEventHash`, `eventId`, `sequenceNumber`, `shipmentId`, `eventType`, `timestamp`, `actorId`, `actorRole`, `provenance`, and canonical `eventData`.
- `currentEventHash` is signed with **Ed25519** (`ED25519_PRIVATE_KEY_PEM`) and verified with `ED25519_PUBLIC_KEY_PEM`.
- `POST /api/shipments/:id/records/verify` detects `MODIFIED_RECORD`, `BROKEN_HASH_CHAIN`, `SEQUENCE_GAP`, and `INVALID_SIGNATURE`.

## 3. Trust Assumptions & Limitations
- Hash chaining and Ed25519 signatures make post-hoc database tampering **detectable**, not impossible.
- Compromising both the database and the backend Ed25519 private signing key would allow forging a new chain unless external hash anchors are stored independently.
- Cryptographic verification attests to record integrity after ingestion, not physical calibration of the underlying sensor.
