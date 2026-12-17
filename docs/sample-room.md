# Multiplayer AI: model-free sample room

Try the collaboration idea without credentials, Postgres, cloud storage or a model.

1. In `contracts`, install locked dependencies and build with `npm ci && npm run build`.
2. In `frontend`, run `npm ci && npm run dev -- --host 127.0.0.1`. Open the printed loopback URL at `/demo`.
3. As Driver, attach the fictional log and request review. Open Reviewer in another tab. Approve the recheck or return for evidence.
4. Return to Driver. The local decision record reflects the reviewer’s choice. Download the labeled sample JSON.

The demo uses browser storage to share a single fictional state across tabs on the same origin. It never connects to a backend, never sends data, and accepts no personal or operational data. The role picker is not authentication. The real workbench is separate and requires its own service setup and review before pilot use.

The scenario, readings, and UI are original synthetic content. No third-party media or web fonts are used in the sample.
