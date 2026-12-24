import { useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { api } from '../api.js';
import { Toast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export function AdminPage() {
  const { user, ready } = useAuth();
  const [users, setUsers] = useState([]);
  const [events, setEvents] = useState([]);
  const [message, setMessage] = useState('');

  useEffect(() => {
    if (!user || user.role !== 'admin') return undefined;
    let cancelled = false;
    (async () => {
      try {
        const [userData, auditData] = await Promise.all([
          api('/api/admin/users'),
          api('/api/admin/audit'),
        ]);
        if (!cancelled) {
          setUsers(userData.users);
          setEvents(auditData.events);
        }
      } catch (error) {
        if (!cancelled) setMessage(error.message);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user]);

  if (!ready) return <p className="status">Loading session…</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (user.role !== 'admin') return <Navigate to="/dashboard" replace />;

  return (
    <section className="dashboard">
      <header>
        <p className="eyebrow">Administration</p>
        <h1>People and audit trail</h1>
      </header>
      <Toast message={message} tone="error" />
      <div className="panel-grid">
        <article className="panel">
          <h2>Users</h2>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>2FA</th>
                </tr>
              </thead>
              <tbody>
                {users.map((item) => (
                  <tr key={item.id}>
                    <td>{item.name}</td>
                    <td>{item.email}</td>
                    <td>{item.role}</td>
                    <td>{item.totpEnabled ? 'On' : 'Off'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </article>
        <article className="panel">
          <h2>Recent auth events</h2>
          <ol className="audit">
            {events.map((event) => (
              <li key={event.id}>
                <strong>{event.event}</strong>
                <span>{event.email || 'unknown'}</span>
                <time dateTime={new Date(event.createdAt).toISOString()}>
                  {new Date(event.createdAt).toLocaleString()}
                </time>
              </li>
            ))}
          </ol>
        </article>
      </div>
    </section>
  );
}
