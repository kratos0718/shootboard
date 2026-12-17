import { Link } from 'react-router-dom';
import { useApi } from '../lib/useApi.js';
import { EVENT_LABELS, ROLE_LABELS, SLOT_LABELS, STATUSES, STATUS_LABELS, formatDay } from '../lib/format.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function DashboardPage() {
  const { data, error, loading } = useApi('/dashboard');

  if (loading && !data) return <p className="muted">Loading the dashboard…</p>;
  if (error) return <ErrorBanner error={error} />;

  const busiest = Math.max(1, ...data.crewLoad.map((c) => c.shoots));

  return (
    <>
      <div className="page-head">
        <div>
          <h1>Dashboard</h1>
          <p className="muted">Today is {formatDay(`${data.today}T00:00:00Z`)}</p>
        </div>
        <Link to="/bookings/new" className="button primary">New booking</Link>
      </div>

      <section className="pipeline" aria-label="Bookings by status">
        {STATUSES.map((status) => (
          <Link key={status} to={`/bookings?status=${status}&when=all`} className={`pipeline-step step-${status}`}>
            <span className="pipeline-count">{data.counts[status]}</span>
            <span>{STATUS_LABELS[status]}</span>
          </Link>
        ))}
      </section>

      <div className="grid-2">
        <section className="card">
          <h2>Late deliveries</h2>
          {data.overdue.length === 0 ? (
            <p className="muted">Nothing is late. Every album and video is on time.</p>
          ) : (
            <ul className="list">
              {data.overdue.map((b) => (
                <li key={b._id}>
                  <Link to={`/bookings/${b._id}`}>{b.clientName}</Link>
                  <span className="muted">
                    {EVENT_LABELS[b.eventType]} · due {formatDay(b.deliveryDue)}
                  </span>
                  <span className="late">{b.daysLate} {b.daysLate === 1 ? 'day' : 'days'} late</span>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2>Shoots in the next 7 days</h2>
          {data.upcoming.length === 0 ? (
            <p className="muted">No confirmed shoots this week.</p>
          ) : (
            <ul className="list">
              {data.upcoming.map((b) => (
                <li key={b._id}>
                  <Link to={`/bookings/${b._id}`}>{b.clientName}</Link>
                  <span className="muted">
                    {formatDay(b.eventDate)} · {SLOT_LABELS[b.slot]}
                  </span>
                  <span className="muted small">{b.crew.map((c) => c.name).join(', ')}</span>
                  <StatusBadge status={b.status} />
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="card">
        <h2>Crew load, next 30 days</h2>
        {data.crewLoad.length === 0 ? (
          <p className="muted">No confirmed shoots in the next 30 days.</p>
        ) : (
          <ul className="bars">
            {data.crewLoad.map((c) => (
              <li key={c.crewId}>
                <span className="bar-label">
                  {c.name} <span className="muted small">{ROLE_LABELS[c.role]}</span>
                </span>
                <span className="bar-track">
                  <span className="bar-fill" style={{ width: `${(c.shoots / busiest) * 100}%` }} />
                </span>
                <span className="bar-value">{c.shoots}</span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  );
}
