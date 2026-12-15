import { useEffect, useState } from 'react';
import { getMyReports } from '../../api.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../components/ToastProvider.jsx';
import Alert from '../../components/Alert.jsx';
import Button from '../../components/Button.jsx';
import Card from '../../components/Card.jsx';
import Skeleton from '../../components/Skeleton.jsx';

export default function GrowerReports() {
  const { user, loading, login, logout, register } = useAuth();
  const toast = useToast();
  const [registerMode, setRegisterMode] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reports, setReports] = useState(null);

  useEffect(() => {
    let active = true;
    if (!loading && user?.role === 'farmer') {
      getMyReports()
        .then((items) => { if (active) setReports(items); })
        .catch((loadError) => {
          if (active) setError(loadError instanceof Error ? loadError.message : 'Could not load reports.');
        });
    } else if (!loading) {
      setReports(null);
    }
    return () => { active = false; };
  }, [loading, user]);

  const submitAuth = async (event) => {
    event.preventDefault();
    setError('');
    if (registerMode && password !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    if (registerMode && password.length < 12) {
      setError('Password must be at least 12 characters.');
      return;
    }
    setBusy(true);
    try {
      if (registerMode) await register(username.trim(), password);
      else await login(username.trim(), password);
      toast(registerMode ? 'Farmer account created.' : 'Signed in.', 'success');
    } catch (authError) {
      setError(authError instanceof Error ? authError.message : 'Authentication failed.');
    } finally {
      setBusy(false);
    }
  };

  if (loading) return <main className="fg-check-page"><Skeleton variant="block" /></main>;

  if (!user) {
    return (
      <main className="fg-check-page">
        <header className="fg-page-heading">
          <div><span className="fg-eyebrow">Farmer account</span><h1>My reports</h1></div>
        </header>
        <Card>
          <form onSubmit={submitAuth} className="fg-settings-grid">
            {error ? <Alert variant="error" message={error} /> : null}
            <label>
              <span>Username</span>
              <input value={username} onChange={(event) => setUsername(event.target.value)} autoComplete="username" required minLength={3} />
            </label>
            <label>
              <span>Password</span>
              <input type="password" value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={registerMode ? 'new-password' : 'current-password'} required minLength={registerMode ? 12 : 1} />
            </label>
            {registerMode ? (
              <label>
                <span>Confirm password</span>
                <input type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} autoComplete="new-password" required />
              </label>
            ) : null}
            <div className="fg-preview-actions">
              <Button type="submit" loading={busy}>{registerMode ? 'Create farmer account' : 'Sign in'}</Button>
              <Button type="button" variant="secondary" onClick={() => { setRegisterMode((value) => !value); setError(''); }}>
                {registerMode ? 'Use an existing account' : 'Create a farmer account'}
              </Button>
            </div>
          </form>
        </Card>
      </main>
    );
  }

  if (user.role !== 'farmer') {
    return (
      <main className="fg-check-page">
        <Alert variant="warning" title="Farmer account required" message="This page displays reports owned by a farmer account." />
      </main>
    );
  }

  return (
    <main className="fg-check-page">
      <header className="fg-page-heading">
        <div><span className="fg-eyebrow">Farmer account</span><h1>My reports</h1><p>{user.username}</p></div>
      </header>
      {error ? <Alert variant="error" message={error} /> : null}
      <Button variant="secondary" onClick={() => void logout().catch(() => toast('Sign out failed.', 'error'))}>Sign out</Button>
      {reports === null ? <Skeleton variant="block" /> : reports.length === 0 ? (
        <Card><h2>No submitted reports</h2><p className="text-muted">Reports you submit while signed in will appear here.</p></Card>
      ) : reports.map((report) => (
        <Card key={report.id}>
          <h2>{report.problem || 'Unknown'}</h2>
          <p><strong>Status:</strong> {report.status}</p>
          <p><strong>Area:</strong> {report.zone}</p>
          <p><strong>Risk:</strong> {report.riskLevel}</p>
          <p className="text-muted">{new Date(report.date).toLocaleString()}</p>
        </Card>
      ))}
    </main>
  );
}
