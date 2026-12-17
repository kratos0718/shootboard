import { Router } from 'express';
import { Booking } from '../models/Booking.js';
import { STATUSES } from '../lib/rules.js';
import { addDays, formatDay, today } from '../lib/dates.js';

const router = Router();

// GET /api/dashboard: everything the studio needs to see first thing in the morning.
router.get('/', async (req, res) => {
  const start = today();
  const weekEnd = addDays(start, 7);
  const monthEnd = addDays(start, 30);

  const [statusRows, upcoming, overdue, crewLoad] = await Promise.all([
    // How many bookings are at each stage
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),

    // Confirmed shoots in the next 7 days
    Booking.find({ status: 'confirmed', eventDate: { $gte: start, $lt: weekEnd } })
      .sort({ eventDate: 1 })
      .populate('crew', 'name'),

    // Shot or in editing, but past the promised delivery date
    Booking.aggregate([
      { $match: { status: { $in: ['shot', 'editing'] }, deliveryDue: { $lt: start } } },
      { $addFields: { daysLate: { $dateDiff: { startDate: '$deliveryDue', endDate: start, unit: 'day' } } } },
      { $sort: { daysLate: -1 } },
      { $project: { clientName: 1, eventType: 1, eventDate: 1, deliveryDue: 1, status: 1, daysLate: 1 } },
    ]),

    // Confirmed shoots per crew member over the next 30 days
    Booking.aggregate([
      { $match: { status: 'confirmed', eventDate: { $gte: start, $lt: monthEnd } } },
      { $unwind: '$crew' },
      { $group: { _id: '$crew', shoots: { $sum: 1 } } },
      { $lookup: { from: 'crews', localField: '_id', foreignField: '_id', as: 'member' } },
      { $unwind: '$member' },
      { $project: { _id: 0, crewId: '$_id', name: '$member.name', role: '$member.role', shoots: 1 } },
      { $sort: { shoots: -1, name: 1 } },
    ]),
  ]);

  // Always return every status, even the ones with zero bookings.
  const counts = Object.fromEntries(STATUSES.map((status) => [status, 0]));
  for (const row of statusRows) counts[row._id] = row.count;

  res.json({ today: formatDay(start), counts, upcoming, overdue, crewLoad });
});

export default router;
