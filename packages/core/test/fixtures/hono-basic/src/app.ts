import { Hono } from 'hono';
const app = new Hono();
app.get('/health', (c) => c.json({ ok: true }));
app.post('/login', (c) => c.json({}));
export default app;
