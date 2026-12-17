import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import type { Task, TaskStatus, Workspace } from '@tolti/contracts';
import { api } from '../api/client';
import { getActiveWorkspaceId, initialsOf, loadWorkspaces } from '../store/auth';
import { NewChatModal } from '../components/NewChatModal';
import { IconPlus, IconSearch } from '../ui/icons';

const STATUSES: TaskStatus[] = ['OPEN', 'IN_PROGRESS', 'AWAITING_APPROVAL', 'APPROVED', 'COMPLETED', 'REJECTED', 'ARCHIVED'];

export function RoomsPage() {
    const navigate = useNavigate();
    const [params] = useSearchParams();
    const [rooms, setRooms] = useState<Task[]>([]);
    const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
    const [status, setStatus] = useState<TaskStatus | ''>('');
    const [q, setQ] = useState('');
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState(false);
    const [workspaceTick, refreshWorkspace] = useState(0);
    const request = useRef(0);
    const [newChat, setNewChat] = useState<null | 'SHARED' | 'PRIVATE'>(params.get('new') === '1' ? 'SHARED' : null);

    useEffect(() => {
        const current = ++request.current;
        const controller = new AbortController();
        const pending = () => current === request.current && !controller.signal.aborted;
        setLoading(true);
        setError(false);
        const timer = window.setTimeout(async () => {
            try {
                const ws = await loadWorkspaces(controller.signal);
                if (!pending()) return;
                setWorkspaces(ws);
                const active = getActiveWorkspaceId();
                if (!ws.length || !active) {
                    setRooms([]);
                    return;
                }
                const qs = new URLSearchParams({ page_size: '50', workspace_id: active });
                if (status) qs.set('status', status);
                if (q.trim()) qs.set('q', q.trim());
                const r = await api.get<{ items: Task[] }>(`/api/v1/tasks?${qs}`, controller.signal);
                if (pending() && active === getActiveWorkspaceId()) setRooms(r.items);
            } catch {
                if (pending()) {
                    setRooms([]);
                    setError(true);
                }
            } finally {
                if (pending()) setLoading(false);
            }
        }, q.trim() ? 250 : 0);
        return () => { window.clearTimeout(timer); controller.abort(); };
    }, [status, q, workspaceTick]);

    useEffect(() => {
        const wsChanged = () => {
            ++request.current;
            setRooms([]);
            setWorkspaces([]);
            setLoading(true);
            setNewChat(null);
            refreshWorkspace((tick) => tick + 1);
        };
        window.addEventListener('tolti:ws-changed', wsChanged);
        return () => window.removeEventListener('tolti:ws-changed', wsChanged);
    }, []);

    const activeName = workspaces.find((ws) => ws.id === getActiveWorkspaceId())?.name;
    const filtered = !!(q.trim() || status);
    const reset = () => { setQ(''); setStatus(''); };
    useEffect(() => {
        if (params.get('new') === '1') {
            const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') navigate('/rooms'); };
            window.addEventListener('keydown', onKey);
            return () => window.removeEventListener('keydown', onKey);
        }
    }, [params, navigate]);

    return (
        <div className="page page-wide">
            <div className="page-header">
                <div>
                    <h1 className="page-title">Rooms</h1>
                    <div className="page-sub">{activeName ? <>Shared rooms and your private chats in <strong>{activeName}</strong>.</> : 'Choose a workspace to view its rooms.'}</div>
                </div>
                <div className="row">
                    <button className="btn btn-accent" disabled={!workspaces.length} onClick={() => setNewChat('SHARED')}><IconPlus size={13} /> New chat</button>
                </div>
            </div>

            <div className="card">
                <div className="row" style={{ marginBottom: 'var(--s-4)', flexWrap: 'wrap' }}>
                    <div className="row" style={{ flex: 1, minWidth: 'min(100%, 220px)', border: '1px solid var(--line-strong)', borderRadius: 'var(--r-2)', padding: '0 10px', background: 'var(--bg-inset)' }}>
                        <IconSearch />
                        <input
                            className="input"
                            style={{ border: 0, background: 'transparent', padding: '8px 0' }}
                            placeholder="Search rooms…"
                            aria-label="Search rooms"
                            value={q}
                            onChange={(e) => setQ(e.target.value)}
                        />
                    </div>
                    <select className="select" aria-label="Room status" style={{ width: 200, maxWidth: '100%' }} value={status} onChange={(e) => setStatus(e.target.value as TaskStatus | '')}>
                        <option value="">All statuses</option>
                        {STATUSES.map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                    </select>
                </div>

                {loading ? (
                    <div className="empty" role="status">Loading rooms…</div>
                ) : error ? (
                    <div className="empty">
                        <p role="alert">Couldn’t load rooms. Check the local server and try again.</p>
                        <button className="btn" onClick={() => refreshWorkspace((tick) => tick + 1)}>Retry</button>
                    </div>
                ) : !workspaces.length ? (
                    <div className="empty">No workspaces available. <Link to="/workspaces">Manage workspaces</Link></div>
                ) : rooms.length === 0 && filtered ? (
                    <div className="empty" role="status">
                        <p>No rooms match those filters.</p>
                        <button className="btn" onClick={reset}>Clear filters</button>
                    </div>
                ) : rooms.length === 0 ? (
                    <div className="empty">
                        No rooms yet. Start a shared chat with your team, or a private chat for yourself.
                        <div className="row" style={{ justifyContent: 'center', marginTop: 14 }}>
                            <button className="btn btn-accent" disabled={!workspaces.length} onClick={() => setNewChat('SHARED')}><IconPlus size={13} /> New chat</button>
                        </div>
                    </div>
                ) : (
                    <div className="table-wrap">
                        <table className="table">
                            <thead>
                                <tr><th>Room</th><th>Kind</th><th>Status</th><th>Priority</th><th>Messages</th><th>Updated</th></tr>
                            </thead>
                            <tbody>
                                {rooms.map((r) => (
                                    <tr key={r.id}>
                                        <td>
                                            <Link className="row room-index-link" style={{ gap: 10 }} to={`/rooms/${r.id}`}>
                                                <span className="avatar" style={{ width: 26, height: 26, fontSize: 9 }} aria-hidden="true">{initialsOf(r.title)}</span>
                                                <span className="ellipsis" style={{ maxWidth: 'min(320px, 48vw)', color: 'var(--ink-1)' }}>{r.title}</span>
                                            </Link>
                                        </td>
                                        <td>{r.kind === 'PRIVATE' ? <span className="pill pill-accent">private</span> : <span className="pill pill-muted">shared</span>}</td>
                                        <td><span className={`pill ${r.status === 'COMPLETED' || r.status === 'APPROVED' ? 'pill-live' : r.status === 'REJECTED' || r.status === 'ARCHIVED' ? 'pill-danger' : 'pill-warn'}`}>{r.status.replace('_', ' ').toLowerCase()}</span></td>
                                        <td className="muted">{r.priority.toLowerCase()}</td>
                                        <td className="muted mono">{r.message_count ?? 0}</td>
                                        <td className="muted mono nowrap">{new Date(r.updated_at).toLocaleString()}</td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {newChat && workspaces.length > 0 && (
                <NewChatModal
                    mode={newChat}
                    workspaces={workspaces}
                    onClose={() => { setNewChat(null); if (params.get('new')) navigate('/rooms'); }}
                    onCreated={(id) => { setNewChat(null); navigate(`/rooms/${id}`); }}
                />
            )}
        </div>
    );
}
