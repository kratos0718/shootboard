import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import { addDays, parseDay } from '../src/lib/dates.js';
import { addCrew, as, bookingInput, clearDb, confirmedBooking, dayFromToday, signUpOwner, startDb, stopDb } from './helpers.js';

let token;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  token = await signUpOwner();
});

// Puts a booking into a given state directly, to set up past work quickly.
async function pastBooking(clientName, status, eventOffset, dueOffset) {
  const created = await as(token).post('/api/bookings').send(bookingInput({ clientName, eventDate: dayFromToday(eventOffset) }));
  await Booking.updateOne(
    { _id: created.body._id },
    { status, deliveryDue: addDays(parseDay(dayFromToday(0)), dueOffset) },
  );
}

describe('dashboard', () => {
  it('counts every status, including the empty ones', async () => {
    await as(token).post('/api/bookings').send(bookingInput());
    const res = await as(token).get('/api/dashboard');

    expect(res.status).toBe(200);
    expect(res.body.counts).toEqual({ enquiry: 1, confirmed: 0, shot: 0, editing: 0, delivered: 0, cancelled: 0 });
    expect(res.body.today).toBe(dayFromToday(0));
  });

  it('lists late deliveries, latest first, and ignores finished or on-time work', async () => {
    await pastBooking('Late by 6', 'editing', -50, -6);
    await pastBooking('Late by 2', 'shot', -20, -2);
    await pastBooking('Due today', 'editing', -14, 0);
    await pastBooking('Delivered late', 'delivered', -70, -25);

    const res = await as(token).get('/api/dashboard');
    expect(res.body.overdue.map((b) => [b.clientName, b.daysLate])).toEqual([
      ['Late by 6', 6],
      ['Late by 2', 2],
    ]);
  });

  it("shows only this week's confirmed shoots and each person's load for 30 days", async () => {
    const ravi = await addCrew(token, 'Ravi Kumar');
    const lakshmi = await addCrew(token, 'Lakshmi Devi');
    await confirmedBooking(token, { clientName: 'This week', crew: [ravi, lakshmi], eventDate: dayFromToday(2) });
    await confirmedBooking(token, { clientName: 'Later', crew: [ravi], eventDate: dayFromToday(20) });
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Just an enquiry', eventDate: dayFromToday(1) }));

    const res = await as(token).get('/api/dashboard');
    expect(res.body.upcoming.map((b) => b.clientName)).toEqual(['This week']);
    expect(res.body.crewLoad).toEqual([
      expect.objectContaining({ name: 'Ravi Kumar', shoots: 2 }),
      expect.objectContaining({ name: 'Lakshmi Devi', shoots: 1 }),
    ]);
  });
});
