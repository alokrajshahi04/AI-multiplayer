// Run after building the backend: node --test tests/model-status.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import Fastify from 'fastify';

Object.assign(process.env, {
    DATABASE_URL: 'postgresql://localhost/test', MINIO_ENDPOINT: 'localhost',
    MINIO_ROOT_USER: 'fixture', MINIO_ROOT_PASSWORD: 'fixture-only', MINIO_BUCKET: 'fixture',
    AI_ENGINE_URL: 'http://engine.test:8000/', JWT_SECRET: 'testing-only-do-not-use-00000000000000000',
});
const { governanceRoutes } = await import('../dist/governance/routes.js');
const { pool } = await import('../dist/db/pool.js');

test('model registry and runtime status stay separate and do not return credentials', async (t) => {
    const app = Fastify();
    t.after(async () => { await app.close(); await pool.end(); });
    app.decorate('authenticate', async (req) => { req.user = { sub: 'test', system_roles: ['ADMIN'] }; });
    await app.register(governanceRoutes);
    const fixture = {
        id: 'demo', model_id: 'registry-id', api_key: 'private-value', capability: 'TEXT',
        base_url: 'https://demo:private-value@local.test/v1?key=private-value',
        settings: { private: 'private-value' },
    };
    t.mock.method(pool, 'query', async () => ({ rows: [fixture] }));
    const rows = await app.inject('/api/v1/models');
    assert.equal(rows.statusCode, 200);
    assert.equal(rows.json()[0].base_url, 'https://local.test/v1');
    assert.ok(!rows.body.includes('private-value'));
    const fake = t.mock.method(globalThis, 'fetch', async (url) => {
        assert.equal(url, 'http://engine.test:8000/health');
        return Response.json({ status: 'ok', text_model: 'runtime-id', code_model: 'coder',
            vision_model: 'vision', ocr_model: 'ocr', embedding_model: 'embed', api_key: 'private-value' });
    });
    const active = await app.inject('/api/v1/models/runtime');
    assert.equal(active.statusCode, 200);
    assert.deepEqual(active.json(), { TEXT: 'runtime-id', CODE: 'coder', VISION: 'vision', OCR: 'ocr', EMBEDDING: 'embed' });
    assert.equal(fake.mock.callCount(), 1);
    fake.mock.mockImplementation(async () => Response.json({ status: 'ok' }));
    assert.equal((await app.inject('/api/v1/models/runtime')).statusCode, 503);
    fake.mock.mockImplementation(async () => { throw new Error('private-value'); });
    const error = await app.inject('/api/v1/models/runtime');
    assert.equal(error.statusCode, 503);
    assert.ok(!error.body.includes('private-value'));
});
