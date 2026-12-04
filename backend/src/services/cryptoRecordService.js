const crypto = require('node:crypto');
const env = require('../config/env');
const { ShipmentEvent } = require('../models/ShipmentEvent');

let runtimeKeyPair = null;

function getKeyPair() {
  if (env.ed25519PrivateKeyPem && env.ed25519PublicKeyPem) {
    return {
      keyId: env.ed25519KeyId,
      privateKey: crypto.createPrivateKey(env.ed25519PrivateKeyPem),
      publicKey: crypto.createPublicKey(env.ed25519PublicKeyPem),
      ephemeral: false
    };
  }
  if (!runtimeKeyPair) {
    const generated = crypto.generateKeyPairSync('ed25519');
    runtimeKeyPair = {
      keyId: `${env.ed25519KeyId}-ephemeral`,
      privateKey: generated.privateKey,
      publicKey: generated.publicKey,
      ephemeral: true
    };
    if (env.nodeEnv !== 'test') {
      console.warn(
        '[Crypto] ED25519 keys not configured in env; generated ephemeral runtime Ed25519 keypair.'
      );
    }
  }
  return runtimeKeyPair;
}

function canonicalStringify(value) {
  if (value === null || value === undefined) return 'null';
  if (value instanceof Date) return JSON.stringify(value.toISOString());
  if (Array.isArray(value)) {
    return `[${value.map((item) => canonicalStringify(item)).join(',')}]`;
  }
  if (typeof value === 'object') {
    const keys = Object.keys(value).sort();
    const entries = keys
      .filter((k) => value[k] !== undefined)
      .map((k) => `${JSON.stringify(k)}:${canonicalStringify(value[k])}`);
    return `{${entries.join(',')}}`;
  }
  return JSON.stringify(value);
}

function computeEventHash({
  previousEventHash,
  eventId,
  sequenceNumber,
  shipmentId,
  eventType,
  timestamp,
  actorId,
  actorRole,
  provenance,
  eventData
}) {
  const tsIso = timestamp instanceof Date ? timestamp.toISOString() : new Date(timestamp).toISOString();
  const payload = [
    previousEventHash,
    eventId,
    String(sequenceNumber),
    String(shipmentId),
    eventType,
    tsIso,
    String(actorId),
    actorRole,
    provenance,
    canonicalStringify(eventData)
  ].join('|');

  return crypto.createHash('sha256').update(payload, 'utf8').digest('hex');
}

function signEventHash(hashHex, privateKey) {
  const sig = crypto.sign(null, Buffer.from(hashHex, 'hex'), privateKey);
  return sig.toString('base64');
}

function verifyEventSignature(hashHex, signatureBase64, publicKey) {
  try {
    return crypto.verify(
      null,
      Buffer.from(hashHex, 'hex'),
      publicKey,
      Buffer.from(signatureBase64, 'base64')
    );
  } catch {
    return false;
  }
}

/**
 * Append a hash-chained, Ed25519-signed ShipmentEvent with retry on sequence race.
 */
async function appendShipmentEvent({
  shipmentId,
  eventType,
  actorId = 'SYSTEM',
  actorRole = 'system',
  provenance = 'VERIFIED_SYSTEM',
  eventData = {},
  timestamp = new Date()
}) {
  const { keyId, privateKey } = getKeyPair();

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const latest = await ShipmentEvent.findOne({ shipmentId })
      .sort({ sequenceNumber: -1 })
      .lean();

    const sequenceNumber = latest ? latest.sequenceNumber + 1 : 1;
    const previousEventHash = latest ? latest.currentEventHash : 'GENESIS';
    const eventId = `EVT-${crypto.randomUUID()}`;

    const currentEventHash = computeEventHash({
      previousEventHash,
      eventId,
      sequenceNumber,
      shipmentId,
      eventType,
      timestamp,
      actorId,
      actorRole,
      provenance,
      eventData
    });

    const signature = signEventHash(currentEventHash, privateKey);

    try {
      return await ShipmentEvent.create({
        eventId,
        shipmentId,
        sequenceNumber,
        eventType,
        timestamp,
        actorId: String(actorId),
        actorRole,
        provenance,
        eventData,
        previousEventHash,
        currentEventHash,
        signature,
        signingKeyId: keyId
      });
    } catch (err) {
      if (err.code === 11000 && attempt < 2) {
        continue;
      }
      throw err;
    }
  }
  throw new Error('Failed to append ShipmentEvent due to concurrent sequence contention');
}

