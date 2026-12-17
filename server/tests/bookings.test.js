import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { Booking } from '../src/models/Booking.js';
import { formatDay } from '../src/lib/dates.js';
import {
  addCrew,
  app,
  as,
  bookingInput,
  clearDb,
  dayFromToday,
  signUpOwner,
  startDb,
  stopDb,
} from './helpers.js';

let token;

beforeAll(startDb);
afterAll(stopDb);
beforeEach(async () => {
  await clearDb();
  token = await signUpOwner();
});

describe('creating bookings', () => {
  it('saves a new booking as an enquiry with a delivery date and history', async () => {
    const res = await as(token).post('/api/bookings').send(bookingInput({ eventDate: '2027-01-10' }));

    expect(res.status).toBe(201);
    expect(res.body.status).toBe('enquiry');
    expect(res.body.nextStatuses).toEqual(['confirmed', 'cancelled']);

    const saved = await Booking.findById(res.body._id);
    expect(formatDay(saved.eventDate)).toBe('2027-01-10');
    // Weddings are promised 45 days after the event.
    expect(formatDay(saved.deliveryDue)).toBe('2027-02-24');
    expect(saved.history).toHaveLength(1);
    expect(saved.history[0].to).toBe('enquiry');
  });

  it('returns every invalid field at once', async () => {
    const res = await as(token)
      .post('/api/bookings')
      .send(bookingInput({ clientPhone: '12345', eventDate: '2026-02-30', slot: 'night' }));

    expect(res.status).toBe(400);
    const fields = res.body.error.details.map((d) => d.field);
    expect(fields).toEqual(expect.arrayContaining(['clientPhone', 'eventDate', 'slot']));
    expect(await Booking.countDocuments()).toBe(0);
  });

  it('does not let the client set status or delivery date directly', async () => {
    const res = await as(token).post('/api/bookings').send(bookingInput({ status: 'delivered' }));
    expect(res.status).toBe(400);
    expect(await Booking.countDocuments()).toBe(0);
  });

  it('rejects crew ids that do not exist or are inactive', async () => {
    const ravi = await addCrew(token, 'Ravi Kumar');
    await as(token).patch(`/api/crew/${ravi}`).send({ active: false });

    const res = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi] }));
    expect(res.status).toBe(400);

    const missing = await as(token)
      .post('/api/bookings')
      .send(bookingInput({ crew: ['64b7f0c2a1b2c3d4e5f60718'] }));
    expect(missing.status).toBe(400);
  });

  it('answers malformed JSON with 400, not a crash', async () => {
    const res = await request(app)
      .post('/api/bookings')
      .set('Authorization', `Bearer ${token}`)
      .set('Content-Type', 'application/json')
      .send('{"clientName": ');
    expect(res.status).toBe(400);
  });
});

describe('reading bookings', () => {
  beforeEach(async () => {
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Anil & Divya', eventDate: dayFromToday(5) }));
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Meghana', eventType: 'birthday', eventDate: dayFromToday(2), slot: 'evening' }));
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Coastal Pharma', eventType: 'corporate', eventDate: dayFromToday(20), venue: 'Rushikonda' }));
  });

  it('lists bookings by event date with paging info', async () => {
    const res = await as(token).get('/api/bookings?limit=2');
    expect(res.status).toBe(200);
    expect(res.body.items.map((b) => b.clientName)).toEqual(['Meghana', 'Anil & Divya']);
    expect(res.body).toMatchObject({ page: 1, limit: 2, total: 3, pages: 2 });
  });

  it('filters by type, date range and search text', async () => {
    const byType = await as(token).get('/api/bookings?eventType=corporate');
    expect(byType.body.items.map((b) => b.clientName)).toEqual(['Coastal Pharma']);

    const byRange = await as(token).get(`/api/bookings?from=${dayFromToday(3)}&to=${dayFromToday(10)}`);
    expect(byRange.body.items.map((b) => b.clientName)).toEqual(['Anil & Divya']);

    const bySearch = await as(token).get('/api/bookings?q=rushi');
    expect(bySearch.body.total).toBe(1);
  });

  it('treats search text as plain text, not a pattern', async () => {
    const res = await as(token).get('/api/bookings?q=.*');
    expect(res.status).toBe(200);
    expect(res.body.total).toBe(0);
  });

  it('rejects a date range that runs backwards', async () => {
    const res = await as(token).get(`/api/bookings?from=${dayFromToday(10)}&to=${dayFromToday(1)}`);
    expect(res.status).toBe(400);
  });

  it('gives 400 for a bad id and 404 for a missing booking', async () => {
    expect((await as(token).get('/api/bookings/not-an-id')).status).toBe(400);
    expect((await as(token).get('/api/bookings/64b7f0c2a1b2c3d4e5f60718')).status).toBe(404);
  });
});

