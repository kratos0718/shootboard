import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import { addCrew, as, bookingInput, clearDb, dayFromToday, signUpOwner, startDb, stopDb } from './helpers.js';

let token;
let ravi;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  token = await signUpOwner();
  ravi = await addCrew(token, 'Ravi Kumar');
});

const move = (id, status, note) => as(token).post(`/api/bookings/${id}/status`).send({ status, note });

describe('status pipeline', () => {
  it('takes a past shoot all the way to delivered and records each step', async () => {
    const created = await as(token)
      .post('/api/bookings')
      .send(bookingInput({ crew: [ravi], eventDate: dayFromToday(-3) }));
    const id = created.body._id;

    for (const status of ['confirmed', 'shot', 'editing']) {
      expect((await move(id, status)).status).toBe(200);
    }
    const done = await move(id, 'delivered', 'Album handed over');
    expect(done.status).toBe(200);
    expect(done.body.nextStatuses).toEqual([]);

    const saved = await Booking.findById(id);
    expect(saved.history.map((h) => h.to)).toEqual(['enquiry', 'confirmed', 'shot', 'editing', 'delivered']);
    expect(saved.history.at(-1).note).toBe('Album handed over');
    expect(done.body.history.at(-1).by.name).toBe('Studio Owner');
  });

  it('refuses to skip a step and says what is allowed', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi] }));
    const res = await move(created.body._id, 'shot');

    expect(res.status).toBe(409);
    expect(res.body.error.details[0].message).toBe('Allowed next: confirmed, cancelled');
    expect((await Booking.findById(created.body._id)).status).toBe('enquiry');
  });

  it('needs crew before a booking can be confirmed', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput());
    const res = await move(created.body._id, 'confirmed');
    expect(res.status).toBe(409);
    expect(res.body.error.message).toMatch(/crew/);
  });

  it('cannot mark a shoot as shot before its date', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi], eventDate: dayFromToday(4) }));
    await move(created.body._id, 'confirmed');
    const res = await move(created.body._id, 'shot');
    expect(res.status).toBe(409);
    expect((await Booking.findById(created.body._id)).status).toBe('confirmed');
  });

  it('can mark a shoot as shot on the day itself', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi], eventDate: dayFromToday(0) }));
    await move(created.body._id, 'confirmed');
    expect((await move(created.body._id, 'shot')).status).toBe(200);
  });

  it('locks delivered and cancelled bookings against edits', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput());
    await move(created.body._id, 'cancelled', 'Client chose another studio');

    const edit = await as(token).patch(`/api/bookings/${created.body._id}`).send({ venue: 'Somewhere else' });
    expect(edit.status).toBe(409);
    expect((await move(created.body._id, 'confirmed')).status).toBe(409);
  });

  it('does not let a confirmed booking lose all its crew', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi] }));
    await move(created.body._id, 'confirmed');
    const res = await as(token).patch(`/api/bookings/${created.body._id}`).send({ crew: [] });
    expect(res.status).toBe(409);
  });
});
