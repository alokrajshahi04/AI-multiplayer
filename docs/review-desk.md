# Human review in a shared room

This uses signed-in users in the real workbench. It is separate from the account-free example at `/demo` and does not ask a model to decide.

1. Run the stack locally using the [root README](../README.md), using fictional information. Never expose development seed accounts to the Internet.
2. The driver opens or creates a shared room. Under the people control, add a teammate from the same workspace and assign them the room **Reviewer** role. In another browser profile, the teammate signs in and opens that room.
3. Open **Review desk**. Give the request a short question, then write the observation, point to a document by name, and say what needs checking. Send it for review.
4. The reviewer chooses **Approve** or **Request changes**, enters a rationale, and records the decision. A signed-in member without review permission cannot decide. In a shared room the person who requested human review cannot decide their own request.
5. Both clients see the result. Refresh or reopen the room to check the evidence text, outcome and reviewer name are still there. If a connection drops, the live badge shows that and the room refreshes saved reviews on reconnect. Decisions are saved to the database; the browser sample's data is not used here.

## Cloudflare readiness

The static frontend builds to `frontend/dist` with `npm ci && npm run build` after building `contracts`. It can be served as a single-page app. Static hosting alone does **not** turn it into a working multiplayer service. It expects same-origin `/api`, `/ws`, and `/health` routes for the Node/Fastify backend (including the WebSocket upgrade). To deploy the current architecture, run that backend and PostgreSQL with pgvector on compatible infrastructure; full file upload also requires the configured S3-compatible store and inference requires an engine/model. Use a tested reverse proxy to join these routes with the frontend. TLS, real account provisioning, object storage settings and persistence/backups would need deployment verification. The current Fastify server and in-process broadcaster have not been ported or tested on Cloudflare Workers, and multiple backend replicas will not share their in-process live events.
