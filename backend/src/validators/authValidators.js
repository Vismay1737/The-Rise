const { z } = require('zod');
const { USER_ROLES } = require('../models/User');

const registerSchema = z.object({
  name: z.string().trim().min(2).max(100),
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(8).max(128),
  role: z.enum(['farmer', 'transporter', 'warehouse_operator']).optional().default('farmer'),
  organization: z.string().trim().max(120).optional().default(''),
  phone: z.string().trim().max(30).optional().default('')
});

const loginSchema = z.object({
  email: z.string().trim().email().toLowerCase(),
  password: z.string().min(1)
});

const updateProfileSchema = z.object({
  name: z.string().trim().min(2).max(100).optional(),
  organization: z.string().trim().max(120).optional(),
  phone: z.string().trim().max(30).optional()
});

const adminRoleSchema = z.object({
  role: z.enum(USER_ROLES)
});

const adminStatusSchema = z.object({
  isActive: z.boolean()
});

module.exports = {
  registerSchema,
  loginSchema,
  updateProfileSchema,
  adminRoleSchema,
  adminStatusSchema
};
