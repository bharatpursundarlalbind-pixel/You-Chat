import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import express, { type Request, type Response } from 'express';
import {
  claimPasscodeResult,
  getPasscodeStatusResult,
  verifyPasscodeResult,
  verifySessionResult,
} from './server/adminPasscode.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';

function getClientIp(req: Request): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.socket.remoteAddress || 'unknown';
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.use(express.json({ limit: '64kb' }));

  app.get('/api/admin/passcode/status', (_req: Request, res: Response) => {
    const result = getPasscodeStatusResult();
    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/passcode/claim', (req: Request, res: Response) => {
    const result = claimPasscodeResult(req.body?.passcode, getClientIp(req));
    res.status(result.status).json(result.body);
  });

  app.post('/api/admin/passcode/verify', (req: Request, res: Response) => {
    const result = verifyPasscodeResult(req.body?.passcode, getClientIp(req));
    res.status(result.status).json(result.body);
  });

  app.get('/api/admin/passcode/session', (req: Request, res: Response) => {
    const result = verifySessionResult(req.headers.authorization);
    res.status(result.status).json(result.body);
  });

  const httpServer = http.createServer(app);

  if (!IS_PROD) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: disableHmr ? false : { server: httpServer },
        ws: { server: httpServer },
        watch: null,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`YOU CHAT server listening on port ${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
