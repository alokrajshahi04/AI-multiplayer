import type { ModelConfig } from '@tolti/contracts';
import { z } from 'zod';
import { env } from '../config.js';

// Map engine health metadata explicitly. Never proxy provider responses or keys.
const health = z.object({
    status: z.literal('ok'),
    text_model: z.string().trim().min(1),
    code_model: z.string().trim().min(1),
    vision_model: z.string().trim().min(1),
    ocr_model: z.string().trim().min(1),
    embedding_model: z.string().trim().min(1),
});

export async function runtimeModels() {
    try {
        const result = await fetch(env.AI_ENGINE_URL.replace(/\/$/, '') + '/health', {
            signal: AbortSignal.timeout(3000), redirect: 'error',
        });
        if (!result.ok) return null;
        const data = health.parse(await result.json());
        return { TEXT: data.text_model, CODE: data.code_model, VISION: data.vision_model,
            OCR: data.ocr_model, EMBEDDING: data.embedding_model };
    } catch {
        return null;
    }
}

export function publicModel(row: ModelConfig) {
    const { id, capability, name, provider, model_id, is_default, created_at, updated_at } = row;
    let base_url = '';
    try {
        const url = new URL(row.base_url);
        if (['http:', 'https:'].includes(url.protocol)) base_url = url.origin + url.pathname;
    } catch { /* Legacy invalid endpoint: show no URL. */ }
    return { id, capability, name, provider, model_id, is_default, created_at, updated_at,
        base_url, api_key: null, settings: {} };
}
