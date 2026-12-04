const jwt = require('jsonwebtoken');
const crypto = require('node:crypto');
const env = require('../config/env');
const { User } = require('../models/User');
const { IoTDevice } = require('../models/IoTDevice');
const AppError = require('../utils/AppError');

function signAccessToken(user) {
  if (!env.jwtSecret) {
    throw new AppError('JWT_SECRET is not configured', 500, 'CONFIG_ERROR');
  }
  return jwt.sign({ sub: String(user._id), role: user.role }, env.jwtSecret, {
    expiresIn: env.jwtExpiresIn
  });
}

async function authenticateJwt(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      return next(new AppError('Authentication token missing', 401, 'UNAUTHORIZED'));
    }
    const token = header.slice(7).trim();
    if (!env.jwtSecret) {
      return next(new AppError('JWT_SECRET is not configured', 500, 'CONFIG_ERROR'));
    }
    const decoded = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(decoded.sub);
    if (!user || !user.isActive) {
      return next(new AppError('Account is inactive or not found', 401, 'UNAUTHORIZED'));
    }
    req.user = user;
    return next();
  } catch (_err) {
    return next(new AppError('Invalid or expired authentication token', 401, 'INVALID_TOKEN'));
  }
}

function requireRole(...allowedRoles) {
  return (req, _res, next) => {
    if (!req.user) {
      return next(new AppError('Authentication required', 401, 'UNAUTHORIZED'));
    }
    if (!allowedRoles.includes(req.user.role)) {
      return next(
        new AppError(
          `Access denied for role '${req.user.role}'. Required: ${allowedRoles.join(', ')}`,
          403,
          'FORBIDDEN'
        )
      );
    }
    return next();
  };
}

function hashDeviceKey(rawKey) {
  return crypto.createHash('sha256').update(String(rawKey)).digest('hex');
}

async function authenticateDevice(req, _res, next) {
  try {
    const deviceId = req.headers['x-device-id'] || req.body?.deviceId;
    const deviceKey = req.headers['x-device-key'];
    if (!deviceId || !deviceKey) {
      return next(new AppError('Missing X-Device-Id or X-Device-Key', 401, 'DEVICE_UNAUTHORIZED'));
    }

    const device = await IoTDevice.findOne({ deviceId }).select('+apiKeyHash');
    if (!device) {
      return next(new AppError('Unknown IoT device', 401, 'DEVICE_UNAUTHORIZED'));
    }

    const providedHash = hashDeviceKey(deviceKey);
    const expectedBuf = Buffer.from(device.apiKeyHash, 'hex');
    const providedBuf = Buffer.from(providedHash, 'hex');
    if (
      expectedBuf.length !== providedBuf.length ||
      !crypto.timingSafeEqual(expectedBuf, providedBuf)
    ) {
      return next(new AppError('Invalid device API key', 401, 'DEVICE_UNAUTHORIZED'));
    }

    req.iotDevice = device;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  signAccessToken,
  authenticateJwt,
  requireRole,
  hashDeviceKey,
  authenticateDevice
};