describe('filtering by when', () => {
  beforeEach(async () => {
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Last Week', eventDate: dayFromToday(-7) }));
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Yesterday', eventDate: dayFromToday(-1) }));
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Today', eventDate: dayFromToday(0) }));
    await as(token).post('/api/bookings').send(bookingInput({ clientName: 'Next Week', eventDate: dayFromToday(7) }));
  });

  const names = (res) => res.body.items.map((b) => b.clientName);

  it('when=upcoming excludes yesterday but includes today and the future', async () => {
    const res = await as(token).get('/api/bookings?when=upcoming');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Today', 'Next Week']);
  });

  it('when=past returns only bookings before today, newest first', async () => {
    const res = await as(token).get('/api/bookings?when=past');
    expect(res.status).toBe(200);
    expect(names(res)).toEqual(['Yesterday', 'Last Week']);
  });

  it('when=all (the default) returns past and upcoming bookings together', async () => {
    const expected = ['Last Week', 'Yesterday', 'Today', 'Next Week'];
    expect(names(await as(token).get('/api/bookings?when=all'))).toEqual(expected);
    expect(names(await as(token).get('/api/bookings'))).toEqual(expected);
  });

  it('keeps an explicit from/to inside the when window', async () => {
    // to=+3 still cuts off next week; from=-3 still cuts off last week.
    expect(names(await as(token).get(`/api/bookings?when=upcoming&to=${dayFromToday(3)}`))).toEqual(['Today']);
    expect(names(await as(token).get(`/api/bookings?when=past&from=${dayFromToday(-3)}`))).toEqual(['Yesterday']);
    // A from date earlier than today does not pull past bookings into "upcoming".
    expect(names(await as(token).get(`/api/bookings?when=upcoming&from=${dayFromToday(-7)}`))).toEqual(['Today', 'Next Week']);
  });

  it('rejects an invalid when value', async () => {
    const res = await as(token).get('/api/bookings?when=bogus');
    expect(res.status).toBe(400);
    expect(res.body.error.details[0].field).toBe('when');
  });
});

describe('editing and deleting', () => {
  it('recalculates the delivery date when the event type changes', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput({ eventDate: '2027-01-10' }));
    const res = await as(token).patch(`/api/bookings/${created.body._id}`).send({ eventType: 'birthday' });

    expect(res.status).toBe(200);
    const saved = await Booking.findById(created.body._id);
    expect(formatDay(saved.deliveryDue)).toBe('2027-01-24');
  });

  it('refuses an empty update', async () => {
    const created = await as(token).post('/api/bookings').send(bookingInput());
    const res = await as(token).patch(`/api/bookings/${created.body._id}`).send({});
    expect(res.status).toBe(400);
  });

  it('deletes enquiries but not confirmed bookings', async () => {
    const ravi = await addCrew(token, 'Ravi Kumar');
    const enquiry = await as(token).post('/api/bookings').send(bookingInput());
    const other = await as(token).post('/api/bookings').send(bookingInput({ crew: [ravi], eventDate: dayFromToday(30) }));
    await as(token).post(`/api/bookings/${other.body._id}/status`).send({ status: 'confirmed' });

    expect((await as(token).delete(`/api/bookings/${enquiry.body._id}`)).status).toBe(204);
    expect((await as(token).delete(`/api/bookings/${other.body._id}`)).status).toBe(409);
    expect(await Booking.countDocuments()).toBe(1);
  });
});
