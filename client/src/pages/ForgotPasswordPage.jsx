import { useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';
import { Toast } from '../components/Toast.jsx';

export function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [message, setMessage] = useState('');
  const [devResetUrl, setDevResetUrl] = useState('');
  const [fields, setFields] = useState({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setFields({});
    setMessage('');
    setDevResetUrl('');
    try {
      const data = await api('/api/auth/forgot-password', { method: 'POST', body: { email } });
      setMessage(data.message);
      if (data.devResetUrl) setDevResetUrl(data.devResetUrl);
    } catch (error) {
      setFields(error.fields || {});
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>Reset your password</h1>
      <p className="lede">We will issue a reset link if that email is registered.</p>
      <Toast message={message} />
      {devResetUrl ? (
        <p className="dev-link">
          Local demo link: <a href={devResetUrl}>{devResetUrl}</a>
        </p>
      ) : null}
      <form onSubmit={onSubmit} noValidate>
        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          error={fields.email}
        />
        <button className="button" type="submit" disabled={pending}>
          {pending ? 'Sending…' : 'Send reset link'}
        </button>
      </form>
      <p className="switch">
        <Link to="/login">Back to sign in</Link>
      </p>
    </section>
  );
}
