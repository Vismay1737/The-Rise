const env = require('../config/env');
const AppError = require('../utils/AppError');

/**
 * Call an endpoint on the Python FastAPI AI service with service-key auth and timeout.
 * @param {string} endpointPath
 * @param {RequestInit} [options]
 */
async function callAiService(endpointPath, options = {}) {
  const url = `${env.aiServiceUrl}${endpointPath}`;
  const headers = {
    'Content-Type': 'application/json',
    ...(env.aiServiceKey ? { 'X-Service-Key': env.aiServiceKey } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(url, {
    ...options,
    headers,
    signal: options.signal || AbortSignal.timeout(4000)
  });

  const body = await response.json().catch(() => null);
  if (!response.ok) {
    throw new AppError(
      body?.detail || `AI service returned HTTP ${response.status}`,
      502,
      'AI_SERVICE_ERROR'
    );
  }
  return body;
}

async function checkAiHealth() {
  const startedAt = Date.now();
  try {
    const data = await callAiService('/health', { method: 'GET' });
    return {
      reachable: true,
      latencyMs: Date.now() - startedAt,
      details: data
    };
  } catch (err) {
    return {
      reachable: false,
      latencyMs: Date.now() - startedAt,
      error: err.message
    };
  }
}

module.exports = {
  callAiService,
  checkAiHealth
};
