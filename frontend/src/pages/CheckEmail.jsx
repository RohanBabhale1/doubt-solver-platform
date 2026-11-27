import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { resendVerification } from '../services/api';
import { retrySeconds } from '../utils/verification';

export default function CheckEmail() {
  const { state } = useLocation();
  const [email, setEmail] = useState(state?.email || '');
  const [remaining, setRemaining] = useState(state?.resendAfter || 0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [message, setMessage] = useState(state?.message || 'Request a verification link for your account below.');
  useEffect(() => {
    const timer = setInterval(() => setRemaining(value => Math.max(0, value - 1)), 1000);
    return () => clearInterval(timer);
  }, []);
  const resend = async (event) => {
    event.preventDefault(); setBusy(true); setError('');
    try {
      const { data } = await resendVerification(email.trim());
      setMessage(data.message); setRemaining(retrySeconds(data));
    } catch (err) {
      setError(err.response?.data?.message || 'Could not request email delivery. Please try again.');
      if (err.response?.status === 429) setRemaining(retrySeconds(err.response.data));
    } finally { setBusy(false); }
  };
  return <main className="auth-page"><div className="auth-card">
    <div className="auth-card-header"><h1 className="auth-card-title">Check your email</h1></div>
    <p aria-live="polite">{message}</p><p>Check your spam folder. If nothing arrives, wait and resend. Only the newest link works.</p>
    <form onSubmit={resend}>
      <label className="form-label" htmlFor="verification-email">Email address</label>
      <input id="verification-email" className="form-input" type="email" required maxLength={254} value={email} onChange={e => setEmail(e.target.value)} />
      {error && <p role="alert" className="alert alert-error">{error}</p>}
      <button className="btn btn-primary" disabled={busy || remaining > 0}>{busy ? 'Requesting...' : remaining > 0 ? `Resend available in ${remaining}s` : 'Resend verification'}</button>
    </form><div className="auth-footer"><Link to="/login">Back to login</Link></div>
  </div></main>;
}
