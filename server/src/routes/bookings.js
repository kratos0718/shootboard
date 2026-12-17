import { Router } from 'express';
import { Booking } from '../models/Booking.js';
import { validate } from '../middleware/validate.js';
import {
  bookingCreateSchema,
  bookingQuerySchema,
  bookingUpdateSchema,
  idParamSchema,
  statusChangeSchema,
} from '../validators/schemas.js';
import { BLOCKING_STATUSES, LOCKED_STATUSES, canMove, deliveryDueDate, nextStatuses } from '../lib/rules.js';
import { formatDay, parseDay, today } from '../lib/dates.js';
import { HttpError } from '../lib/httpError.js';
import { assertCrewAvailable, assertNoClash } from '../services/bookingChecks.js';

const router = Router();
const crewFields = { path: 'crew', select: 'name role active' };

// Search text is used inside a regular expression, so special characters are escaped.
function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

async function findBookingOr404(id) {
  const booking = await Booking.findById(id);
  if (!booking) throw new HttpError(404, 'Booking not found');
  return booking;
}

// GET /api/bookings?status=&eventType=&from=&to=&q=&page=&limit=
router.get('/', validate(bookingQuerySchema, 'query'), async (req, res) => {
  const { status, eventType, from, to, q, when, page, limit } = req.valid.query;

  const filter = {};
  if (status) filter.status = status;
  if (eventType) filter.eventType = eventType;
  if (from || to || when !== 'all') filter.eventDate = {};
  if (from) filter.eventDate.$gte = parseDay(from);
  if (to) filter.eventDate.$lte = parseDay(to);
  if (when === 'upcoming') {
    const lowerBound = today();
    if (!filter.eventDate.$gte || filter.eventDate.$gte < lowerBound) filter.eventDate.$gte = lowerBound;
  }
  if (when === 'past') {
    const upperBound = today();
    if (!filter.eventDate.$lte || filter.eventDate.$lte >= upperBound) {
      delete filter.eventDate.$lte;
      filter.eventDate.$lt = upperBound;
    }
  }
  if (q) {
    const pattern = new RegExp(escapeRegex(q), 'i');
    filter.$or = [{ clientName: pattern }, { venue: pattern }, { clientPhone: pattern }];
  }

  const sort = when === 'past' ? { eventDate: -1, createdAt: -1 } : { eventDate: 1, createdAt: 1 };

  const [items, total] = await Promise.all([
    Booking.find(filter)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit)
      .populate(crewFields),
    Booking.countDocuments(filter),
  ]);

  res.json({ items, page, limit, total, pages: Math.max(1, Math.ceil(total / limit)) });
});

// POST /api/bookings: every new booking starts as an enquiry.
router.post('/', validate(bookingCreateSchema), async (req, res) => {
  const body = req.valid.body;
  await assertCrewAvailable(body.crew);

  const eventDate = parseDay(body.eventDate);
  const booking = await Booking.create({
    ...body,
    eventDate,
    deliveryDue: deliveryDueDate(body.eventType, eventDate),
    status: 'enquiry',
    history: [{ from: null, to: 'enquiry', by: req.user.id }],
    createdBy: req.user.id,
  });

  await booking.populate(crewFields);
  res.status(201).json(booking);
});

router.get('/:id', validate(idParamSchema, 'params'), async (req, res) => {
  const booking = await findBookingOr404(req.valid.params.id);
  await booking.populate([crewFields, { path: 'history.by', select: 'name' }]);
  res.json(booking);
});

// PATCH /api/bookings/:id: edit details. Status changes go through /status.
router.patch(
  '/:id',
  validate(idParamSchema, 'params'),
  validate(bookingUpdateSchema),
  async (req, res) => {
    const booking = await findBookingOr404(req.valid.params.id);
    if (LOCKED_STATUSES.includes(booking.status)) {
      throw new HttpError(409, `A ${booking.status} booking can no longer be edited`);
    }

    const { eventDate, ...changes } = req.valid.body;
    if (changes.crew) await assertCrewAvailable(changes.crew);

    booking.set(changes);
    if (eventDate) booking.eventDate = parseDay(eventDate);
    if (eventDate || changes.eventType) {
      booking.deliveryDue = deliveryDueDate(booking.eventType, booking.eventDate);
    }

    if (BLOCKING_STATUSES.includes(booking.status)) {
      if (booking.crew.length === 0) {
        throw new HttpError(409, 'A confirmed booking needs at least one crew member');
      }
      // A new date, slot or crew list can create a clash, so check again.
      await assertNoClash(booking);
    }

    await booking.save();
    await booking.populate(crewFields);
    res.json(booking);
  },
);

// POST /api/bookings/:id/status { status, note }: move a booking along its pipeline.
router.post(
  '/:id/status',
  validate(idParamSchema, 'params'),
  validate(statusChangeSchema),
  async (req, res) => {
    const { status: to, note } = req.valid.body;
    const booking = await findBookingOr404(req.valid.params.id);
    const from = booking.status;

    if (!canMove(from, to)) {
      const allowed = nextStatuses(from);
      throw new HttpError(
        409,
        `A booking cannot move from ${from} to ${to}`,
        [{ field: 'status', message: allowed.length ? `Allowed next: ${allowed.join(', ')}` : 'This booking is closed' }],
      );
    }

    if (to === 'confirmed') {
      if (booking.crew.length === 0) {
        throw new HttpError(409, 'Assign at least one crew member before confirming');
      }
      await assertNoClash(booking);
    }

    if (to === 'shot' && booking.eventDate > today()) {
      throw new HttpError(
        409,
        `This shoot is on ${formatDay(booking.eventDate)}. It can be marked as shot on or after that day.`,
      );
    }

    booking.status = to;
    booking.history.push({ from, to, by: req.user.id, note: note ?? '' });
    await booking.save();

    await booking.populate([crewFields, { path: 'history.by', select: 'name' }]);
    res.json(booking);
  },
);

// Only enquiries can be deleted. Anything confirmed is cancelled instead,
// so the studio keeps a record of it.
router.delete('/:id', validate(idParamSchema, 'params'), async (req, res) => {
  const booking = await findBookingOr404(req.valid.params.id);
  if (booking.status !== 'enquiry') {
    throw new HttpError(409, 'Only enquiries can be deleted. Cancel the booking instead.');
  }
  await booking.deleteOne();
  res.status(204).end();
});

export default router;