/**
 * Verify integrity of a shipment's hash chain and Ed25519 signatures.
 */
async function verifyShipmentChain(shipmentId) {
  const events = await ShipmentEvent.find({ shipmentId }).sort({ sequenceNumber: 1 }).lean();
  const { publicKey, keyId, ephemeral } = getKeyPair();

  let expectedPreviousHash = 'GENESIS';
  let expectedSequence = 1;
  let validCount = 0;
  let modifiedCount = 0;
  let brokenChainCount = 0;
  let invalidSignatureCount = 0;

  const results = events.map((evt) => {
    const issues = [];

    if (evt.sequenceNumber !== expectedSequence) {
      issues.push(`SEQUENCE_GAP (expected ${expectedSequence}, got ${evt.sequenceNumber})`);
      brokenChainCount += 1;
    }

    if (evt.previousEventHash !== expectedPreviousHash) {
      issues.push('BROKEN_HASH_CHAIN');
      brokenChainCount += 1;
    }

    const recomputedHash = computeEventHash({
      previousEventHash: evt.previousEventHash,
      eventId: evt.eventId,
      sequenceNumber: evt.sequenceNumber,
      shipmentId: evt.shipmentId,
      eventType: evt.eventType,
      timestamp: evt.timestamp,
      actorId: evt.actorId,
      actorRole: evt.actorRole,
      provenance: evt.provenance,
      eventData: evt.eventData
    });

    if (recomputedHash !== evt.currentEventHash) {
      issues.push('MODIFIED_RECORD');
      modifiedCount += 1;
    }

    const sigValid = verifyEventSignature(evt.currentEventHash, evt.signature, publicKey);
    if (!sigValid) {
      issues.push('INVALID_SIGNATURE');
      invalidSignatureCount += 1;
    }

    const status = issues.length === 0 ? 'VALID' : issues[0];
    if (issues.length === 0) {
      validCount += 1;
    }

    expectedPreviousHash = evt.currentEventHash;
    expectedSequence = evt.sequenceNumber + 1;

    return {
      eventId: evt.eventId,
      sequenceNumber: evt.sequenceNumber,
      eventType: evt.eventType,
      timestamp: evt.timestamp,
      provenance: evt.provenance,
      status,
      issues,
      currentEventHash: evt.currentEventHash,
      previousEventHash: evt.previousEventHash,
      signingKeyId: evt.signingKeyId
    };
  });

  const isChainIntact =
    events.length > 0 && modifiedCount === 0 && brokenChainCount === 0 && invalidSignatureCount === 0;

  return {
    shipmentId: String(shipmentId),
    totalEvents: events.length,
    validCount,
    modifiedCount,
    brokenChainCount,
    invalidSignatureCount,
    isChainIntact,
    verificationKeyId: keyId,
    usingEphemeralKey: ephemeral,
    records: results,
    trustAssumptions: [
      'SHA-256 hash chaining and Ed25519 signatures make post-hoc database modification detectable, not physically impossible.',
      'Verification relies on integrity of the private Ed25519 signing key and truthful edge sensor inputs.',
      'Simulated sensor readings and external weather estimates remain explicitly labelled and are not elevated to verified physical measurements by signing.'
    ]
  };
}

module.exports = {
  canonicalStringify,
  computeEventHash,
  appendShipmentEvent,
  verifyShipmentChain,
  getKeyPair
};
