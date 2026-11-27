import { useCallback, useEffect, useState } from 'react';
import { Link, Navigate } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getAdminUsers, deleteUser, removeUpload } from '../services/api';

export default function Admin() {
  const { user, loading } = useAuth();
  const [result, setResult] = useState({ users: [], pages: 0 });
  const [query, setQuery] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(async () => {
    if (!user?.isAdmin) return;
    try { setResult((await getAdminUsers({ q: search, page })).data); }
    catch (err) { setError(err.response?.data?.message || 'Unable to load users'); }
  }, [user, search, page]);
  useEffect(() => { load(); }, [load]);
  const act = async (person, kind) => {
    const message = kind === 'delete' ? `Delete ${person.email} and ALL their doubts, replies, votes and uploads? This cannot be undone.` : `Remove the avatar for ${person.email}?`;
    if (!window.confirm(message)) return;
    setBusy(true); setError('');
    try { if (kind === 'delete') await deleteUser(person.id); else await removeUpload('avatar', person.id); await load(); }
    catch (err) { setError(err.response?.data?.message || 'Action failed. Please retry.'); }
    finally { setBusy(false); }
  };
  if (loading) return <p className="container">Loading...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (!user.isAdmin) return <main className="container"><h1>Administrator access required</h1></main>;
  return <main className="container" style={{ paddingTop: 32, paddingBottom: 48 }}>
    <h1>Moderation</h1><p>Manage users below. Open any doubt to delete it, remove its attachment, or delete a reply.</p>
    <Link className="btn btn-primary" to="/doubts">Browse and moderate doubts</Link>
    <form style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '24px 0' }} onSubmit={e => { e.preventDefault(); setPage(1); setSearch(query); }}>
      <input aria-label="Search users by name or email" className="form-input" style={{ flex: '1 1 240px' }} value={query} onChange={e => setQuery(e.target.value)} placeholder="Search by name or email" />
      <button className="btn btn-outline">Search users</button>
    </form>
    {error && <p role="alert" className="alert alert-error">{error}</p>}
    <p>{result.total ?? 0} users</p>
    <div style={{ display: 'grid', gap: 16 }}>
      {result.users.map(person => <article key={person.id} className="sidebar-card" style={{ overflowWrap: 'anywhere' }}>
        <h2><Link to={`/profile/${person.id}`}>{person.name}</Link></h2>
        <p>{person.email} | {person.isDemo ? 'Demo (login disabled)' : person.emailVerified ? 'Verified' : 'Pending verification'}</p>
        <p>{person._count.doubts} doubts | {person._count.replies} replies</p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
          <Link className="btn btn-outline" to={`/profile/${person.id}`}>View posts</Link>
          {person.avatarUrl && <button className="btn btn-outline" disabled={busy} onClick={() => act(person, 'avatar')}>Remove avatar</button>}
          <button className="btn btn-danger" disabled={busy || person.id === user.id} onClick={() => act(person, 'delete')}>Delete user and posts</button>
        </div>
      </article>)}
    </div>
    {!result.users.length && <p>No users found.</p>}
    <div style={{ display: 'flex', gap: 16, marginTop: 24 }}>
      <button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage(p => p - 1)}>Previous</button>
      <span>Page {page} of {Math.max(1, result.pages)}</span>
      <button className="btn btn-outline" disabled={page >= result.pages} onClick={() => setPage(p => p + 1)}>Next</button>
    </div>
  </main>;
}
