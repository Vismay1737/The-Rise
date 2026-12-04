const env = require('./src/config/env');
const { connectDb, disconnectDb } = require('./src/config/db');
const createApp = require('./src/app');
const { seedDemoData } = require('./src/seed/demoSeeder');
const { startDemoSimulation, stopDemoSimulation } = require('./src/services/demoSimulationService');

async function startServer() {
  try {
    await connectDb();
    if (process.env.SEED_DEMO_ON_START !== 'false') {
      const seedInfo = await seedDemoData();
      if (seedInfo.seeded) {
        console.log('[Seed] Loaded demonstration shipments (5 stable/recovered + 2 risk examples) and Cold Storage facilities.');
      }
    }
    if (process.env.AUTO_START_DEMO_SIM !== 'false') {
      startDemoSimulation(Number(process.env.DEMO_SIM_SPEED) || 1);
      console.log('[DemoSim] Natural live telemetry & GPS simulation started automatically.');
    }
  } catch (err) {
    console.error(`[DB] Initial MongoDB startup failed: ${err.message}`);
    console.error(
      '[DB] Ensure MongoDB is running (e.g., docker compose up -d mongodb) or set USE_IN_MEMORY_DB=true for ephemeral local dev.'
    );
    process.exit(1);
  }

  const app = createApp();
  const server = app.listen(env.port, () => {
    console.log(`[API] COLD SIGHT backend listening on http://127.0.0.1:${env.port}`);
  });

  const shutdown = async (signal) => {
    console.log(`\n[API] Received ${signal}, shutting down gracefully...`);
    stopDemoSimulation();
    server.close(async () => {
      await disconnectDb();
      process.exit(0);
    });
  };

  process.on('SIGINT', () => shutdown('SIGINT'));
  process.on('SIGTERM', () => shutdown('SIGTERM'));
}

startServer();
