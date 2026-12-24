import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { Field } from '../components/Field.jsx';
import { PasswordField } from '../components/PasswordField.jsx';
import { PasswordMeter } from '../components/PasswordMeter.jsx';
import { Toast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function RegisterPage() {
  const { setUser } = useAuth();
  const navigate = useNavigate();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [score, setScore] = useState(0);
  const [fields, setFields] = useState({});
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState(false);

  useEffect(() => {
    if (!password) return undefined;
    const handle = setTimeout(async () => {
      try {
        const data = await api('/api/auth/password-strength', {
          method: 'POST',
          body: { password, email, name },
        });
        setScore(data.score);
      } catch {
        setScore(0);
      }
    }, 200);
    return () => clearTimeout(handle);
  }, [password, email, name]);

  async function onSubmit(event) {
    event.preventDefault();
    setPending(true);
    setFields({});
    setMessage('');
    try {
      const data = await api('/api/auth/register', {
        method: 'POST',
        body: { name, email, password },
      });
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
      <h1>Create your account</h1>
      <p className="lede">The first registered user becomes the administrator.</p>
      <Toast message={message} tone="error" />
      <form onSubmit={onSubmit} noValidate>
        <Field
          id="name"
          label="Name"
          value={name}
          onChange={(event) => setName(event.target.value)}
          autoComplete="name"
          error={fields.name}
        />
        <Field
          id="email"
          label="Email"
          type="email"
          value={email}
          onChange={(event) => setEmail(event.target.value)}
          autoComplete="email"
          error={fields.email}
        />
        <PasswordField
          id="password"
          label="Password"
          value={password}
          onChange={(event) => setPassword(event.target.value)}
          autoComplete="new-password"
          error={fields.password}
          hint="At least 12 characters. A few uncommon words work well."
        />
        <PasswordMeter score={password ? score : 0} />
        <button className="button" type="submit" disabled={pending}>
          {pending ? 'Creating…' : 'Create account'}
        </button>
      </form>
      <p className="switch">
        Already registered? <Link to="/login">Sign in</Link>
      </p>
    </section>
  );
}
