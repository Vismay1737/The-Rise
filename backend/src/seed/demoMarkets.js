const DEMO_MARKET_PRICES = [
  {
    commodity: 'Tomato',
    unit: 'kg',
    currency: 'INR',
    minPrice: 18,
    maxPrice: 30,
    currentIllustrativePrice: 25,
    previousIllustrativePrice: 27,
    suggestedRecoveryDiscountPct: 16,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  },
  {
    commodity: 'Banana',
    unit: 'kg',
    currency: 'INR',
    minPrice: 25,
    maxPrice: 45,
    currentIllustrativePrice: 36,
    previousIllustrativePrice: 34,
    suggestedRecoveryDiscountPct: 14,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  },
  {
    commodity: 'Mango',
    unit: 'kg',
    currency: 'INR',
    minPrice: 35,
    maxPrice: 80,
    currentIllustrativePrice: 58,
    previousIllustrativePrice: 64,
    suggestedRecoveryDiscountPct: 22,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  },
  {
    commodity: 'Leafy Vegetables',
    unit: 'kg',
    currency: 'INR',
    minPrice: 15,
    maxPrice: 35,
    currentIllustrativePrice: 24,
    previousIllustrativePrice: 28,
    suggestedRecoveryDiscountPct: 25,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  },
  {
    commodity: 'Fresh Fish',
    unit: 'kg',
    currency: 'INR',
    minPrice: 120,
    maxPrice: 250,
    currentIllustrativePrice: 185,
    previousIllustrativePrice: 205,
    suggestedRecoveryDiscountPct: 30,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  },
  {
    commodity: 'Chilled Pasteurized Milk',
    unit: 'litres',
    currency: 'INR',
    minPrice: 38,
    maxPrice: 56,
    currentIllustrativePrice: 48,
    previousIllustrativePrice: 48,
    suggestedRecoveryDiscountPct: 12,
    isDemoData: true,
    disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
  }
];

function getIllustrativePriceInfo(commodityName) {
  return (
    DEMO_MARKET_PRICES.find(
      (p) => p.commodity.toLowerCase() === String(commodityName || '').toLowerCase()
    ) || {
      commodity: commodityName,
      unit: 'kg',
      currency: 'INR',
      minPrice: 20,
      maxPrice: 40,
      currentIllustrativePrice: 30,
      previousIllustrativePrice: 32,
      suggestedRecoveryDiscountPct: 15,
      isDemoData: true,
      disclaimer: 'ILLUSTRATIVE MARKET PRICE — synthetic demonstration range, not a live quotation.'
    }
  );
}

module.exports = {
  DEMO_MARKET_PRICES,
  getIllustrativePriceInfo
};
