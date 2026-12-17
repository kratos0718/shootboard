import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, fieldErrors } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { EVENT_LABELS, ROLE_LABELS, SLOT_LABELS, toInputDay } from '../lib/format.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

const EMPTY = {
  clientName: '',
  clientPhone: '',
  eventType: 'wedding',
  eventDate: '',
  slot: 'full_day',
  venue: '',
  crew: [],
  notes: '',
};

// Turns a booking from the API into form values.
function toForm(booking) {
  return {
    clientName: booking.clientName,
    clientPhone: booking.clientPhone,
    eventType: booking.eventType,
    eventDate: toInputDay(booking.eventDate),
    slot: booking.slot,
    venue: booking.venue,
    crew: booking.crew.map((c) => c._id),
    notes: booking.notes ?? '',
  };
}

// Only the fields that changed are sent when editing. That keeps PATCH small,
// and an unchanged crew list is not re-checked against people who have since
// been marked inactive.
function changedFields(original, form) {
  const changes = {};
  for (const key of Object.keys(form)) {
    const before = key === 'crew' ? [...original.crew].sort().join() : original[key];
    const after = key === 'crew' ? [...form.crew].sort().join() : form[key];
    if (before !== after) changes[key] = form[key];
  }
  return changes;
}

export function BookingFormPage() {
  const { id } = useParams();
  const editing = Boolean(id);
  const navigate = useNavigate();
  const existing = useApi(editing ? `/bookings/${id}` : null);
  const crewList = useApi('/crew?active=true');
  const [form, setForm] = useState(EMPTY);
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  // When editing, fill the form once the booking has loaded.
  useEffect(() => {
    if (existing.data) setForm(toForm(existing.data));
  }, [existing.data]);

  const errors = fieldErrors(error);
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  function toggleCrew(crewId) {
    const crew = form.crew.includes(crewId) ? form.crew.filter((c) => c !== crewId) : [...form.crew, crewId];
    setForm({ ...form, crew });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      let saved;
      if (editing) {
        const changes = changedFields(toForm(existing.data), form);
        if (Object.keys(changes).length === 0) {
          navigate(`/bookings/${id}`);
          return;
        }
        saved = await api(`/bookings/${id}`, { method: 'PATCH', body: changes });
      } else {
        saved = await api('/bookings', { method: 'POST', body: form });
      }
      navigate(`/bookings/${saved._id}`);
    } catch (err) {
      setError(err);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setBusy(false);
    }
  }

  if (editing && existing.loading) return <p className="muted">Loading booking…</p>;
  if (editing && existing.error) return <ErrorBanner error={existing.error} />;

  // People already on this booking stay visible even if they were marked inactive.
  const activeCrew = crewList.data ?? [];
  const inactiveOnBooking = (existing.data?.crew ?? []).filter((c) => !activeCrew.some((a) => a._id === c._id));
  const crewOptions = [...activeCrew, ...inactiveOnBooking];

  return (
    <>
      <div className="page-head">
        <h1>{editing ? 'Edit booking' : 'New booking'}</h1>
      </div>

      <form className="card form" onSubmit={handleSubmit} noValidate>
        <ErrorBanner error={error} />

        <div className="form-grid">
          <label>
            Client name
            <input value={form.clientName} onChange={update('clientName')} required />
            {errors.clientName && <span className="field-error">{errors.clientName}</span>}
          </label>
          <label>
            Mobile number
            <input value={form.clientPhone} onChange={update('clientPhone')} inputMode="numeric" maxLength={10} required />
            {errors.clientPhone && <span className="field-error">{errors.clientPhone}</span>}
          </label>
          <label>
            Event type
            <select value={form.eventType} onChange={update('eventType')}>
              {Object.entries(EVENT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {errors.eventType && <span className="field-error">{errors.eventType}</span>}
          </label>
          <label>
            Event date
            <input type="date" value={form.eventDate} onChange={update('eventDate')} required />
            {errors.eventDate && <span className="field-error">{errors.eventDate}</span>}
          </label>
          <label>
            Slot
            <select value={form.slot} onChange={update('slot')}>
              {Object.entries(SLOT_LABELS).map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </select>
            {errors.slot && <span className="field-error">{errors.slot}</span>}
          </label>
          <label>
            Venue
            <input value={form.venue} onChange={update('venue')} required />
            {errors.venue && <span className="field-error">{errors.venue}</span>}
          </label>
        </div>

        <fieldset>
          <legend>Crew</legend>
          <p className="muted small">Needed before the booking can be confirmed. Double-bookings are checked on confirmation.</p>
          {crewList.error && <ErrorBanner error={crewList.error} />}
          <div className="crew-picks">
            {crewOptions.map((member) => (
              <label key={member._id} className={`pick ${form.crew.includes(member._id) ? 'picked' : ''}`}>
                <input
                  type="checkbox"
                  checked={form.crew.includes(member._id)}
                  onChange={() => toggleCrew(member._id)}
                />
                {member.name}
                <span className="muted small">{ROLE_LABELS[member.role]}{member.active === false ? ' · inactive' : ''}</span>
              </label>
            ))}
            {crewList.data?.length === 0 && (
              <p className="muted">
                No crew yet. <Link to="/crew">Add crew members</Link> first.
              </p>
            )}
          </div>
          {errors.crew && <span className="field-error">{errors.crew}</span>}
        </fieldset>

        <label>
          Notes
          <textarea rows={3} value={form.notes} onChange={update('notes')} placeholder="Rituals to cover, family contacts, album size…" />
          {errors.notes && <span className="field-error">{errors.notes}</span>}
        </label>

        <div className="actions">
          <button type="submit" className="primary" disabled={busy}>
            {busy ? 'Saving…' : editing ? 'Save changes' : 'Create booking'}
          </button>
          <Link to={editing ? `/bookings/${id}` : '/bookings'} className="button">Cancel</Link>
        </div>
      </form>
    </>
  );
}
