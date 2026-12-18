import type { IncomingMessage, ServerResponse } from 'node:http';
import {
  claimPasscodeResult,
  getPasscodeStatusResult,
  verifyPasscodeResult,
  verifySessionResult,
} from '../../../server/adminPasscode.ts';

interface VercelLikeRequest extends IncomingMessage {
  body?: unknown;
  query?: Record<string, string | string[] | undefined>;
}

function sendJson(res: ServerResponse, status: number, body: Record<string, unknown>): void {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.end(JSON.stringify(body));
}

function getClientIp(req: IncomingMessage): string {
  const forwarded = req.headers['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  if (Array.isArray(forwarded) && forwarded.length > 0) {
    return forwarded[0].trim();
  }
  return req.socket?.remoteAddress || 'unknown';
}

function getAction(req: VercelLikeRequest): string {
  const q = req.query?.action;
  if (typeof q === 'string' && q.length > 0) {
    return q;
  }
  if (Array.isArray(q) && q[0]) {
    return q[0];
  }
  const pathname = (req.url || '').split('?')[0];
  const segments = pathname.split('/').filter(Boolean);
  return segments[segments.length - 1] || '';
}

async function readJsonBody(req: VercelLikeRequest): Promise<Record<string, unknown>> {
  if (req.body && typeof req.body === 'object' && !Buffer.isBuffer(req.body)) {
    return req.body as Record<string, unknown>;
  }
  if (typeof req.body === 'string') {
    try {
      return JSON.parse(req.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }

  return await new Promise((resolve) => {
    let raw = '';
    let size = 0;
    req.on('data', (chunk: Buffer) => {
      size += chunk.length;
      if (size <= 64 * 1024) {
        raw += chunk.toString('utf8');
      }
    });
    req.on('end', () => {
      if (!raw.trim()) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(raw) as Record<string, unknown>);
      } catch {
        resolve({});
      }
    });
    req.on('error', () => resolve({}));
  });
}

export default async function handler(req: VercelLikeRequest, res: ServerResponse): Promise<void> {
  const action = getAction(req);
  const method = (req.method || 'GET').toUpperCase();

  if (action === 'status' && method === 'GET') {
    const result = getPasscodeStatusResult();
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'session' && method === 'GET') {
    const authHeader = typeof req.headers.authorization === 'string' ? req.headers.authorization : '';
    const result = verifySessionResult(authHeader);
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'claim' && method === 'POST') {
    const body = await readJsonBody(req);
    const result = claimPasscodeResult(body.passcode, getClientIp(req));
    sendJson(res, result.status, result.body);
    return;
  }

  if (action === 'verify' && method === 'POST') {
    const body = await readJsonBody(req);
    const result = verifyPasscodeResult(body.passcode, getClientIp(req));
    sendJson(res, result.status, result.body);
    return;
  }

  sendJson(res, 404, { error: 'Not found' });
}
