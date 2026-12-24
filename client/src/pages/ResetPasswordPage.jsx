import { useMemo, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { api } from '../api.js';
import { PasswordField } from '../components/PasswordField.jsx';
import { Toast } from '../components/Toast.jsx';

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = useMemo(() => params.get('token') || '', [params]);
  const navigate = useNavigate();
  const [password, setPassword] = useState('');
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState(token ? '' : 'This reset link is missing a token.');
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setFields({});
    setMessage('');
    try {
      await api('/api/auth/reset-password', { method: 'POST', body: { token, password } });
      navigate('/login');
    } catch (error) {
      setFields(error.fields || {});
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>Choose a new password</h1>
      <Toast message={message} tone="error" />
      <form onSubmit={onSubmit} noValidate>
        <PasswordField
          id="password"
          label="New password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          error={fields.password}
        />
        <button className="button" type="submit" disabled={pending || !token}>
          {pending ? 'Saving…' : 'Update password'}
        </button>
      </form>
      <p className="switch">
        <Link to="/login">Back to sign in</Link>
      </p>
    </section>
  );
}
