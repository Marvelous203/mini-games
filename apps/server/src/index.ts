import http from 'node:http';
import crypto from 'node:crypto';
import express from 'express';
import cors from 'cors';
import { WebSocketServer } from 'ws';
import { RoomConfigSchema, type ContentBundle } from '@cbg/schema';
import { simulateGames, validateContentBundle } from '@cbg/game-engine';
import { ContentStore } from './contentStore.js';
import { RoomManager } from './roomManager.js';

const PORT = Number(process.env.PORT ?? 3001);
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD ?? 'admin123';

const app = express();
app.use(cors());
app.use(express.json({ limit: '2mb' }));

const contentStore = new ContentStore();
const roomManager = new RoomManager(contentStore);
const adminTokens = new Set<string>();

function requireAdmin(
  req: express.Request,
  res: express.Response,
  next: express.NextFunction
): void {
  const token = req.header('x-admin-token');
  if (!token || !adminTokens.has(token)) {
    res.status(401).json({ error: 'Unauthorized: vui lòng đăng nhập Admin.' });
    return;
  }
  next();
}

app.get('/health', (_req, res) => {
  res.json({ ok: true, service: 'cbg-server', time: new Date().toISOString() });
});

app.get('/api/content/published', (_req, res) => {
  res.json(contentStore.getPublished());
});

app.post('/api/rooms', (req, res) => {
  try {
    const created = roomManager.createRoom(req.body ?? {});
    res.status(201).json(created);
  } catch (err) {
    res.status(400).json({
      error: err instanceof Error ? err.message : 'Cấu hình phòng không hợp lệ.',
    });
  }
});

app.get('/api/rooms/:code', (req, res) => {
  const summary = roomManager.getRoomSummary(req.params.code);
  if (!summary) {
    res.status(404).json({ error: 'Không tìm thấy phòng.' });
    return;
  }
  res.json(summary);
});

// Admin Auth & Content APIs
app.post('/api/admin/login', (req, res) => {
  const password = String(req.body?.password ?? '');
  if (password !== ADMIN_PASSWORD) {
    res.status(401).json({ error: 'Sai mật khẩu quản trị.' });
    return;
  }
  const token = crypto.randomBytes(24).toString('hex');
  adminTokens.add(token);
  res.json({ token });
});

app.get('/api/admin/content', requireAdmin, (_req, res) => {
  res.json({
    draft: contentStore.getDraft(),
    published: contentStore.getPublished(),
    history: contentStore.getHistory(),
  });
});

app.put('/api/admin/content/draft', requireAdmin, (req, res) => {
  const result = contentStore.updateDraft(req.body as ContentBundle);
  if (!result.ok) {
    res.status(400).json({ error: 'Dữ liệu không hợp lệ', errors: result.errors });
    return;
  }
  res.json({ draft: result.draft });
});

app.post('/api/admin/content/validate', requireAdmin, (req, res) => {
  const result = validateContentBundle(req.body as ContentBundle);
  res.json(result);
});

app.post('/api/admin/content/publish', requireAdmin, (_req, res) => {
  const result = contentStore.publishDraft();
  if (!result.ok) {
    res.status(400).json({ error: 'Không thể xuất bản', errors: result.errors });
    return;
  }
  res.json({ published: result.published });
});

app.post('/api/admin/content/rollback/:version', requireAdmin, (req, res) => {
  const version = Number(req.params.version);
  const result = contentStore.rollbackToVersion(version);
  if (!result.ok) {
    res.status(404).json({ error: 'Không tìm thấy phiên bản.' });
    return;
  }
  res.json({ published: result.published });
});

app.post('/api/admin/simulate', requireAdmin, (req, res) => {
  try {
    const bundle = (req.body?.bundle as ContentBundle) ?? contentStore.getDraft();
    const config = RoomConfigSchema.parse(req.body?.config);
    const count = Math.min(300, Math.max(10, Number(req.body?.count ?? 100)));
    const summary = simulateGames(bundle, config, count);
    res.json(summary);
  } catch (err) {
    res.status(400).json({ error: err instanceof Error ? err.message : 'Lỗi mô phỏng' });
  }
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (socket) => {
  socket.on('message', (data) => {
    roomManager.handleMessage(socket, data.toString());
  });
  socket.on('close', () => {
    roomManager.handleDisconnect(socket);
  });
});

server.listen(PORT, () => {
  console.log(`CÁI ĐÙNGG server listening on http://localhost:${PORT}`);
});
