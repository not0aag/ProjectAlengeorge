import { useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';
import { PasswordField } from '../components/PasswordField.jsx';
import { Toast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function DashboardPage() {
  const { user, ready, setUser } = useAuth();
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [setup, setSetup] = useState(null);
  const [code, setCode] = useState('');
  const [recoveryCodes, setRecoveryCodes] = useState([]);
  const [disablePassword, setDisablePassword] = useState('');
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  if (!ready) return <p className="status">Loading session…</p>;
  if (!user) return <Navigate to="/login" replace />;

  async function changePassword(event) {
    event.preventDefault();
    setPending(true);
    setMessage('');
    try {
      const data = await api('/api/auth/change-password', {
        method: 'POST',
        body: { currentPassword, newPassword },
      });
      setUser(data.user);
      setCurrentPassword('');
      setNewPassword('');
      setMessage('Password updated. Other sessions were signed out.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  async function beginSetup() {
    setMessage('');
    try {
      setSetup(await api('/api/auth/2fa/setup', { method: 'POST', body: {} }));
    } catch (error) {
      setMessage(error.message);
    }
  }

  async function confirmSetup(event) {
    event.preventDefault();
    setPending(true);
    try {
      const data = await api('/api/auth/2fa/confirm', { method: 'POST', body: { code } });
      setUser(data.user);
      setRecoveryCodes(data.recoveryCodes);
      setSetup(null);
      setCode('');
      setMessage('Two-factor authentication is on. Store the recovery codes somewhere safe.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  async function disableTwoFactor(event) {
    event.preventDefault();
    setPending(true);
    try {
      const data = await api('/api/auth/2fa/disable', {
        method: 'POST',
        body: { password: disablePassword, code },
      });
      setUser(data.user);
      setDisablePassword('');
      setCode('');
      setMessage('Two-factor authentication is off.');
    } catch (error) {
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="dashboard">
      <header>
        <p className="eyebrow">Signed in</p>
        <h1>Hello, {user.name}</h1>
        <p className="lede">
          {user.email} · {user.role} · 2FA {user.totpEnabled ? 'enabled' : 'off'}
        </p>
      </header>
      <Toast message={message} />
      <div className="panel-grid">
        <article className="panel">
          <h2>Change password</h2>
          <form onSubmit={changePassword}>
            <PasswordField
              id="currentPassword"
              label="Current password"
              value={currentPassword}
              onChange={(event) => setCurrentPassword(event.target.value)}
              autoComplete="current-password"
            />
            <PasswordField
              id="newPassword"
              label="New password"
              value={newPassword}
              onChange={(event) => setNewPassword(event.target.value)}
              autoComplete="new-password"
            />
            <button className="button" type="submit" disabled={pending}>
              Update password
            </button>
          </form>
        </article>
        <article className="panel">
          <h2>Two-factor authentication</h2>
          {user.totpEnabled ? (
            <form onSubmit={disableTwoFactor}>
              <p>Authenticator codes are required at sign-in.</p>
              <PasswordField
                id="disablePassword"
                label="Password"
                value={disablePassword}
                onChange={(event) => setDisablePassword(event.target.value)}
                autoComplete="current-password"
              />
              <Field
                id="disableCode"
                label="Authentication or recovery code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="one-time-code"
              />
              <button className="button button-secondary" type="submit" disabled={pending}>
                Turn off 2FA
              </button>
            </form>
          ) : setup ? (
            <form onSubmit={confirmSetup}>
              <p>Scan this QR code with your authenticator app, then enter the 6-digit code.</p>
              <img className="qr" src={setup.qrCodeDataUrl} alt="QR code for authenticator setup" />
              <p className="mono">Secret: {setup.secret}</p>
              <Field
                id="setupCode"
                label="Authentication code"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                autoComplete="one-time-code"
              />
              <button className="button" type="submit" disabled={pending}>
                Confirm and enable
              </button>
            </form>
          ) : (
            <>
              <p>Add a second step at sign-in with any TOTP authenticator.</p>
              <button className="button" type="button" onClick={beginSetup}>
                Set up 2FA
              </button>
            </>
          )}
          {recoveryCodes.length ? (
            <ul className="recovery">
              {recoveryCodes.map((item) => (
                <li key={item}>
                  <code>{item}</code>
                </li>
              ))}
            </ul>
          ) : null}
        </article>
      </div>
    </section>
  );
}
