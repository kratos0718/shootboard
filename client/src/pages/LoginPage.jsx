import { useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { api, fieldErrors } from '../lib/api.js';
import { useAuth } from '../lib/auth.jsx';
import { useApi } from '../lib/useApi.js';
import { ErrorBanner } from '../components/ErrorBanner.jsx';

export function LoginPage() {
  const { user, signIn } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const setup = useApi('/auth/setup-status');
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={location.state?.from ?? '/'} replace />;

  // With no accounts yet, this page becomes "set up your studio".
  const needsSetup = setup.data?.needsSetup === true;
  const errors = fieldErrors(error);
  const update = (field) => (event) => setForm({ ...form, [field]: event.target.value });

  async function handleSubmit(event) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = needsSetup ? form : { email: form.email, password: form.password };
      const data = await api(needsSetup ? '/auth/register' : '/auth/login', { method: 'POST', body });
      signIn(data);
      navigate(location.state?.from ?? '/', { replace: true });
    } catch (err) {
      setError(err);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <form className="card login-card" onSubmit={handleSubmit} noValidate>
        <div className="brand brand-large">
          <span className="brand-mark" aria-hidden="true" />
          ShootBoard
        </div>
        <h1>{needsSetup ? 'Set up your studio' : 'Sign in'}</h1>
        <p className="muted">
          {needsSetup
            ? 'Create the first account. After this, only signed-in team members can add accounts.'
            : 'Bookings, crew and deliveries for your studio in one place.'}
        </p>

        <ErrorBanner error={error} />

        {needsSetup && (
          <label>
            Your name
            <input value={form.name} onChange={update('name')} autoComplete="name" required />
            {errors.name && <span className="field-error">{errors.name}</span>}
          </label>
        )}
        <label>
          Email
          <input type="email" value={form.email} onChange={update('email')} autoComplete="email" required />
          {errors.email && <span className="field-error">{errors.email}</span>}
        </label>
        <label>
          Password
          <input
            type="password"
            value={form.password}
            onChange={update('password')}
            autoComplete={needsSetup ? 'new-password' : 'current-password'}
            required
          />
          {errors.password && <span className="field-error">{errors.password}</span>}
        </label>

        <button type="submit" className="primary" disabled={busy || setup.loading}>
          {busy ? 'Please wait…' : needsSetup ? 'Create account' : 'Sign in'}
        </button>

        {(import.meta.env.DEV || import.meta.env.VITE_DEMO_LOGIN === 'true') && !needsSetup && (
          <p className="muted small">Demo login: admin@shootboard.test / Password123</p>
        )}
      </form>
    </div>
  );
}
