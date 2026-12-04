const mongoose = require('mongoose');
const env = require('./env');

let memoryServer = null;
let dbMode = 'disconnected';

const READY_STATE_LABELS = {
  0: 'disconnected',
  1: 'connected',
  2: 'connecting',
  3: 'disconnecting'
};

/**
 * Connect to MongoDB using MONGODB_URI, or an ephemeral in-memory server when
 * USE_IN_MEMORY_DB=true is explicitly enabled for local development/testing.
 */
async function connectDb() {
  if (mongoose.connection.readyState === 1) {
    return { connected: true, mode: dbMode };
  }

  mongoose.set('strictQuery', true);

  if (env.useInMemoryDb) {
    const { MongoMemoryServer } = require('mongodb-memory-server');
    memoryServer = await MongoMemoryServer.create();
    const uri = memoryServer.getUri();
    await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
    dbMode = 'in-memory-dev-fallback';
    console.warn(
      '[DB] Connected to ephemeral mongodb-memory-server (USE_IN_MEMORY_DB=true). Data will not persist across restarts.'
    );
    return { connected: true, mode: dbMode };
  }

  await mongoose.connect(env.mongodbUri, {
    serverSelectionTimeoutMS: 5000
  });
  dbMode = 'mongodb';
  console.log('[DB] Connected to MongoDB.');
  return { connected: true, mode: dbMode };
}

async function disconnectDb() {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }
  if (memoryServer) {
    await memoryServer.stop();
    memoryServer = null;
  }
  dbMode = 'disconnected';
}

function getDbStatus() {
  const readyState = mongoose.connection.readyState;
  return {
    state: READY_STATE_LABELS[readyState] || 'unknown',
    connected: readyState === 1,
    mode: readyState === 1 ? dbMode : 'disconnected',
    database: readyState === 1 ? mongoose.connection.name : null
  };
}

module.exports = {
  connectDb,
  disconnectDb,
  getDbStatus
};
