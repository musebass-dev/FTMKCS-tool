import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import {
  handleAiGenerate,
  handleAiStatus,
  handleProductsSync,
} from './server/apiCore.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/ai/status', (_req, res) => {
    res.json(handleAiStatus());
  });

  app.get('/api/products/sync', async (_req, res) => {
    const result = await handleProductsSync();
    res.status(result.status).json(result.payload);
  });

  app.post('/api/ai/generate', async (req, res) => {
    const result = await handleAiGenerate(req.body);
    res.status(result.status).json(result.payload);
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (fs.existsSync(distPath) &&
      process.env.VITE_DEV !== 'true' &&
      process.argv[1]?.endsWith('dist'));

  if (!isProd && process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`富蘭克林華美行銷推廣工作站已啟動於 http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Server startup failed:', err);
  process.exit(1);
});
