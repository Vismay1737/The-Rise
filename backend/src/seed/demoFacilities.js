const { ColdStorageFacility } = require('../models/ColdStorageFacility');

async function seedDemoFacilities(operatorUser) {
  const existing = await ColdStorageFacility.countDocuments({ isDemoData: true });
  if (existing > 0) {
    return ColdStorageFacility.find({ isDemoData: true });
  }

  return ColdStorageFacility.create([
    {
      operatorId: operatorUser._id,
      name: 'Mangaluru Port Precision Cold Hub (Demo)',
      location: { address: 'NH-66 Panambur Port Rd', city: 'Mangaluru', lat: 12.9365, lng: 74.8128 },
      supportedCommodities: ['Fresh Fish', 'Chilled Pasteurized Milk', 'Leafy Vegetables'],
      storageType: 'chilled',
      temperatureRange: { min: 0, max: 4 },
      totalCapacityMt: 85,
      availableCapacityMt: 48,
      rentalPricePerMtDay: 1400,
      currency: 'INR',
      isAvailable: true,
      isDemoData: true,
      contactInfo: { phone: '+91-824-000-0201', email: 'panambur@coldsight.demo' }
    },
    {
      operatorId: operatorUser._id,
      name: 'Udupi-Manipal Dairy & Agro Chill Vault (Demo)',
      location: { address: 'Indrali Industrial Estate', city: 'Udupi', lat: 13.3442, lng: 74.7651 },
      supportedCommodities: ['Chilled Pasteurized Milk', 'Tomato', 'Leafy Vegetables'],
      storageType: 'chilled',
      temperatureRange: { min: 1, max: 5 },
      totalCapacityMt: 60,
      availableCapacityMt: 34,
      rentalPricePerMtDay: 1150,
      currency: 'INR',
      isAvailable: true,
      isDemoData: true,
      contactInfo: { phone: '+91-820-000-0202', email: 'udupivault@coldsight.demo' }
    },
    {
      operatorId: operatorUser._id,
      name: 'Bantwal Controlled-Atmosphere Depot (Demo)',
      location: { address: 'BC Road Agro Corridor', city: 'Bantwal', lat: 12.8919, lng: 75.0352 },
      supportedCommodities: ['Tomato', 'Banana', 'Mango'],
      storageType: 'controlled_atmosphere',
      temperatureRange: { min: 10, max: 14 },
      totalCapacityMt: 110,
      availableCapacityMt: 72,
      rentalPricePerMtDay: 950,
      currency: 'INR',
      isAvailable: true,
      isDemoData: true,
      contactInfo: { phone: '+91-825-000-0203', email: 'bantwalca@coldsight.demo' }
    }
  ]);
}

module.exports = { seedDemoFacilities };
