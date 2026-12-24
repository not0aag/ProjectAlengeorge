import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';
import { PasswordField } from '../components/PasswordField.jsx';
import { Toast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function LoginPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeToken, setChallengeToken] = useState('');
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setFields({});
    setMessage('');
    try {
      if (challengeToken) {
        const data = await api('/api/auth/2fa/login', {
          method: 'POST',
          body: { challengeToken, code },
        });
        setUser(data.user);
        navigate('/dashboard');
        return;
      }
      const data = await api('/api/auth/login', { method: 'POST', body: { email, password } });
      if (data.requiresTwoFactor) {
        setChallengeToken(data.challengeToken);
        setMessage('Enter the 6-digit code from your authenticator app.');
        return;
      }
      setUser(data.user);
      navigate('/dashboard');
    } catch (error) {
      setFields(error.fields || {});
      setMessage(error.message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section className="auth-card">
      <h1>{challengeToken ? 'Two-factor check' : 'Welcome back'}</h1>
      <p className="lede">Use the email and password for your Alengeorge account.</p>
      <Toast message={message} tone={fields && message ? 'error' : 'info'} />
      <form onSubmit={onSubmit} noValidate>
        {challengeToken ? (
          <Field
            id="code"
            label="Authentication code"
            value={code}
            onChange={(event) => setCode(event.target.value)}
            autoComplete="one-time-code"
            error={fields.code}
            hint="You can also enter a recovery code."
          />
        ) : (
          <>
            <Field
              id="email"
              label="Email"
              type="email"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              autoComplete="username"
              error={fields.email}
            />
            <PasswordField
              id="password"
              label="Password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              autoComplete="current-password"
              error={fields.password}
            />
          </>
        )}
        <button className="button" type="submit" disabled={pending}>
          {pending ? 'Signing in…' : challengeToken ? 'Verify code' : 'Sign in'}
        </button>
      </form>
      <p className="switch">
        <Link to="/forgot-password">Forgot password?</Link>
        {' · '}
        <Link to="/register">Create an account</Link>
      </p>
    </section>
  );
}
