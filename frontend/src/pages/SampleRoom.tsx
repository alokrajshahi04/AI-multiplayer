
import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import './sample-room.css';

type Stage = 'new' | 'evidence' | 'requested' | 'approved' | 'returned';
const KEY = 'tolti.sample-room.2026.12.v1';
const ORDER: Stage[] = ['new', 'evidence', 'requested', 'approved', 'returned'];
const requestTitle = 'Repeat the measurement before deciding what to do';
const reasons: Record<'approved' | 'returned', string> = {
    approved: 'Approved a repeat measurement; no equipment changes authorized.',
    returned: 'Returned for one more reading before a decision.',
};

function parseStage(value: string | null): Stage {
    return ORDER.includes(value as Stage) ? value as Stage : 'new';
}

function readStage(): Stage {
    try { return parseStage(window.localStorage.getItem(KEY)); }
    catch { return 'new'; }
}

function entries(stage: Stage) {
    const out = [];
    if (stage !== 'new') out.push({ who: 'Driver', event: 'Added staged evidence', source: 'SYN-17' });
    if (stage === 'requested' || stage === 'approved' || stage === 'returned')
        out.push({ who: 'Driver', event: 'Requested human review of the next step', source: 'SYN-17' });
    if (stage === 'approved' || stage === 'returned')
        out.push({ who: 'Reviewer', event: reasons[stage], source: 'SYN-17' });
    return out;
}

