import { useState } from 'react';
import { Link } from 'react-router-dom';
import { verifyEmail } from '../services/api';

export default function VerifyEmail({ token }) {
  const [status, setStatus] = useState(token ? 'ready' : 'invalid');
  const [message, setMessage] = useState('');
  const verify = async () => {
    setStatus('loading');
    try { await verifyEmail(token); setStatus('success'); }
    catch (err) {
      setStatus(err.response?.status === 400 ? 'invalid' : 'failed');
      setMessage(err.response?.data?.message || 'Verification is temporarily unavailable. Please retry.');
    }
  };
  return <main className="auth-page"><div className="auth-card">
    <div className="auth-card-header"><Link to="/">DoubtSolve</Link>
      <h1 className="auth-card-title">{status === 'success' ? 'Email verified!' : 'Verify your email'}</h1></div>
    <div aria-live="polite">
      {status === 'success' ? <><p>Your account is ready. You can now ask questions and join discussions.</p><Link className="btn btn-primary" to="/login">Continue to login</Link></> :
        status === 'invalid' ? <><p className="alert alert-error">{message || 'This link is missing or invalid. Reopen the link from your email or request a new one. Expired and previously used links cannot be reused.'}</p><Link to="/check-email">Request a new verification email</Link></> :
          <><p>Confirm below to verify your email address.</p>{message && <p className="alert alert-error">{message}</p>}
            <button className="btn btn-primary" disabled={status === 'loading'} onClick={verify}>{status === 'loading' ? 'Verifying...' : 'Verify email address'}</button></>}
    </div>
  </div></main>;
}
