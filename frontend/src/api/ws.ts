import { useEffect, useRef, useState } from 'react';
import type { WSServerMessage } from '@tolti/contracts';
import { getAccessToken } from './client';

export type WSEvent = WSServerMessage & { ts: string; _id: number };

export function useTaskSocket(taskId: string | null, enabled: boolean = true) {
    const [connected, setConnected] = useState(false);
    const [events, setEvents] = useState<WSEvent[]>([]);
    const [attempt, setAttempt] = useState(0);
    const wsRef = useRef<WebSocket | null>(null);
    const sequence = useRef(0);

    useEffect(() => {
        setConnected(false);
        setEvents([]);
        if (!taskId || !enabled) return;
        let stopped = false;
        let terminal = false;
        let delay = 600;
        let retryTimer: number | undefined;
        let pingTimer: number | undefined;

        function connect() {
            if (stopped || terminal || !navigator.onLine || wsRef.current) return;
            const token = getAccessToken();
            if (!token) return;
            const url = new URL(`/ws/tasks/${taskId}`, location.origin);
            url.protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
            url.searchParams.set('token', token);
            const ws = new WebSocket(url);
            wsRef.current = ws;
            const current = () => !stopped && wsRef.current === ws;
            ws.onopen = () => {
                if (!current()) return;
                pingTimer = window.setInterval(() => {
                    if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'ping', payload: { ts: Date.now() } }));
                }, 25_000);
            };
            ws.onmessage = (message) => {
                if (!current()) return;
                try {
                    const env = JSON.parse(message.data) as WSEvent;
                    if (env.type === 'hello:ok') {
                        delay = 600;
                        setConnected(true);
                    }
                    if (env.type === 'error' && (env.payload.code === 'NOT_FOUND' || env.payload.code === 'UNAUTHORIZED')) {
                        terminal = true;
                        setConnected(false);
                    }
                    if (env.type === 'pong') return;
                    const event = { ...env, _id: ++sequence.current };
                    setEvents((cur) => [...cur, event].slice(-120));
                } catch { /* ignore malformed event */ }
            };
            ws.onclose = () => {
                if (!current()) return;
                window.clearInterval(pingTimer);
                setConnected(false);
                wsRef.current = null;
                if (!terminal && navigator.onLine) {
                    retryTimer = window.setTimeout(connect, delay);
                    delay = Math.min(delay * 2, 8000);
                }
            };
            ws.onerror = () => { if (current()) setConnected(false); };
        }
        const offline = () => {
            window.clearTimeout(retryTimer);
            window.clearInterval(pingTimer);
            setConnected(false);
            const socket = wsRef.current;
            wsRef.current = null;
            socket?.close();
        };
        const online = () => {
            window.clearTimeout(retryTimer);
            delay = 600;
            connect();
        };
        window.addEventListener('offline', offline);
        window.addEventListener('online', online);
        connect();
        return () => {
            window.removeEventListener('offline', offline);
            window.removeEventListener('online', online);
            stopped = true;
            window.clearTimeout(retryTimer);
            window.clearInterval(pingTimer);
            const ws = wsRef.current;
            wsRef.current = null;
            ws?.close();
        };
    }, [taskId, enabled, attempt]);

    function send(msg: unknown) {
        const ws = wsRef.current;
        if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg));
    }

    return { connected, events, send, reconnect: () => setAttempt((n) => n + 1) };
}