export function SampleRoom() {
    const [params] = useSearchParams();
    const reviewer = params.get('role') === 'reviewer';
    const [stage, setStage] = useState(readStage);
    const [tabOnly, setTabOnly] = useState(false);
    const [resetOpen, setResetOpen] = useState(false);
    const [downloaded, setDownloaded] = useState(false);

    useEffect(() => {
        const changed = (event: StorageEvent) => {
            if (event.key === KEY || event.key === null) {
                setStage(readStage());
                setDownloaded(false);
                setResetOpen(false);
            }
        };
        window.addEventListener('storage', changed);
        return () => window.removeEventListener('storage', changed);
    }, []);

    function apply(from: Stage, next: Stage) {
        const current = tabOnly ? stage : readStage();
        if (current !== from) { setStage(current); return; }
        try { window.localStorage.setItem(KEY, next); }
        catch { setTabOnly(true); }
        setStage(next);
        setDownloaded(false);
    }

    function exportDecision() {
        if (stage !== 'approved' && stage !== 'returned') return;
        const text = JSON.stringify({
            format: 'tolti-sample-room-v1',
            fictional_fixture: true,
            live_backend_or_model: false,
            id: 'SYN-17',
            proposed_next_step: requestTitle,
            decision: stage,
            activity: entries(stage),
        }, null, 2);
        const url = URL.createObjectURL(new Blob([text + '\n'], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = 'sample-review-SYN-17.json';
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
        setDownloaded(true);
    }

    const done = stage === 'approved' || stage === 'returned';
    const status = stage === 'new' ? 'Evidence needed' : stage === 'evidence' ? 'Ready to request review'
        : stage === 'requested' ? 'Waiting for a reviewer' : stage === 'approved' ? 'Repeat measurement approved' : 'Returned for another reading';
    return (
        <main className="sample-page">
            <header className="sample-header">
                <div>
                    <span className="sample-eyebrow">TOLTI AI / SAMPLE ROOM 017</span>
                    <h1>Evidence before action.</h1>
                    <p>One unusual sensor reading. Two views of the same evidence. A human decides the next step.</p>
                </div>
                <Link className="btn" to="/login">Go to sign-in</Link>
            </header>
            <p className="sample-disclosure">Interactive sample · Fictional data · No backend, model calls, or equipment control.</p>
            <nav className="sample-roles" aria-label="Sample roles">
                <Link to="/demo" aria-current={!reviewer ? 'page' : undefined}>Driver</Link>
                <Link to="/demo?role=reviewer" aria-current={reviewer ? 'page' : undefined}>Reviewer</Link>
                {!tabOnly && <a href="/demo?role=reviewer" target="_blank" rel="noopener">Open reviewer in another tab ↗</a>}
            </nav>
            {tabOnly && <p role="status">Browser storage is unavailable. You can still switch roles in this tab.</p>}
            <div className="sample-grid">
                <section className="sample-card" aria-labelledby="sample-evidence">
                    <span className="sample-eyebrow">01 / SHARED EVIDENCE</span>
                    <h2 id="sample-evidence">Sensor log SYN-17</h2>
                    <p>Fictional lab instrument. One reading crossed the review line; the log does not explain why.</p>
                    <table className="sample-table">
                        <thead><tr><th scope="col">Time</th><th scope="col">Reading</th><th scope="col">Note</th></tr></thead>
                        <tbody>
                            <tr><td>14:10</td><td>6.1 units</td><td>Ordinary</td></tr>
                            <tr className="sample-highlight"><td>14:15</td><td>8.7 units</td><td>Above 8.5 review line</td></tr>
                            <tr><td>14:20</td><td>6.3 units</td><td>Returned to baseline</td></tr>
                        </tbody>
                    </table>
                    {!reviewer && stage === 'new' && (
                        <button className="btn btn-accent" onClick={() => apply('new', 'evidence')}>Attach sample log</button>
                    )}
                </section>
                <section className="sample-card" aria-labelledby="sample-decision">
                    <span className="sample-eyebrow">02 / HUMAN DECISION</span>
                    <h2 id="sample-decision">What happens next?</h2>
                    <p className="sample-status" role="status">{status}</p>
                    <p>{requestTitle}. This simulated request does not start or change any system.</p>
                    {stage === 'new' && <p>{reviewer ? 'The driver has not attached the log yet.' : 'Attach the staged log first.'}</p>}
                    {stage === 'evidence' && (reviewer ? <p>The driver has not requested a review yet.</p> :
                        <button className="btn btn-accent" onClick={() => apply('evidence', 'requested')}>Request human review</button>)}
                    {stage === 'requested' && (reviewer ? (
                        <div className="sample-actions">
                            <button className="btn btn-accent" onClick={() => apply('requested', 'approved')}>Approve recheck</button>
                            <button className="btn" onClick={() => apply('requested', 'returned')}>Return for evidence</button>
                        </div>
                    ) : <Link className="btn" to="/demo?role=reviewer">Switch to reviewer</Link>)}
                    {done && <p>{reasons[stage]}</p>}
                </section>
                <section className="sample-card sample-log" aria-labelledby="sample-history">
                    <span className="sample-eyebrow">03 / DECISION RECORD</span>
                    <h2 id="sample-history">What changed and who decided</h2>
                    {stage === 'new' ? <p>No actions yet. Start by attaching the sample log as the driver.</p> : (
                        <ol aria-label="Demo activity">
                            {entries(stage).map((entry) => <li key={entry.event}><strong>{entry.who}</strong> · {entry.event}</li>)}
                        </ol>
                    )}
                    {done && <div className="sample-actions">
                        <button className="btn" onClick={exportDecision}>Download sample decision</button>
                        {downloaded && <span role="status">Sample file prepared.</span>}
                    </div>}
                </section>
            </div>
            <footer className="sample-footer">
                <p>This demo stores only one fictional scenario state in this browser. Switching roles demonstrates the flow, not authentication or production approvals.</p>
                {stage !== 'new' && !resetOpen && <button className="btn btn-ghost" onClick={() => setResetOpen(true)}>Reset sample</button>}
                {resetOpen && <div className="sample-actions">
                    <button className="btn" onClick={() => { apply(stage, 'new'); setResetOpen(false); }}>Confirm reset</button>
                    <button className="btn btn-ghost" onClick={() => setResetOpen(false)}>Cancel</button>
                </div>}
            </footer>
        </main>
    );
}
