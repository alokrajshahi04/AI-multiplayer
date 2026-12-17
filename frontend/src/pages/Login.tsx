import { useState, type FormEvent } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../store/auth';

export function LoginPage() {
    const { login } = useAuth();
    const navigate = useNavigate();
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [err, setErr] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);

    async function onSubmit(e: FormEvent) {
        e.preventDefault();
        setBusy(true);
        setErr(null);
        try {
            await login(email, password);
            navigate('/', { replace: true });
        } catch (e) {
            setErr(e instanceof Error ? e.message : 'Sign in failed. Check your credentials.');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="login-screen">
            <form className="login-card" onSubmit={onSubmit}>
                <div className="row" style={{ gap: 10, marginBottom: 'var(--s-6)' }}>
                    <span className="logo" style={{
                        width: 24, height: 24, borderRadius: 6, background: 'var(--accent)',
                        color: '#0B0B0B', display: 'grid', placeItems: 'center', fontWeight: 800, fontSize: 14,
                    }}>t</span>
                    <strong style={{ letterSpacing: '0.06em', fontSize: 'var(--fz-h3)' }}>TOLTI AI</strong>
                </div>
                <div className="login-title">Sign in</div>
                <div className="login-sub">Sign in to a configured Tolti AI workspace, or try the fictional room below without an account.</div>
                {err && <div className="banner banner-error">{err}</div>}
                <div className="field">
                    <label className="field-label" htmlFor="sign-in-email">Email</label>
                    <input className="input" id="sign-in-email" autoComplete="username" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
                </div>
                <div className="field">
                    <label className="field-label" htmlFor="sign-in-password">Password</label>
                    <input className="input" id="sign-in-password" autoComplete="current-password" type="password" value={password} onChange={(e) => setPassword(e.target.value)} required />
                </div>
                <button className="btn btn-accent" type="submit" disabled={busy} style={{ width: '100%', marginTop: 6, minHeight: 38 }}>
                    {busy ? <span className="spinner" /> : 'Sign in'}
                </button>
                <div style={{ marginTop: 'var(--s-5)' }}>
                    <Link className="btn" to="/demo">Try the sample room</Link>
                </div>
            </form>
        </div>
    );
}
