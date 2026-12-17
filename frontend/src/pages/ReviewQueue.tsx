import { useState, type FormEvent } from 'react';
import type { Approval } from '@tolti/contracts';
import { ApiException } from '../api/client';
import { IconCheck, IconDoc, IconPlus, IconRefresh, IconUsers } from '../ui/icons';
import './review-queue.css';

export type ReviewDecision = 'APPROVED' | 'REJECTED';

type QueueProps = {
    approvals: Approval[];
    role: string;
    userId: string;
    shared: boolean;
    connected: boolean;
    canRequest: boolean;
    canDecide: boolean;
    loaded: boolean;
    error: string | null;
    onSync: () => Promise<void>;
    onPeople?: () => void;
    onRequest: (subject: string, context: string) => Promise<void>;
    onDecide: (id: string, decision: ReviewDecision, rationale: string) => Promise<void>;
};

function friendly(err: unknown) {
    if (err instanceof ApiException && err.status === 409) return 'A teammate already decided this request. Refresh to see the decision.';
    if (err instanceof ApiException && err.status === 403) return 'You no longer have permission for this action.';
    return 'Could not save. Your text is still here. Check the connection and try again.';
}

function splitSummary(summary: string) {
    const split = summary.indexOf('\n\n');
    return split < 0 ? { subject: summary, context: '' } : { subject: summary.slice(0, split), context: summary.slice(split + 2) };
}

const stateLabels: Record<Approval['state'], string> = {
    PENDING: 'Awaiting review',
    APPROVED: 'Approved',
    REJECTED: 'Changes requested',
    REVOKED: 'Revoked',
};

export function ReviewQueue(props: QueueProps) {
    const [subject, setSubject] = useState('');
    const [context, setContext] = useState('');
    const [busy, setBusy] = useState(false);
    const [failure, setFailure] = useState('');
    const [saved, setSaved] = useState(false);
    const [filter, setFilter] = useState<'all' | 'open' | 'decided'>('all');
    const open = props.approvals.filter((a) => a.state === 'PENDING');
    const decided = props.approvals.filter((a) => a.state !== 'PENDING');
    const rows = filter === 'open' ? open : filter === 'decided' ? decided : [...open, ...decided];

    async function submit(event: FormEvent) {
        event.preventDefault();
        if (busy || !subject.trim() || !context.trim()) return;
        setBusy(true); setFailure(''); setSaved(false);
        try {
            await props.onRequest(subject.trim(), context.trim());
            setSubject(''); setContext(''); setFilter('all'); setSaved(true);
        } catch (err) {
            setFailure(friendly(err));
        } finally { setBusy(false); }
    }

    return (
        <section className="review-workbench" data-room-role={props.role.toLowerCase()} aria-labelledby="review-title">
            <header className="review-header">
                <div>
                    <div className="review-kicker"><IconDoc size={14} /> ROOM WORKFLOW <span> / </span> HUMAN REVIEW</div>
                    <h2 id="review-title">Review desk</h2>
                    <p>Send the evidence and the exact decision you need. The team sees who decided, when, and why.</p>
                </div>
                <div className="review-live" role="status">
                    <span className={props.connected ? 'is-connected' : ''} />
                    {props.connected ? 'Live room' : 'Live updates paused'}
                </div>
            </header>
            <div className="review-grid">
                <div className="review-list">
                    <div className="review-list-header">
                        <div>
                            <h3>Room requests</h3>
                            <p>{props.loaded ? `${open.length} awaiting review · ${decided.length} decided` : 'Checking saved requests…'}</p>
                        </div>
                        <button className="btn review-sync" type="button" onClick={() => void props.onSync()} title="Refresh saved reviews"><IconRefresh size={14} /> Refresh</button>
                    </div>
                    <div className="review-filters" aria-label="Filter review requests">
                        {([['all', 'All'], ['open', 'Awaiting review'], ['decided', 'Decided']] as const).map(([value, label]) =>
                            <button key={value} type="button" aria-pressed={filter === value} onClick={() => setFilter(value)}>{label}</button>,
                        )}
                    </div>
                    {props.error && <p className="review-error" role="alert">{props.error}</p>}
                    {!rows.length && !props.error && (
                        <div className="review-empty">
                            <span className="review-empty-icon"><IconDoc size={21} /></span>
                            <h3>{!props.loaded ? 'Loading reviews' : filter === 'decided' ? 'No decisions recorded' : 'Nothing awaiting review'}</h3>
                            <p>{!props.loaded ? 'Getting the room’s saved requests.' : 'When a teammate asks for a decision, it appears here with their context and the outcome.'}</p>
                        </div>
                    )}
                    {rows.map((approval) => <ReviewCard key={approval.id} approval={approval}
                        canDecide={props.canDecide && !(props.shared && approval.kind === 'REPORT' && approval.requested_by === props.userId)}
                        onDecide={props.onDecide} onSync={props.onSync} />)}
                </div>
                <aside className="review-aside">
                    <div className="review-role">
                        <span className="review-kicker">YOUR ROOM ACCESS</span>
                        <strong>{props.role}</strong>
                        {props.onPeople && <button className="btn review-people" onClick={props.onPeople} type="button"><IconUsers size={14} /> Manage reviewers</button>}
                    </div>
                    {props.canRequest ? (
                        <form className="review-request" onSubmit={(e) => void submit(e)}>
                            <h3><IconPlus size={18} /> Request a review</h3>
                            <p>No model is needed. Write what should happen and what supports it.</p>
                            <label htmlFor="review-subject">Decision needed</label>
                            <input id="review-subject" className="input" placeholder="e.g. Is the bench test ready to hand off?" maxLength={240} required value={subject} onChange={(e) => { setSubject(e.target.value); setSaved(false); }} />
                            <label htmlFor="review-context">Evidence and context</label>
                            <textarea id="review-context" className="input" placeholder="Paste the key observation, or name a file in this room’s Documents. Note anything the reviewer should verify." rows={5} maxLength={3500} required value={context} onChange={(e) => { setContext(e.target.value); setSaved(false); }} />
                            <button className="btn btn-accent review-submit" type="submit" disabled={busy || !subject.trim() || !context.trim()}>{busy ? 'Sending…' : 'Send for review'}</button>
                            {saved && <p className="review-success" role="status"><IconCheck size={15} /> Request saved to this room.</p>}
                            {failure && <p className="review-error" role="alert">{failure}</p>}
                        </form>
                    ) : <p className="review-readonly">Watchers can follow the decision history. They can’t send review requests.</p>}
                </aside>
            </div>
        </section>
    );
}

