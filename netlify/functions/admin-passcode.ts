import {
  claimPasscodeResult,
  getPasscodeStatusResult,
  verifyPasscodeResult,
  verifySessionResult,
} from '../../server/adminPasscode.ts';

function jsonResponse(status: number, body: Record<string, unknown>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
    },
  });
}

function getClientIp(req: Request): string {
  const nfIp = req.headers.get('x-nf-client-connection-ip');
  if (nfIp) {
    return nfIp.trim();
  }
  const forwarded = req.headers.get('x-forwarded-for');
  if (forwarded) {
    return forwarded.split(',')[0].trim();
  }
  return 'unknown';
}

function getAction(req: Request): string {
  const url = new URL(req.url);
  const queryAction = url.searchParams.get('action');
  if (queryAction) {
    return queryAction;
  }
  const segments = url.pathname.split('/').filter(Boolean);
  return segments[segments.length - 1] || '';
}

export default async function handler(req: Request): Promise<Response> {
  const action = getAction(req);
  const method = req.method.toUpperCase();

  if (action === 'status' && method === 'GET') {
    const result = getPasscodeStatusResult();
    return jsonResponse(result.status, result.body);
  }

  if (action === 'session' && method === 'GET') {
    const result = verifySessionResult(req.headers.get('authorization') ?? undefined);
    return jsonResponse(result.status, result.body);
  }

  if (action === 'claim' && method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as { passcode?: unknown };
    const result = claimPasscodeResult(body.passcode, getClientIp(req));
    return jsonResponse(result.status, result.body);
  }

  if (action === 'verify' && method === 'POST') {
    const body = (await req.json().catch(() => ({}))) as { passcode?: unknown };
    const result = verifyPasscodeResult(body.passcode, getClientIp(req));
    return jsonResponse(result.status, result.body);
  }

  return jsonResponse(404, { error: 'Not found' });
}
