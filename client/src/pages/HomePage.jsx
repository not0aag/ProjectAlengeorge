import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';

export function HomePage() {
  const { user } = useAuth();
  return (
    <section className="hero">
      <p className="eyebrow">Authentication showcase</p>
      <h1>Sign-in that treats security as the product.</h1>
      <p className="lede">
        Alengeorge started as a three-file class stub. It now issues short-lived sessions, rotates
        refresh tokens, hashes passwords with argon2id, and keeps an audit trail of every attempt.
      </p>
      <div className="hero-actions">
        {user ? (
          <Link className="button" to="/dashboard">
            Open dashboard
          </Link>
        ) : (
          <>
            <Link className="button" to="/register">
              Create an account
            </Link>
            <Link className="button button-secondary" to="/login">
              Sign in
            </Link>
          </>
        )}
      </div>
      <ul className="feature-grid">
        <li>
          <h2>Hardened credentials</h2>
          <p>Argon2id hashes, zxcvbn policy, generic errors, and constant-time token checks.</p>
        </li>
        <li>
          <h2>Rotating sessions</h2>
          <p>HttpOnly cookies, refresh reuse detection, CSRF protection, and helmet headers.</p>
        </li>
        <li>
          <h2>Account defense</h2>
          <p>Rate limits, exponential lockout, optional TOTP, and recovery codes.</p>
        </li>
      </ul>
    </section>
  );
}
