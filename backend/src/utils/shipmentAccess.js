const AppError = require('../utils/AppError');

function extractId(ref) {
  if (!ref) return '';
  return String(ref._id || ref);
}

function canAccessShipment(user, shipment) {
  if (!user || !shipment) return false;
  if (user.role === 'admin' || user.role === 'warehouse_operator') return true;
  if (user.role === 'farmer') return extractId(shipment.farmerId) === String(user._id);
  if (user.role === 'transporter') return extractId(shipment.transporterId) === String(user._id);
  return false;
}

function assertShipmentAccess(user, shipment) {
  if (!canAccessShipment(user, shipment)) {
    throw new AppError('You do not have access to this shipment', 403, 'FORBIDDEN');
  }
}

module.exports = {
  canAccessShipment,
  assertShipmentAccess
};
