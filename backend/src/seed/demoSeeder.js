const { Shipment } = require('../models/Shipment');
const { ensureDefaultCommodities } = require('./defaultCommodities');
const { seedDemoUsers } = require('./demoUsers');
const { seedDemoBuyers } = require('./demoBuyers');
const { seedDemoFacilities } = require('./demoFacilities');
const { seedDemoShipments } = require('./demoShipments');
const { seedDemoOffers } = require('./demoOffers');

async function seedDemoData() {
  await ensureDefaultCommodities();

  const existingDemoShipments = await Shipment.countDocuments({ isDemoData: true });
  if (existingDemoShipments > 0) {
    return { seeded: false, reason: 'Demo environment already seeded' };
  }

  const users = await seedDemoUsers();
  const buyers = await seedDemoBuyers();
  const facilities = await seedDemoFacilities(users.warehouse_operator);
  const { shipmentsByCode, demoDeviceKey } = await seedDemoShipments({ users, facilities });
  const offers = await seedDemoOffers({ shipmentsByCode, buyers, farmer: users.farmer });

  return {
    seeded: true,
    shipments: Object.keys(shipmentsByCode).length,
    buyers: buyers.length,
    facilities: facilities.length,
    offers: offers.length,
    demoDeviceKey
  };
}

module.exports = {
  seedDemoData
};
