import { useEffect, useState, type FormEvent } from 'react';
import type { ModelConfig, ModelCapability, RoutingPolicy } from '@tolti/contracts';
import { api } from '../api/client';

export function ModelsAdminPage() {
    const [models, setModels] = useState<ModelConfig[]>([]);
    const [policies, setPolicies] = useState<RoutingPolicy[]>([]);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    async function change(operation: () => Promise<unknown>) {
        if (busy) return;
        setBusy(true);
        setError('');
        try { await operation(); await refresh(); }
        catch { setError('Change failed. Check your connection or permissions and try again.'); }
        finally { setBusy(false); }
    }
    const [loading, setLoading] = useState(true);
    const [m, setM] = useState({ capability: 'TEXT' as ModelCapability, name: '', provider: 'openai-compatible', base_url: 'http://host.docker.internal:11434/v1', model_id: '', is_default: true });

    async function refresh() {
        setLoading(true);
        setError('');
        try {
            const [mm, pp] = await Promise.all([
                api.get<ModelConfig[]>('/api/v1/models'),
                api.get<RoutingPolicy[]>('/api/v1/routing-policies'),
            ]);
            setModels(mm);
            setPolicies(pp);
        } catch { setError('Could not refresh the model registry. Retry to load current values.'); } finally { setLoading(false); }
    }
    useEffect(() => { void refresh(); }, []);

    async function createModel(e: FormEvent) {
        e.preventDefault();
        if (!m.name.trim() || !m.model_id.trim()) { setError('Enter a model name and ID.'); return; }
        let url: URL;
        try { url = new URL(m.base_url); }
        catch { setError('Enter a valid HTTP(S) base URL.'); return; }
        if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
            setError('Use an HTTP(S) base URL without credentials, query or fragment.'); return;
        }
        await change(async () => {
            await api.post<ModelConfig>('/api/v1/models', { ...m, name: m.name.trim(), model_id: m.model_id.trim() });
            setM({ ...m, name: '', model_id: '' });
        });
    }

    async function activatePolicy(id: string) {
        await change(() => api.post<RoutingPolicy>(`/api/v1/routing-policies/${id}/activate`));
    }

    return (
        <div className="page">
            <div className="page-header">
                <div>
                    <div className="page-title">AI configuration</div>
                    <div className="page-sub">This registry does not change the running engine. Configure model IDs, endpoints and credentials on the engine, then check Diagnostics.</div>
                </div>
            </div>

            {error && <div role="alert" className="banner banner-error">{error} <button className="btn btn-sm" onClick={refresh}>Refresh</button></div>}
            <div className="card">
                <div className="card-title">Model endpoints</div>
                {loading ? <div className="empty"><span className="spinner" /></div> : (
                    <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr><th>Capability</th><th>Name</th><th>Model</th><th>Endpoint</th><th>Default</th><th></th></tr>
                        </thead>
                        <tbody>
                            {models.map((mc) => (
                                <tr key={mc.id}>
                                    <td><span className="pill pill-accent">{mc.capability}</span></td>
                                    <td>{mc.name}</td>
                                    <td className="mono">{mc.model_id}</td>
                                    <td className="mono muted">{mc.base_url}</td>
                                    <td>{mc.is_default ? <span className="pill pill-success">default</span> : <span className="muted">—</span>}</td>
                                    <td><button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => {
                                        if (window.confirm(`Remove ${mc.name} from the saved registry?`)) void change(() => api.del(`/api/v1/models/${mc.id}`));
                                    }}>Remove</button></td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                )}
            </div>

            <form className="card" style={{ marginTop: 'var(--s-4)' }} onSubmit={createModel}>
                <div className="card-title">Add a model endpoint</div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(170px, 100%), 1fr))', gap: 'var(--s-3)' }}>
                    <div className="field">
                        <label className="field-label" htmlFor="registry-capability">Capability</label>
                        <select id="registry-capability" className="select" value={m.capability} onChange={(e) => setM({ ...m, capability: e.target.value as ModelCapability })}>
                            {(['OCR', 'VISION', 'TEXT', 'CODE', 'EMBEDDING'] as ModelCapability[]).map((c) => <option key={c} value={c}>{c}</option>)}
                        </select>
                    </div>
                    <div className="field">
                        <label className="field-label" htmlFor="registry-name">Name</label>
                        <input id="registry-name" className="input" value={m.name} onChange={(e) => setM({ ...m, name: e.target.value })} required />
                    </div>
                    <div className="field">
                        <label className="field-label" htmlFor="registry-model-id">Model id</label>
                        <input id="registry-model-id" className="input" value={m.model_id} onChange={(e) => setM({ ...m, model_id: e.target.value })} required />
                    </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', gap: 'var(--s-3)' }}>
                    <div className="field">
                        <label className="field-label" htmlFor="registry-base-url">Base URL</label>
                        <input id="registry-base-url" className="input" type="url" value={m.base_url} onChange={(e) => setM({ ...m, base_url: e.target.value })} required />
                    </div>
                    <div className="field" style={{ alignSelf: 'end' }}>
                        <label className="row" style={{ gap: 6 }}>
                            <input type="checkbox" checked={m.is_default} onChange={(e) => setM({ ...m, is_default: e.target.checked })} />
                            <span className="muted">Default</span>
                        </label>
                    </div>
                </div>
                <button className="btn btn-primary" type="submit" disabled={busy || loading}>Add model</button>
            </form>

            <div className="card" style={{ marginTop: 'var(--s-4)' }}>
                <div className="card-title">Routing policies</div>
                {policies.length === 0 ? <div className="muted">No policies.</div> : (
                    <div className="table-wrap">
                    <table className="table">
                        <thead>
                            <tr><th>Name</th><th>Status</th><th>Rules</th><th></th></tr>
                        </thead>
                        <tbody>
                            {policies.map((p) => (
                                <tr key={p.id}>
                                    <td>{p.name}</td>
                                    <td>{p.is_active ? <span className="pill pill-success">active</span> : <span className="muted">—</span>}</td>
                                    <td className="muted mono">{p.rules.length} rules</td>
                                    <td>{!p.is_active && <button className="btn btn-sm btn-ghost" disabled={busy} onClick={() => activatePolicy(p.id)}>Activate</button>}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                    </div>
                )}
            </div>
        </div>
    );
}
