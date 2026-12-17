import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { User } from '../src/models/User.js';
import { app, as, clearDb, signUpOwner, startDb, stopDb } from './helpers.js';

beforeAll(startDb);
afterAll(stopDb);
beforeEach(clearDb);

describe('auth', () => {
  it('lets the first person set up the studio and stores a hashed password', async () => {
    expect((await request(app).get('/api/auth/setup-status')).body).toEqual({ needsSetup: true });

    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Studio Owner', email: 'Owner@Shootboard.test', password: 'Password123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeTypeOf('string');
    expect(res.body.user.passwordHash).toBeUndefined();

    const saved = await User.findOne({ email: 'owner@shootboard.test' });
    expect(saved).not.toBeNull();
    expect(saved.passwordHash).not.toBe('Password123');
    expect((await request(app).get('/api/auth/setup-status')).body).toEqual({ needsSetup: false });
  });

  it('refuses open sign-up once the studio has an account', async () => {
    await signUpOwner();
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Stranger', email: 'stranger@example.com', password: 'Password123' });

    expect(res.status).toBe(403);
    expect(await User.countDocuments()).toBe(1);
  });

  it('lets a signed-in member add a colleague without switching accounts', async () => {
    const token = await signUpOwner();
    const res = await as(token)
      .post('/api/auth/register')
      .send({ name: 'Front Desk', email: 'desk@shootboard.test', password: 'Password123' });

    expect(res.status).toBe(201);
    expect(res.body.token).toBeUndefined();
    expect(await User.countDocuments()).toBe(2);
  });

  it('rejects a duplicate email with 409', async () => {
    const token = await signUpOwner();
    const res = await as(token)
      .post('/api/auth/register')
      .send({ name: 'Again', email: 'owner@shootboard.test', password: 'Password123' });
    expect(res.status).toBe(409);
  });

  it('signs in with the right password only', async () => {
    await signUpOwner();
    const ok = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@shootboard.test', password: 'Password123' });
    expect(ok.status).toBe(200);

    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ email: 'owner@shootboard.test', password: 'nope-nope' });
    const unknown = await request(app)
      .post('/api/auth/login')
      .send({ email: 'nobody@shootboard.test', password: 'Password123' });

    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    // Same message, so the form does not reveal which emails exist.
    expect(wrong.body.error.message).toBe(unknown.body.error.message);
  });

  it('protects the API without a valid token', async () => {
    expect((await request(app).get('/api/bookings')).status).toBe(401);
    const res = await request(app).get('/api/bookings').set('Authorization', 'Bearer not-a-token');
    expect(res.status).toBe(401);
  });

  it('returns field errors for a weak password', async () => {
    const res = await request(app)
      .post('/api/auth/register')
      .send({ name: 'Owner', email: 'owner@shootboard.test', password: 'short' });
    expect(res.status).toBe(400);
    expect(res.body.error.details).toContainEqual(expect.objectContaining({ field: 'password' }));
  });
});