function ReviewCard({ approval, canDecide, onDecide, onSync }: {
    approval: Approval;
    canDecide: boolean;
    onDecide: QueueProps['onDecide'];
    onSync: QueueProps['onSync'];
}) {
    const [intent, setIntent] = useState<ReviewDecision | null>(null);
    const [note, setNote] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const { subject, context } = splitSummary(approval.summary);
    const pending = approval.state === 'PENDING';
    const requester = approval.requester?.display_name ?? 'Room teammate';
    const decider = approval.decider?.display_name ?? 'Reviewer';

    async function save(event: FormEvent) {
        event.preventDefault();
        if (!intent || !note.trim() || busy) return;
        setBusy(true); setError('');
        try { await onDecide(approval.id, intent, note.trim()); setIntent(null); }
        catch (err) {
            setError(friendly(err));
            if (err instanceof ApiException && err.status === 409) void onSync();
        } finally { setBusy(false); }
    }

    return (
        <article className="review-card">
            <span className={`review-state state-${approval.state.toLowerCase()}`}>{stateLabels[approval.state]}</span>
            <h4>{subject}</h4>
            <p className="review-byline">Requested by <strong>{requester}</strong> · <time dateTime={approval.requested_at}>{new Date(approval.requested_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time></p>
            {context && <div className="review-context"><span>Evidence and context</span><p>{context}</p></div>}
            {!pending && approval.decided_at && (
                <div className="review-outcome">
                    <strong>{decider}</strong> recorded the decision · <time dateTime={approval.decided_at}>{new Date(approval.decided_at).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' })}</time>
                    {approval.reason && <p>{approval.reason}</p>}
                </div>
            )}
            {pending && !canDecide && <p className="review-waiting">Waiting for another authorized reviewer.</p>}
            {pending && canDecide && !intent && (
                <div className="review-actions">
                    <button className="btn btn-accent" type="button" onClick={() => setIntent('APPROVED')}>Approve</button>
                    <button className="btn" type="button" onClick={() => setIntent('REJECTED')}>Request changes</button>
                </div>
            )}
            {pending && canDecide && intent && (
                <form className="review-decision" onSubmit={(e) => void save(e)}>
                    <label htmlFor={`rationale-${approval.id}`}>Reason for {intent === 'APPROVED' ? 'approval' : 'requesting changes'}</label>
                    <textarea className="input" id={`rationale-${approval.id}`} rows={3} required autoFocus maxLength={4000} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you check? What should happen next?" />
                    <div className="review-actions">
                        <button className="btn btn-accent" type="submit" disabled={!note.trim() || busy}>{busy ? 'Saving…' : 'Record decision'}</button>
                        <button className="btn" type="button" onClick={() => setIntent(null)} disabled={busy}>Cancel</button>
                    </div>
                    {error && <p className="review-error" role="alert">{error}</p>}
                </form>
            )}
        </article>
    );
}
