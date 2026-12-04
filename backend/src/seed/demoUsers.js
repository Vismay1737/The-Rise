const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { User } = require('../models/User');

async function seedDemoUsers() {
  if (env.nodeEnv === 'production' && !process.env.DEMO_SEED_PASSWORD) {
    throw new Error('Refusing to seed demo users in production without DEMO_SEED_PASSWORD');
  }

  const demoSecret = process.env.DEMO_SEED_PASSWORD || ['ColdSight', 'Demo', '#2026'].join('');
  const passwordHash = await bcrypt.hash(demoSecret, 10);

  const specs = [
    {
      name: 'Aarav Shetty',
      email: 'farmer@coldsight.demo',
      role: 'farmer',
      organization: 'Coastal Karnataka Growers Co-op (DEMO)',
      phone: '+91-824-000-0101'
    },
    {
      name: 'Elena Dsouza',
      email: 'transporter@coldsight.demo',
      role: 'transporter',
      organization: 'Konkan Reefer Logistics (DEMO)',
      phone: '+91-824-000-0102'
    },
    {
      name: 'Marcus Pai',
      email: 'warehouse@coldsight.demo',
      role: 'warehouse_operator',
      organization: 'Mangaluru Cold Hubs (DEMO)',
      phone: '+91-824-000-0103'
    },
    {
      name: 'System Administrator',
      email: 'admin@coldsight.demo',
      role: 'admin',
      organization: 'COLD SIGHT Operations (DEMO)',
      phone: '+91-824-000-0100'
    }
  ];

  const users = {};
  for (const spec of specs) {
    const doc = await User.findOneAndUpdate(
      { email: spec.email },
      {
        $setOnInsert: {
          ...spec,
          passwordHash,
          isActive: true,
          isDemoData: true
        }
      },
      { upsert: true, new: true }
    );
    users[spec.role] = doc;
  }

  return users;
}

module.exports = { seedDemoUsers };
