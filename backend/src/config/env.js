const path = require('node:path');
const dotenv = require('dotenv');

dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const parseCorsOrigins = (raw) => {
  if (!raw) return ['http://localhost:3000', 'http://127.0.0.1:3000'];
  return raw
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);
};

const normalizePem = (raw) => (raw ? raw.replace(/\\n/g, '\n').trim() : '');

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: Number(process.env.PORT || 5000),
  corsOrigins: parseCorsOrigins(process.env.CORS_ORIGIN),
  mongodbUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/cold_sight',
  useInMemoryDb: process.env.USE_IN_MEMORY_DB === 'true',
  jwtSecret: process.env.JWT_SECRET || (process.env.NODE_ENV === 'test' ? 'test-jwt-secret-key-min-32-characters-long' : ''),
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '24h',
  aiServiceUrl: (process.env.AI_SERVICE_URL || 'http://127.0.0.1:8000').replace(/\/+$/, ''),
  aiServiceKey: process.env.AI_SERVICE_KEY || '',
  ed25519KeyId: process.env.ED25519_KEY_ID || 'cold-sight-dev-key-1',
  ed25519PrivateKeyPem: normalizePem(process.env.ED25519_PRIVATE_KEY_PEM),
  ed25519PublicKeyPem: normalizePem(process.env.ED25519_PUBLIC_KEY_PEM),
  weatherApiBaseUrl: process.env.WEATHER_API_BASE_URL || 'https://api.open-meteo.com/v1/forecast',
  weatherFallbackMode: process.env.WEATHER_FALLBACK_MODE !== 'false'
};

module.exports = env;
