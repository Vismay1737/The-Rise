const { z } = require('zod');
const { ColdStorageFacility, STORAGE_TYPES } = require('../models/ColdStorageFacility');
const { StorageRequest } = require('../models/StorageRequest');
const { Shipment } = require('../models/Shipment');
const { appendShipmentEvent } = require('../services/cryptoRecordService');
const { recordAudit } = require('../services/auditService');
const AppError = require('../utils/AppError');

const createFacilitySchema = z.object({
  name: z.string().trim().min(2).max(120),
  location: z.object({
    address: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(80),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180)
  }),
  supportedCommodities: z.array(z.string().trim().min(1)).min(1),
  storageType: z.enum(STORAGE_TYPES).default('chilled'),
  temperatureRange: z.object({
    min: z.number(),
    max: z.number()
  }),
  totalCapacityMt: z.number().positive(),
  availableCapacityMt: z.number().min(0),
  rentalPricePerMtDay: z.number().min(0),
  currency: z.string().max(10).default('USD'),
  isAvailable: z.boolean().default(true),
  contactInfo: z
    .object({
      phone: z.string().max(40).default(''),
      email: z.string().max(100).default('')
    })
    .optional()
});

const updateFacilitySchema = createFacilitySchema.partial();

const createRequestSchema = z.object({
  shipmentId: z.string().optional().nullable(),
  commodityName: z.string().trim().min(2).max(80),
  requestedCapacityMt: z.number().positive(),
  startDate: z.string().datetime({ offset: true }).or(z.date()),
  durationDays: z.number().int().positive().max(365),
  notes: z.string().max(500).optional().default('')
});

const updateRequestSchema = z.object({
  status: z.enum(['approved', 'rejected', 'cancelled']),
  operatorResponse: z.string().max(500).optional().default('')
});

async function listFacilities(req, res, next) {
  try {
    const filter = {};
    if (req.query.city) filter['location.city'] = new RegExp(req.query.city, 'i');
    if (req.query.commodity) filter.supportedCommodities = new RegExp(req.query.commodity, 'i');
    if (req.query.minCapacity) filter.availableCapacityMt = { $gte: Number(req.query.minCapacity) };
    if (req.query.availableOnly === 'true') filter.isAvailable = true;

    const facilities = await ColdStorageFacility.find(filter)
      .populate('operatorId', 'name email organization phone')
      .sort({ createdAt: -1 });
    return res.json({ success: true, data: facilities });
  } catch (err) {
    return next(err);
  }
}

async function createFacility(req, res, next) {
  try {
    if (req.body.availableCapacityMt > req.body.totalCapacityMt) {
      return next(
        new AppError('Available capacity cannot exceed total capacity', 400, 'INVALID_CAPACITY')
      );
    }

    const facility = await ColdStorageFacility.create({
      ...req.body,
      operatorId: req.user._id
    });

    await recordAudit({
      req,
      actor: req.user,
      action: 'FACILITY_CREATED',
      resourceType: 'ColdStorageFacility',
      resourceId: facility._id,
      statusCode: 201
    });

    return res.status(201).json({ success: true, data: facility });
  } catch (err) {
    return next(err);
  }
}

async function getFacility(req, res, next) {
  try {
    const facility = await ColdStorageFacility.findById(req.params.id).populate(
      'operatorId',
      'name email organization phone'
    );
    if (!facility) return next(new AppError('Facility not found', 404, 'FACILITY_NOT_FOUND'));
    return res.json({ success: true, data: facility });
  } catch (err) {
    return next(err);
  }
}

async function updateFacility(req, res, next) {
  try {
    const facility = await ColdStorageFacility.findById(req.params.id);
    if (!facility) return next(new AppError('Facility not found', 404, 'FACILITY_NOT_FOUND'));

    if (req.user.role !== 'admin' && String(facility.operatorId) !== String(req.user._id)) {
      return next(new AppError('You can only manage your own cold-storage facilities', 403, 'FORBIDDEN'));
    }

    Object.assign(facility, req.body);
    if (facility.availableCapacityMt > facility.totalCapacityMt) {
      return next(
        new AppError('Available capacity cannot exceed total capacity', 400, 'INVALID_CAPACITY')
      );
    }
    await facility.save();
    return res.json({ success: true, data: facility });
  } catch (err) {
    return next(err);
  }
}

