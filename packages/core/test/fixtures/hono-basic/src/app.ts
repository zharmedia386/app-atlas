import { Hono } from 'hono';
const app = new Hono();
app.get('/health', (c) => c.json({ ok: true }));
app.post('/login', (c) => c.json({}));
// .on() has a different signature (method first) — adapter must ignore it
app.on('GET', '/legacy', (c) => c.json({}));
export default app;
