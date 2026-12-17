import mongoose from 'mongoose';
import { EVENT_TYPES, SLOTS, STATUSES, nextStatuses } from '../lib/rules.js';
import { today } from '../lib/dates.js';

// One entry per status change, so the studio can see who moved a booking and when.
const historySchema = new mongoose.Schema(
  {
    // null for the first entry, when the booking is created
    from: { type: String, enum: STATUSES, default: null },
    to: { type: String, enum: STATUSES, required: true },
    at: { type: Date, default: Date.now },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, default: '' },
  },
  { _id: false },
);

const bookingSchema = new mongoose.Schema(
  {
    clientName: { type: String, required: true, trim: true },
    clientPhone: { type: String, required: true, trim: true },
    eventType: { type: String, enum: EVENT_TYPES, required: true },
    eventDate: { type: Date, required: true },
    slot: { type: String, enum: SLOTS, required: true },
    venue: { type: String, required: true, trim: true },
    crew: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Crew' }],
    status: { type: String, enum: STATUSES, default: 'enquiry' },
    deliveryDue: { type: Date, required: true },
    notes: { type: String, default: '' },
    history: [historySchema],
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: { virtuals: true },
  },
);

// The calendar list and the clash check both search by date and status.
bookingSchema.index({ eventDate: 1, status: 1 });
// The dashboard looks for late deliveries.
bookingSchema.index({ status: 1, deliveryDue: 1 });

// Sent with every booking so the UI shows only the moves the server will accept.
bookingSchema.virtual('nextStatuses').get(function nextStatusesVirtual() {
  return nextStatuses(this.status);
});

bookingSchema.virtual('isOverdue').get(function isOverdueVirtual() {
  return ['shot', 'editing'].includes(this.status) && this.deliveryDue < today();
});

export const Booking = mongoose.model('Booking', bookingSchema);