async function createStorageRequest(req, res, next) {
  try {
    const facility = await ColdStorageFacility.findById(req.params.id);
    if (!facility) return next(new AppError('Facility not found', 404, 'FACILITY_NOT_FOUND'));

    if (!facility.isAvailable || facility.availableCapacityMt < req.body.requestedCapacityMt) {
      return next(
        new AppError(
          `Insufficient available capacity (${facility.availableCapacityMt} MT available)`,
          400,
          'INSUFFICIENT_CAPACITY'
        )
      );
    }

    const requestDoc = await StorageRequest.create({
      facilityId: facility._id,
      farmerId: req.user._id,
      shipmentId: req.body.shipmentId || null,
      commodityName: req.body.commodityName,
      requestedCapacityMt: req.body.requestedCapacityMt,
      startDate: new Date(req.body.startDate),
      durationDays: req.body.durationDays,
      notes: req.body.notes || ''
    });

    await recordAudit({
      req,
      actor: req.user,
      action: 'STORAGE_REQUEST_CREATED',
      resourceType: 'StorageRequest',
      resourceId: requestDoc._id,
      statusCode: 201
    });

    return res.status(201).json({ success: true, data: requestDoc });
  } catch (err) {
    return next(err);
  }
}

async function listStorageRequests(req, res, next) {
  try {
    let filter = {};
    if (req.user.role === 'farmer') {
      filter = { farmerId: req.user._id };
    } else if (req.user.role === 'warehouse_operator') {
      const facilityIds = await ColdStorageFacility.find({ operatorId: req.user._id }).distinct('_id');
      filter = { facilityId: { $in: facilityIds } };
    }

    const requests = await StorageRequest.find(filter)
      .populate('facilityId', 'name location availableCapacityMt rentalPricePerMtDay')
      .populate('farmerId', 'name email organization')
      .populate('shipmentId', 'shipmentCode commodityName')
      .sort({ createdAt: -1 });
    return res.json({ success: true, data: requests });
  } catch (err) {
    return next(err);
  }
}

async function updateStorageRequestStatus(req, res, next) {
  try {
    const reqDoc = await StorageRequest.findById(req.params.requestId);
    if (!reqDoc) return next(new AppError('Storage request not found', 404, 'REQUEST_NOT_FOUND'));

    const facility = await ColdStorageFacility.findById(reqDoc.facilityId);
    if (!facility) return next(new AppError('Facility not found', 404, 'FACILITY_NOT_FOUND'));

    const isFarmerOwner = String(reqDoc.farmerId) === String(req.user._id);
    const isOperatorOwner = String(facility.operatorId) === String(req.user._id);

    if (req.body.status === 'cancelled') {
      if (!isFarmerOwner && req.user.role !== 'admin') {
        return next(new AppError('Only the requesting farmer or admin can cancel', 403, 'FORBIDDEN'));
      }
    } else if (!isOperatorOwner && req.user.role !== 'admin') {
      return next(new AppError('Only the facility operator or admin can approve/reject', 403, 'FORBIDDEN'));
    }

    if (reqDoc.status !== 'pending') {
      return next(new AppError(`Request already ${reqDoc.status}`, 400, 'INVALID_TRANSITION'));
    }

    if (req.body.status === 'approved') {
      if (facility.availableCapacityMt < reqDoc.requestedCapacityMt) {
        return next(new AppError('Not enough available capacity to approve', 400, 'INSUFFICIENT_CAPACITY'));
      }
      facility.availableCapacityMt = Number(
        (facility.availableCapacityMt - reqDoc.requestedCapacityMt).toFixed(2)
      );
      if (facility.availableCapacityMt <= 0) facility.isAvailable = false;
      await facility.save();

      if (reqDoc.shipmentId) {
        const shipment = await Shipment.findById(reqDoc.shipmentId);
        if (shipment) {
          shipment.status = 'at_storage';
          await shipment.save();
          await appendShipmentEvent({
            shipmentId: shipment._id,
            eventType: 'COLD_STORAGE_ALLOCATED',
            actorId: String(req.user._id),
            actorRole: req.user.role,
            provenance: 'VERIFIED_SYSTEM',
            eventData: {
              facilityName: facility.name,
              capacityMt: reqDoc.requestedCapacityMt,
              durationDays: reqDoc.durationDays
            }
          });
        }
      }
    }

    reqDoc.status = req.body.status;
    reqDoc.operatorResponse = req.body.operatorResponse || '';
    await reqDoc.save();

    return res.json({ success: true, data: reqDoc });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  createFacilitySchema,
  updateFacilitySchema,
  createRequestSchema,
  updateRequestSchema,
  listFacilities,
  createFacility,
  getFacility,
  updateFacility,
  createStorageRequest,
  listStorageRequests,
  updateStorageRequestStatus
};
