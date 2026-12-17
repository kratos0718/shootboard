import mongoose from 'mongoose';
import request from 'supertest';
import { MongoMemoryServer } from 'mongodb-memory-server';
import { createApp } from '../src/app.js';
import { addDays, formatDay, today } from '../src/lib/dates.js';

export const app = createApp();
let mongod;

export async function startDb() {
  mongod = await MongoMemoryServer.create();
  await mongoose.connect(mongod.getUri());
  // Build unique indexes now, so duplicate-email tests behave like production.
  await Promise.all(Object.values(mongoose.models).map((model) => model.init()));
}

export async function stopDb() {
  await mongoose.disconnect();
  await mongod.stop();
}

export async function clearDb() {
  const collections = await mongoose.connection.db.collections();
  await Promise.all(collections.map((collection) => collection.deleteMany({})));
}

// Creates the first account (the studio owner) and returns its token.
export async function signUpOwner() {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: 'Studio Owner', email: 'owner@shootboard.test', password: 'Password123' });
  return res.body.token;
}

// A small wrapper so tests can write as(token).post(url).send(body).
export function as(token) {
  const withAuth = (req) => req.set('Authorization', `Bearer ${token}`);
  return {
    get: (url) => withAuth(request(app).get(url)),
    post: (url) => withAuth(request(app).post(url)),
    patch: (url) => withAuth(request(app).patch(url)),
    delete: (url) => withAuth(request(app).delete(url)),
  };
}

export function dayFromToday(offset) {
  return formatDay(addDays(today(), offset));
}

export async function addCrew(token, name, role = 'photographer') {
  const res = await as(token).post('/api/crew').send({ name, role });
  return res.body._id;
}

export function bookingInput(overrides = {}) {
  return {
    clientName: 'Anil & Divya',
    clientPhone: '9848012345',
    eventType: 'wedding',
    eventDate: dayFromToday(10),
    slot: 'full_day',
    venue: 'Kalyana Mandapam, Gajuwaka',
    ...overrides,
  };
}

// Creates a booking and moves it straight to confirmed.
export async function confirmedBooking(token, overrides) {
  const created = await as(token).post('/api/bookings').send(bookingInput(overrides));
  const res = await as(token).post(`/api/bookings/${created.body._id}/status`).send({ status: 'confirmed' });
  return res;
}
