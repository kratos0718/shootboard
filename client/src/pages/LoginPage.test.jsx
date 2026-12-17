import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AuthProvider } from '../lib/auth.jsx';
import { LoginPage } from './LoginPage.jsx';

// Answers fetch calls by URL, like a tiny fake server.
function fakeServer(routes) {
  return vi.fn((url) => {
    const [status, body] = routes[url];
    return Promise.resolve({ ok: status < 400, status, json: () => Promise.resolve(body) });
  });
}

function renderLogin() {
  render(
    <MemoryRouter>
      <AuthProvider>
        <LoginPage />
      </AuthProvider>
    </MemoryRouter>,
  );
}

describe('LoginPage', () => {
  it('offers studio setup when there are no accounts yet', async () => {
    vi.stubGlobal('fetch', fakeServer({ '/api/auth/setup-status': [200, { needsSetup: true }] }));
    renderLogin();

    expect(await screen.findByRole('heading', { name: 'Set up your studio' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your name')).toBeInTheDocument();
  });

  it("shows the server's message when sign-in fails", async () => {
    vi.stubGlobal(
      'fetch',
      fakeServer({
        '/api/auth/setup-status': [200, { needsSetup: false }],
        '/api/auth/login': [401, { error: { message: 'Email or password is incorrect' } }],
      }),
    );
    renderLogin();
    const user = userEvent.setup();

    await user.type(await screen.findByLabelText('Email'), 'owner@shootboard.test');
    await user.type(screen.getByLabelText('Password'), 'wrong-password');
    await user.click(screen.getByRole('button', { name: 'Sign in' }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Email or password is incorrect');
  });
});
