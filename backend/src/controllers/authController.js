const bcrypt = require('bcryptjs');
const { User } = require('../models/User');
const { signAccessToken } = require('../middleware/auth');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

async function register(req, res, next) {
  try {
    const { name, email, password, role, organization, phone } = req.body;
    const existing = await User.findOne({ email });
    if (existing) {
      return next(new AppError('An account with this email already exists', 409, 'EMAIL_IN_USE'));
    }

    const passwordHash = await bcrypt.hash(password, 12);
    const user = await User.create({
      name,
      email,
      passwordHash,
      role,
      organization,
      phone,
      lastLoginAt: new Date()
    });

    const token = signAccessToken(user);
    await recordAudit({
      req,
      actor: user,
      action: 'USER_REGISTERED',
      resourceType: 'User',
      resourceId: user._id,
      statusCode: 201
    });

    return res.status(201).json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON()
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { email, password } = req.body;
    const user = await User.findOne({ email }).select('+passwordHash');
    if (!user || !user.isActive) {
      return next(new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS'));
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      return next(new AppError('Invalid email or password', 401, 'INVALID_CREDENTIALS'));
    }

    user.lastLoginAt = new Date();
    await user.save();

    const token = signAccessToken(user);
    await recordAudit({
      req,
      actor: user,
      action: 'USER_LOGIN',
      resourceType: 'User',
      resourceId: user._id,
      statusCode: 200
    });

    return res.json({
      success: true,
      data: {
        token,
        user: user.toSafeJSON()
      }
    });
  } catch (err) {
    return next(err);
  }
}

async function logout(req, res) {
  await recordAudit({
    req,
    actor: req.user,
    action: 'USER_LOGOUT',
    resourceType: 'User',
    resourceId: req.user?._id,
    statusCode: 200
  });
  return res.json({ success: true, message: 'Logged out successfully' });
}

async function getMe(req, res) {
  return res.json({
    success: true,
    data: { user: req.user.toSafeJSON() }
  });
}

async function updateProfile(req, res, next) {
  try {
    const allowed = ['name', 'organization', 'phone'];
    for (const key of allowed) {
      if (req.body[key] !== undefined) {
        req.user[key] = req.body[key];
      }
    }
    await req.user.save();
    await recordAudit({
      req,
      actor: req.user,
      action: 'PROFILE_UPDATED',
      resourceType: 'User',
      resourceId: req.user._id
    });
    return res.json({
      success: true,
      data: { user: req.user.toSafeJSON() }
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  register,
  login,
  logout,
  getMe,
  updateProfile
};
