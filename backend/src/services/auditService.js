const { AuditLog } = require('../models/AuditLog');

async function recordAudit({ req, actor, action, resourceType, resourceId = '', statusCode = 200, details = {} }) {
  try {
    await AuditLog.create({
      actorId: actor?._id || null,
      actorRole: actor?.role || 'system',
      action,
      resourceType,
      resourceId: String(resourceId || ''),
      ipAddress: req?.ip || '',
      userAgent: req?.get?.('user-agent') || '',
      statusCode,
      details
    });
  } catch (err) {
    console.error('[Audit] Failed to persist audit log:', err.message);
  }
}

module.exports = {
  recordAudit
};
