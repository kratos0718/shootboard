import mongoose from 'mongoose';

export const CREW_ROLES = ['photographer', 'videographer', 'assistant'];

// Crew members are never deleted, because old bookings still point to them.
// Someone who leaves the studio is marked inactive instead.
const crewSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, unique: true },
    role: { type: String, enum: CREW_ROLES, required: true },
    phone: { type: String, trim: true, default: '' },
    active: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false },
);

export const Crew = mongoose.model('Crew', crewSchema);
