import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import {
  ACTION_LABELS,
  EVENT_LABELS,
  ROLE_LABELS,
  SLOT_LABELS,
  STATUS_LABELS,
  formatDateTime,
  formatDay,
} from '../lib/format.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';
import { StatusBadge } from '../components/StatusBadge.jsx';

export function BookingDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { data: booking, error: loadError, loading } = useApi(`/bookings/${id}`);
  // After a status change the server returns the updated booking; show that.
  const [updated, setUpdated] = useState(null);
  const [note, setNote] = useState('');
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (loadError) return <ErrorBanner error={loadError} />;
  // Also wait if the loaded booking is still the previous one (the id in the URL changed).
  if (loading || !booking || booking._id !== id) return <p className="muted">Loading booking…</p>;

  const b = updated?._id === id ? updated : booking;
  const locked = ['delivered', 'cancelled'].includes(b.status);

  async function move(status) {
    if (status === 'cancelled' && !window.confirm('Cancel this booking? This cannot be undone.')) return;
    setBusy(true);
    setError(null);
    try {
      setUpdated(await api(`/bookings/${id}/status`, { method: 'POST', body: { status, note: note.trim() || undefined } }));
      setNote('');
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!window.confirm('Delete this enquiry?')) return;
    try {
      await api(`/bookings/${id}`, { method: 'DELETE' });
      navigate('/bookings');
    } catch (err) {
      setError(err);
    }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/bookings" className="muted small">← All bookings</Link>
          <h1>{b.clientName}</h1>
          <p className="muted">
            {EVENT_LABELS[b.eventType]} · {formatDay(b.eventDate)} · {SLOT_LABELS[b.slot]}
          </p>
        </div>
        <div className="head-actions">
          <StatusBadge status={b.status} />
          {!locked && <Link to={`/bookings/${id}/edit`} className="button">Edit</Link>}
          {b.status === 'enquiry' && (
            <button type="button" className="danger" onClick={remove}>Delete</button>
          )}
        </div>
      </div>

      <ErrorBanner error={error} />

      <div className="grid-2">
        <section className="card">
          <h2>Details</h2>
          <dl className="details">
            <dt>Mobile</dt>
            <dd><a href={`tel:${b.clientPhone}`}>{b.clientPhone}</a></dd>
            <dt>Venue</dt>
            <dd>{b.venue}</dd>
            <dt>Delivery due</dt>
            <dd>
              {formatDay(b.deliveryDue)}
              {b.isOverdue && <span className="late"> · late</span>}
            </dd>
            <dt>Crew</dt>
            <dd>
              {b.crew.length === 0 && <span className="muted">Nobody assigned yet</span>}
              {b.crew.map((c) => (
                <span key={c._id} className="chip">
                  {c.name} <span className="muted small">{ROLE_LABELS[c.role]}</span>
                </span>
              ))}
            </dd>
            {b.notes && (
              <>
                <dt>Notes</dt>
                <dd className="notes">{b.notes}</dd>
              </>
            )}
          </dl>
        </section>

        <section className="card">
          <h2>Next step</h2>
          {b.nextStatuses.length === 0 ? (
            <p className="muted">This booking is {STATUS_LABELS[b.status].toLowerCase()}. Nothing more to do.</p>
          ) : (
            <>
              <label>
                Note for the history (optional)
                <input value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Advance received, album sent to print…" />
              </label>
              <div className="actions">
                {b.nextStatuses.map((status) => (
                  <button
                    key={status}
                    type="button"
                    className={status === 'cancelled' ? 'danger' : 'primary'}
                    disabled={busy}
                    onClick={() => move(status)}
                  >
                    {ACTION_LABELS[status]}
                  </button>
                ))}
              </div>
            </>
          )}

          <h2>History</h2>
          <ol className="timeline">
            {b.history.map((h, i) => (
              <li key={i}>
                <strong>{h.from ? `${STATUS_LABELS[h.from]} → ${STATUS_LABELS[h.to]}` : `Created as ${STATUS_LABELS[h.to].toLowerCase()}`}</strong>
                <span className="muted small">
                  {formatDateTime(h.at)}
                  {h.by?.name ? ` · ${h.by.name}` : ''}
                </span>
                {h.note && <span className="small">{h.note}</span>}
              </li>
            ))}
          </ol>
        </section>
      </div>
    </>
  );
}
