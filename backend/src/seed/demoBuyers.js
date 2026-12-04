const { DemoBuyer } = require('../models/DemoBuyer');

const DEMO_BUYERS_DATA = [
  {
    buyerName: 'Green Basket Wholesale (Demo)',
    category: 'VEGETABLE_WHOLESALER',
    acceptedCommodities: ['Tomato', 'Banana', 'Leafy Vegetables'],
    city: 'Mangaluru',
    latitude: 12.901,
    longitude: 74.852,
    availableCapacityKg: 1200,
    illustrativePricePerKg: 23,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Mangalore Produce Hub (Demo)',
    category: 'VEGETABLE_WHOLESALER',
    acceptedCommodities: ['Tomato', 'Leafy Vegetables', 'Mango'],
    city: 'Mangaluru',
    latitude: 12.918,
    longitude: 74.861,
    availableCapacityKg: 950,
    illustrativePricePerKg: 24,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Coastal Fresh Traders (Demo)',
    category: 'RETAIL_DISTRIBUTOR',
    acceptedCommodities: ['Tomato', 'Banana', 'Mango', 'Leafy Vegetables'],
    city: 'Udupi',
    latitude: 13.341,
    longitude: 74.744,
    availableCapacityKg: 1100,
    illustrativePricePerKg: 49,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Sunrise Fruit Traders (Demo)',
    category: 'FRUIT_WHOLESALER',
    acceptedCommodities: ['Mango', 'Banana', 'Tomato'],
    city: 'Mangaluru',
    latitude: 12.885,
    longitude: 74.842,
    availableCapacityKg: 1400,
    illustrativePricePerKg: 54,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Manipal Orchard Collective (Demo)',
    category: 'FRUIT_WHOLESALER',
    acceptedCommodities: ['Mango', 'Banana'],
    city: 'Manipal',
    latitude: 13.353,
    longitude: 74.787,
    availableCapacityKg: 900,
    illustrativePricePerKg: 51,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Blue Ocean Seafood Supply (Demo)',
    category: 'FISH_MARKET',
    acceptedCommodities: ['Fresh Fish'],
    city: 'Mangaluru',
    latitude: 12.861,
    longitude: 74.835,
    availableCapacityKg: 600,
    illustrativePricePerKg: 148,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Malpe Harbor Fish Exchange (Demo)',
    category: 'FISH_MARKET',
    acceptedCommodities: ['Fresh Fish'],
    city: 'Udupi',
    latitude: 13.351,
    longitude: 74.702,
    availableCapacityKg: 850,
    illustrativePricePerKg: 155,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Arabian Sea Seafood Processing (Demo)',
    category: 'SEAFOOD_PROCESSING_UNIT',
    acceptedCommodities: ['Fresh Fish'],
    city: 'Kundapura',
    latitude: 13.619,
    longitude: 74.691,
    availableCapacityKg: 1800,
    illustrativePricePerKg: 142,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Karavali Marine Freeze Works (Demo)',
    category: 'SEAFOOD_PROCESSING_UNIT',
    acceptedCommodities: ['Fresh Fish'],
    city: 'Mangaluru',
    latitude: 12.927,
    longitude: 74.812,
    availableCapacityKg: 240,
    illustrativePricePerKg: 162,
    marketStatus: 'DEMO_LIMITED',
    isDemoData: true
  },
  {
    buyerName: 'Nethravathi Dairy Collection Centre (Demo)',
    category: 'DAIRY_COLLECTION_CENTRE',
    acceptedCommodities: ['Chilled Pasteurized Milk'],
    city: 'Bantwal',
    latitude: 12.893,
    longitude: 75.033,
    availableCapacityKg: 2000,
    illustrativePricePerKg: 44,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Udupi Milk Union Chilling Point (Demo)',
    category: 'DAIRY_COLLECTION_CENTRE',
    acceptedCommodities: ['Chilled Pasteurized Milk'],
    city: 'Udupi',
    latitude: 13.338,
    longitude: 74.756,
    availableCapacityKg: 1500,
    illustrativePricePerKg: 46,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Western Coast Food Processing (Demo)',
    category: 'FOOD_PROCESSING_FACILITY',
    acceptedCommodities: ['Mango', 'Tomato', 'Banana'],
    city: 'Puttur',
    latitude: 12.762,
    longitude: 75.204,
    availableCapacityKg: 2500,
    illustrativePricePerKg: 46,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Canara Pulp & Puree Works (Demo)',
    category: 'FOOD_PROCESSING_FACILITY',
    acceptedCommodities: ['Mango', 'Tomato'],
    city: 'Bantwal',
    latitude: 12.898,
    longitude: 75.025,
    availableCapacityKg: 1600,
    illustrativePricePerKg: 48,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Kudla Kitchens Hospitality Group (Demo)',
    category: 'RESTAURANT',
    acceptedCommodities: ['Leafy Vegetables', 'Tomato', 'Fresh Fish'],
    city: 'Mangaluru',
    latitude: 12.896,
    longitude: 74.849,
    availableCapacityKg: 350,
    illustrativePricePerKg: 29,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'Manipal Campus Dining Co-op (Demo)',
    category: 'RESTAURANT',
    acceptedCommodities: ['Leafy Vegetables', 'Tomato', 'Banana', 'Chilled Pasteurized Milk'],
    city: 'Manipal',
    latitude: 13.356,
    longitude: 74.791,
    availableCapacityKg: 500,
    illustrativePricePerKg: 27,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  },
  {
    buyerName: 'FreshRoute Distributors (Demo)',
    category: 'RETAIL_DISTRIBUTOR',
    acceptedCommodities: ['Tomato', 'Banana', 'Mango', 'Leafy Vegetables', 'Chilled Pasteurized Milk'],
    city: 'Puttur',
    latitude: 12.768,
    longitude: 75.196,
    availableCapacityKg: 1300,
    illustrativePricePerKg: 42,
    marketStatus: 'DEMO_AVAILABLE',
    isDemoData: true
  }
];

async function seedDemoBuyers() {
  const existing = await DemoBuyer.countDocuments({ isDemoData: true });
  if (existing >= DEMO_BUYERS_DATA.length) {
    return DemoBuyer.find({ isDemoData: true });
  }
  await DemoBuyer.deleteMany({ isDemoData: true });
  return DemoBuyer.insertMany(DEMO_BUYERS_DATA);
}

module.exports = {
  DEMO_BUYERS_DATA,
  seedDemoBuyers
};
