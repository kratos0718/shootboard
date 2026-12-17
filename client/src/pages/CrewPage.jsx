import { useState } from 'react';
import { api, fieldErrors } from '../lib/api.js';
import { useApi } from '../lib/useApi.js';
import { ROLE_LABELS } from '../lib/format.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

const NEW_MEMBER = { name: '', role: 'photographer', phone: '' };
const NEW_LOGIN = { name: '', email: '', password: '' };

export function CrewPage() {
  const { data: crew, error: loadError, loading, reload } = useApi('/crew');
  const [member, setMember] = useState(NEW_MEMBER);
  const [memberError, setMemberError] = useState(null);
  const [rowError, setRowError] = useState(null);
  const [login, setLogin] = useState(NEW_LOGIN);
  const [loginError, setLoginError] = useState(null);
  const [loginDone, setLoginDone] = useState('');

  const memberErrors = fieldErrors(memberError);
  const loginErrors = fieldErrors(loginError);

  async function addMember(event) {
    event.preventDefault();
    setMemberError(null);
    try {
      await api('/crew', { method: 'POST', body: member });
      setMember(NEW_MEMBER);
      reload();
    } catch (err) {
      setMemberError(err);
    }
  }

  async function toggleActive(person) {
    setRowError(null);
    try {
      await api(`/crew/${person._id}`, { method: 'PATCH', body: { active: !person.active } });
      reload();
    } catch (err) {
      setRowError(err);
    }
  }

  async function addLogin(event) {
    event.preventDefault();
    setLoginError(null);
    setLoginDone('');
    try {
      const { user } = await api('/auth/register', { method: 'POST', body: login });
      setLogin(NEW_LOGIN);
      setLoginDone(`${user.name} can now sign in with ${user.email}.`);
    } catch (err) {
      setLoginError(err);
    }
  }

  return (
    <>
      <div className="page-head">
        <h1>Crew</h1>
      </div>

      <div className="grid-2 grid-wide">
        <section className="card">
          <h2>Team</h2>
          <ErrorBanner error={loadError ?? rowError} />
          {loading && !crew && <p className="muted">Loading crew…</p>}
          {crew?.length === 0 && <p className="muted">No crew yet. Add your photographers and videographers.</p>}
          {crew?.length > 0 && (
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Role</th>
                  <th>Mobile</th>
                  <th aria-label="Actions" />
                </tr>
              </thead>
              <tbody>
                {crew.map((person) => (
                  <tr key={person._id} className={person.active ? '' : 'inactive'}>
                    <td>{person.name}{!person.active && <span className="muted small"> · inactive</span>}</td>
                    <td>{ROLE_LABELS[person.role]}</td>
                    <td>{person.phone || <span className="muted">-</span>}</td>
                    <td>
                      <button type="button" className="link-button" onClick={() => toggleActive(person)}>
                        {person.active ? 'Mark inactive' : 'Mark active'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          <p className="muted small">
            Crew members are never deleted because past bookings refer to them. Inactive people cannot be added to new bookings.
          </p>
        </section>

        <div className="stack">
          <form className="card form" onSubmit={addMember} noValidate>
            <h2>Add a crew member</h2>
            <ErrorBanner error={memberError} />
            <label>
              Name
              <input value={member.name} onChange={(e) => setMember({ ...member, name: e.target.value })} required />
              {memberErrors.name && <span className="field-error">{memberErrors.name}</span>}
            </label>
            <label>
              Role
              <select value={member.role} onChange={(e) => setMember({ ...member, role: e.target.value })}>
                {Object.entries(ROLE_LABELS).map(([value, label]) => (
                  <option key={value} value={value}>{label}</option>
                ))}
              </select>
            </label>
            <label>
              Mobile (optional)
              <input value={member.phone} onChange={(e) => setMember({ ...member, phone: e.target.value })} inputMode="numeric" maxLength={10} />
              {memberErrors.phone && <span className="field-error">{memberErrors.phone}</span>}
            </label>
            <button type="submit" className="primary">Add to crew</button>
          </form>

          <form className="card form" onSubmit={addLogin} noValidate>
            <h2>Give someone a login</h2>
            <p className="muted small">For staff who manage bookings, such as the front desk.</p>
            <ErrorBanner error={loginError} />
            {loginDone && <p className="success">{loginDone}</p>}
            <label>
              Name
              <input value={login.name} onChange={(e) => setLogin({ ...login, name: e.target.value })} />
              {loginErrors.name && <span className="field-error">{loginErrors.name}</span>}
            </label>
            <label>
              Email
              <input type="email" value={login.email} onChange={(e) => setLogin({ ...login, email: e.target.value })} />
              {loginErrors.email && <span className="field-error">{loginErrors.email}</span>}
            </label>
            <label>
              Temporary password
              <input type="password" value={login.password} autoComplete="new-password" onChange={(e) => setLogin({ ...login, password: e.target.value })} />
              {loginErrors.password && <span className="field-error">{loginErrors.password}</span>}
            </label>
            <button type="submit">Create login</button>
          </form>
        </div>
      </div>
    </>
  );
}
