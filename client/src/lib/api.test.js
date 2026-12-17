import { describe, expect, it, vi } from 'vitest';
import { ApiError, api, fieldErrors, getToken, setToken } from './api.js';

function reply(status, body) {
  return vi.fn().mockResolvedValue({
    ok: status >= 200 && status < 300,
    status,
    json: () => Promise.resolve(body),
  });
}

describe('api()', () => {
  it('sends JSON with the stored token', async () => {
    const fetch = reply(200, { ok: true });
    vi.stubGlobal('fetch', fetch);
    setToken('abc');

    await api('/bookings', { method: 'POST', body: { clientName: 'Anil' } });

    const [url, options] = fetch.mock.calls[0];
    expect(url).toBe('/api/bookings');
    expect(options.headers).toEqual({ 'Content-Type': 'application/json', Authorization: 'Bearer abc' });
    expect(options.body).toBe('{"clientName":"Anil"}');
  });

  it("throws an ApiError carrying the server's message and details", async () => {
    vi.stubGlobal('fetch', reply(409, { error: { message: 'Crew double-booking', details: [{ field: 'crew', message: 'Ravi is busy' }] } }));

    const error = await api('/bookings/1/status', { method: 'POST', body: {} }).catch((e) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error.status).toBe(409);
    expect(error.message).toBe('Crew double-booking');
    expect(fieldErrors(error)).toEqual({ crew: 'Ravi is busy' });
  });

  it('forgets a token the server rejects', async () => {
    vi.stubGlobal('fetch', reply(401, { error: { message: 'Please sign in' } }));
    setToken('expired');
    const signedOut = vi.fn();
    window.addEventListener('shootboard:signed-out', signedOut);

    await expect(api('/dashboard')).rejects.toThrow('Please sign in');
    expect(getToken()).toBeNull();
    expect(signedOut).toHaveBeenCalledOnce();
    window.removeEventListener('shootboard:signed-out', signedOut);
  });

  it('explains a network failure instead of crashing', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
    await expect(api('/dashboard')).rejects.toMatchObject({ status: 0 });
  });
});

describe('fieldErrors()', () => {
  it('keeps the first message per field and skips form-wide ones', () => {
    const error = new ApiError(400, 'Some fields need fixing', [
      { field: 'clientPhone', message: 'Enter a 10-digit mobile number' },
      { field: 'clientPhone', message: 'second message' },
      { field: null, message: 'Nothing to update' },
    ]);
    expect(fieldErrors(error)).toEqual({ clientPhone: 'Enter a 10-digit mobile number' });
  });
});
