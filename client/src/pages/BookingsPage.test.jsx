import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { BookingsPage } from './BookingsPage.jsx';

// Every list request gets an empty page back; the test reads which URLs were asked for.
function emptyListServer() {
  return vi.fn(() =>
    Promise.resolve({
      ok: true,
      status: 200,
      json: () => Promise.resolve({ items: [], page: 1, limit: 20, total: 0, pages: 1 }),
    }),
  );
}

function renderAt(url) {
  render(
    <MemoryRouter initialEntries={[url]}>
      <BookingsPage />
    </MemoryRouter>,
  );
}

const requestedUrls = (fetch) => fetch.mock.calls.map(([url]) => url);

describe('BookingsPage', () => {
  it('asks for upcoming bookings by default and switches to past ones', async () => {
    const fetch = emptyListServer();
    vi.stubGlobal('fetch', fetch);
    renderAt('/bookings');

    expect(await screen.findByText('No upcoming bookings.')).toBeInTheDocument();
    expect(requestedUrls(fetch)).toContain('/api/bookings?when=upcoming');

    await userEvent.setup().click(screen.getByRole('button', { name: 'Show past bookings' }));

    expect(await screen.findByText('No past bookings.')).toBeInTheDocument();
    expect(requestedUrls(fetch)).toContain('/api/bookings?when=past');
  });

  it('keeps all dates when it is opened from a dashboard status link', async () => {
    const fetch = emptyListServer();
    vi.stubGlobal('fetch', fetch);
    renderAt('/bookings?status=shot&when=all');

    expect(await screen.findByText('No bookings match these filters.')).toBeInTheDocument();
    expect(requestedUrls(fetch)).toContain('/api/bookings?status=shot&when=all');
  });
});
