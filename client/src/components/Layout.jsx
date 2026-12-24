import { NavLink, Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';

export function Layout({ children }) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();

  return (
    <div className="shell">
      <a className="skip-link" href="#main">
        Skip to content
      </a>
      <header className="topbar">
        <Link to="/" className="brand">
          <span className="brand-mark" aria-hidden="true">
            A
          </span>
          <span>
            Alengeorge
            <small>Secure sessions</small>
          </span>
        </Link>
        <nav className="nav" aria-label="Primary">
          {user ? (
            <>
              <NavLink to="/dashboard">Dashboard</NavLink>
              {user.role === 'admin' ? <NavLink to="/admin">Admin</NavLink> : null}
              <button type="button" className="text-button" onClick={() => logout()}>
                Sign out
              </button>
            </>
          ) : (
            <>
              <NavLink to="/login">Sign in</NavLink>
              <NavLink to="/register" className="button button-small">
                Create account
              </NavLink>
            </>
          )}
          <button
            type="button"
            className="icon-button"
            onClick={toggleTheme}
            aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
          >
            {theme === 'dark' ? 'Light' : 'Dark'}
          </button>
        </nav>
      </header>
      <main id="main">{children}</main>
      <footer className="footer">
        <p>
          Built from the original Software Process Management stub. Passwords never leave the server
          in plain text.
        </p>
      </footer>
    </div>
  );
}
