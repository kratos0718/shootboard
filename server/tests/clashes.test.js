import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import {
  addCrew,
  as,
  bookingInput,
  clearDb,
  confirmedBooking,
  dayFromToday,
  signUpOwner,
  startDb,
  stopDb,
} from './helpers.js';

let token;
let ravi;
let lakshmi;
const day = () => dayFromToday(7);

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  token = await signUpOwner();
  ravi = await addCrew(token, 'Ravi Kumar');
  lakshmi = await addCrew(token, 'Lakshmi Devi');
});

describe('crew double-booking', () => {
  it('blocks the same person on a morning shoot when they already have a full day', async () => {
    const first = await confirmedBooking(token, { clientName: 'Anil & Divya', crew: [ravi], eventDate: day(), slot: 'full_day' });
    expect(first.status).toBe(200);

    const second = await confirmedBooking(token, { clientName: 'Meghana', crew: [ravi, lakshmi], eventDate: day(), slot: 'morning' });
    expect(second.status).toBe(409);
    expect(second.body.error.message).toBe('Crew double-booking');
    // Only Ravi clashes, and the message says with whom.
    expect(second.body.error.details).toHaveLength(1);
    expect(second.body.error.details[0].message).toMatch(/^Ravi Kumar is already booked for Anil & Divya/);
    expect(second.body.error.details[0].bookingId).toBe(first.body._id);

    const stillEnquiry = await Booking.findOne({ clientName: 'Meghana' });
    expect(stillEnquiry.status).toBe('enquiry');
  });

  it('allows a morning and an evening shoot for the same person', async () => {
    await confirmedBooking(token, { crew: [ravi], eventDate: day(), slot: 'morning' });
    const evening = await confirmedBooking(token, { clientName: 'Evening party', crew: [ravi], eventDate: day(), slot: 'evening' });
    expect(evening.status).toBe(200);
  });

  it('allows different crew on the same slot', async () => {
    await confirmedBooking(token, { crew: [ravi], eventDate: day() });
    const other = await confirmedBooking(token, { clientName: 'Second wedding', crew: [lakshmi], eventDate: day() });
    expect(other.status).toBe(200);
  });

  it('does not let enquiries hold a date', async () => {
    await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi], eventDate: day() }));
    const confirmed = await confirmedBooking(token, { clientName: 'Paid first', crew: [ravi], eventDate: day() });
    expect(confirmed.status).toBe(200);
  });

  it('frees the crew when a booking is cancelled', async () => {
    const first = await confirmedBooking(token, { crew: [ravi], eventDate: day() });
    await as(token).post(`/api/bookings/${first.body._id}/status`).send({ status: 'cancelled' });

    const second = await confirmedBooking(token, { clientName: 'New client', crew: [ravi], eventDate: day() });
    expect(second.status).toBe(200);
  });

  it('checks again when a confirmed booking moves to a busy date', async () => {
    await confirmedBooking(token, { crew: [ravi], eventDate: day(), slot: 'evening' });
    const other = await confirmedBooking(token, { clientName: 'Movable', crew: [ravi], eventDate: dayFromToday(9), slot: 'evening' });

    const res = await as(token).patch(`/api/bookings/${other.body._id}`).send({ eventDate: day() });
    expect(res.status).toBe(409);

    const saved = await Booking.findById(other.body._id);
    expect(saved.eventDate.toISOString().slice(0, 10)).toBe(dayFromToday(9));
  });

  it('checks again when crew is added to a confirmed booking', async () => {
    await confirmedBooking(token, { crew: [ravi], eventDate: day() });
    const other = await confirmedBooking(token, { clientName: 'Needs help', crew: [lakshmi], eventDate: day() });

    const res = await as(token).patch(`/api/bookings/${other.body._id}`).send({ crew: [lakshmi, ravi] });
    expect(res.status).toBe(409);
  });

  it('still blocks the crew once the first booking has been marked shot', async () => {
    const shootDay = dayFromToday(0);
    const first = await confirmedBooking(token, { crew: [ravi], eventDate: shootDay, slot: 'morning' });
    const shot = await as(token).post(`/api/bookings/${first.body._id}/status`).send({ status: 'shot' });
    expect(shot.status).toBe(200);

    const second = await confirmedBooking(token, { clientName: 'Double booked', crew: [ravi], eventDate: shootDay, slot: 'morning' });
    expect(second.status).toBe(409);
    expect(second.body.error.message).toBe('Crew double-booking');
  });
});
