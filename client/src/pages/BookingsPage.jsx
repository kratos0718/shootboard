import { useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useApi } from '../lib/useApi.js';
import { EVENT_LABELS, SLOT_LABELS, STATUSES, STATUS_LABELS, formatDay } from '../lib/format.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

const FILTERS = ['status', 'eventType', 'from', 'to', 'q'];

export function BookingsPage() {
  // Filters live in the URL, so a filtered list can be bookmarked or shared
  // and the back button works as expected.
  const [params, setParams] = useSearchParams();
  const [search, setSearch] = useState(params.get('q') ?? '');
  // The URL only ever says "past" or "all" explicitly; the default view
  // (upcoming) is left out of the URL so a plain /bookings link stays clean.
  const whenParam = params.get('when');
  const when = whenParam === 'past' || whenParam === 'all' ? whenParam : 'upcoming';
  const requestParams = new URLSearchParams(params);
  requestParams.set('when', when);
  const { data, error, loading } = useApi(`/bookings?${requestParams.toString()}`);

  function setFilter(name, value) {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value);
    else next.delete(name);
    next.delete('page'); // a new filter starts again at page 1
    setParams(next);
  }

  function toggleWhen() {
    const next = new URLSearchParams(params);
    if (when === 'upcoming') next.set('when', 'past');
    else next.delete('when');
    next.delete('page');
    setParams(next);
  }

  function goToPage(page) {
    const next = new URLSearchParams(params);
    next.set('page', String(page));
    setParams(next);
  }

  function clearFilters() {
    setSearch('');
    setParams(new URLSearchParams());
  }

  const filtered = FILTERS.some((name) => params.get(name));

  return (
    <>
      <div className="page-head">
        <h1>Bookings</h1>
        <Link to="/bookings/new" className="button primary">New booking</Link>
      </div>

      <div className="filters card">
        <form
          className="search"
          onSubmit={(event) => {
            event.preventDefault();
            setFilter('q', search.trim());
          }}
        >
          <input
            type="search"
            placeholder="Client, venue or phone"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            aria-label="Search bookings"
          />
          <button type="submit">Search</button>
        </form>
        <select aria-label="Status" value={params.get('status') ?? ''} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">Any status</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>{STATUS_LABELS[s]}</option>
          ))}
        </select>
        <select aria-label="Event type" value={params.get('eventType') ?? ''} onChange={(e) => setFilter('eventType', e.target.value)}>
          <option value="">Any event</option>
          {Object.entries(EVENT_LABELS).map(([value, label]) => (
            <option key={value} value={value}>{label}</option>
          ))}
        </select>
        <label className="inline">
          From
          <input type="date" value={params.get('from') ?? ''} onChange={(e) => setFilter('from', e.target.value)} />
        </label>
        <label className="inline">
          To
          <input type="date" value={params.get('to') ?? ''} onChange={(e) => setFilter('to', e.target.value)} />
        </label>
        <button type="button" className="link-button" onClick={toggleWhen}>
          {when === 'upcoming' ? 'Show past bookings' : 'Show upcoming bookings'}
        </button>
        {filtered && (
          <button type="button" className="link-button" onClick={clearFilters}>Clear filters</button>
        )}
      </div>

      <ErrorBanner error={error} />

      {loading && !data && <p className="muted">Loading bookings…</p>}

      {data && (
        <>
          {data.items.length === 0 ? (
            <p className="empty">
              {filtered
                ? 'No bookings match these filters.'
                : when === 'upcoming'
                ? 'No upcoming bookings.'
                : when === 'past'
                ? 'No past bookings.'
                : 'No bookings yet. Add the first one.'}
            </p>
          ) : (
            <div className="table-wrap card">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Client</th>
                    <th>Event</th>
                    <th>Venue</th>
                    <th>Crew</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.items.map((b) => (
                    <tr key={b._id}>
                      <td>
                        {formatDay(b.eventDate)}
                        <div className="muted small">{SLOT_LABELS[b.slot]}</div>
                      </td>
                      <td>
                        <Link to={`/bookings/${b._id}`}>{b.clientName}</Link>
                        <div className="muted small">{b.clientPhone}</div>
                      </td>
                      <td>{EVENT_LABELS[b.eventType]}</td>
                      <td>{b.venue}</td>
                      <td>{b.crew.length ? b.crew.map((c) => c.name).join(', ') : <span className="muted">None yet</span>}</td>
                      <td>
                        <StatusBadge status={b.status} />
                        {b.isOverdue && <div className="late small">Delivery late</div>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}

          <div className="pager">
            <span className="muted">
              {data.total} {data.total === 1 ? 'booking' : 'bookings'} · page {data.page} of {data.pages}
            </span>
            <button type="button" disabled={data.page <= 1} onClick={() => goToPage(data.page - 1)}>Previous</button>
            <button type="button" disabled={data.page >= data.pages} onClick={() => goToPage(data.page + 1)}>Next</button>
          </div>
        </>
      )}
    </>
  );
}
