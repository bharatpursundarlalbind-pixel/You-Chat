import crypto from 'node:crypto';

interface PasscodeHashRecord {
  salt: string;
  hash: string;
}

interface RateBucket {
  count: number;
  resetAt: number;
}

export interface ApiResult {
  status: number;
  body: Record<string, unknown>;
}

const TOKEN_TTL_MS = 12 * 60 * 60 * 1000;
const EPHEMERAL_FALLBACK_SECRET = crypto.randomBytes(32).toString('hex');

// First-run in-memory hash fallback for preview environments before ADMIN_PASSCODE secret is set
let claimedPasscodeHash: PasscodeHashRecord | null = null;
const attemptBuckets = new Map<string, RateBucket>();

export function getEnvPasscode(): string {
  return (process.env.ADMIN_PASSCODE || '').trim();
}

function getSessionSecret(): string {
  const explicitSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (explicitSecret) {
    return explicitSecret;
  }
  const envPasscode = getEnvPasscode();
  if (envPasscode) {
    // Deterministic across serverless invocations when only ADMIN_PASSCODE is configured
    return crypto.createHmac('sha256', 'you-chat-admin-session-key-v1').update(envPasscode).digest('hex');
  }
  return EPHEMERAL_FALLBACK_SECRET;
}

function checkServerRateLimit(key: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  const current = attemptBuckets.get(key);
  if (!current || current.resetAt <= now) {
    attemptBuckets.set(key, { count: 1, resetAt: now + windowMs });
    return true;
  }
  if (current.count >= maxAttempts) {
    return false;
  }
  current.count += 1;
  return true;
}

function verifyEnvPasscode(submitted: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(submitted).digest();
  const digestB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function hashScryptPasscode(passcode: string): PasscodeHashRecord {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(passcode, salt, 64).toString('hex');
  return { salt, hash };
}

function verifyScryptPasscode(submitted: string, record: PasscodeHashRecord): boolean {
  const derived = crypto.scryptSync(submitted, record.salt, 64);
  const stored = Buffer.from(record.hash, 'hex');
  if (derived.length !== stored.length) return false;
  return crypto.timingSafeEqual(derived, stored);
}

function issueAdminPasscodeToken(): { token: string; expiresAt: number } {
  const expiresAt = Date.now() + TOKEN_TTL_MS;
  const nonce = crypto.randomBytes(12).toString('hex');
  const payload = Buffer.from(JSON.stringify({ role: 'passcode_admin', exp: expiresAt, nonce })).toString('base64url');
  const sig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  return { token: `${payload}.${sig}`, expiresAt };
}

function verifyAdminPasscodeToken(token: string): boolean {
  const parts = token.split('.');
  if (parts.length !== 2) return false;
  const [payload, sig] = parts;
  if (!payload || !sig) return false;

  const expectedSig = crypto.createHmac('sha256', getSessionSecret()).update(payload).digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return false;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      role?: string;
      exp?: number;
    };
    return decoded.role === 'passcode_admin' && typeof decoded.exp === 'number' && decoded.exp > Date.now();
  } catch {
    return false;
  }
}

export function getPasscodeStatusResult(): ApiResult {
  const configured = Boolean(getEnvPasscode());
  return {
    status: 200,
    body: {
      configured,
      claimed: Boolean(claimedPasscodeHash),
      ready: configured || Boolean(claimedPasscodeHash),
    },
  };
}

export function claimPasscodeResult(rawPasscode: unknown, clientIp: string): ApiResult {
  if (!checkServerRateLimit(`claim:${clientIp}`, 10, 5 * 60 * 1000)) {
    return {
      status: 429,
      body: { error: 'Too many requests. Please wait a few minutes.' },
    };
  }

  if (getEnvPasscode() || claimedPasscodeHash) {
    return {
      status: 409,
      body: { error: 'Admin password is already configured.' },
    };
  }

  const passcode = typeof rawPasscode === 'string' ? rawPasscode.trim() : '';
  if (passcode.length < 8 || passcode.length > 128) {
    return {
      status: 400,
      body: { error: 'Admin password must be between 8 and 128 characters.' },
    };
  }

  claimedPasscodeHash = hashScryptPasscode(passcode);
  const session = issueAdminPasscodeToken();
  return {
    status: 200,
    body: { ...session, claimed: true },
  };
}

export function verifyPasscodeResult(rawPasscode: unknown, clientIp: string): ApiResult {
  if (!checkServerRateLimit(`verify:${clientIp}`, 15, 5 * 60 * 1000)) {
    return {
      status: 429,
      body: { error: 'Too many password attempts. Please wait a few minutes.' },
    };
  }

  const passcode = typeof rawPasscode === 'string' ? rawPasscode.trim() : '';
  if (!passcode || passcode.length > 128) {
    return {
      status: 400,
      body: { error: 'Please enter the admin password.' },
    };
  }

  const envPasscode = getEnvPasscode();
  let valid = false;

  if (envPasscode) {
    valid = verifyEnvPasscode(passcode, envPasscode);
  } else if (claimedPasscodeHash) {
    valid = verifyScryptPasscode(passcode, claimedPasscodeHash);
  } else {
    return {
      status: 409,
      body: { error: 'Admin password has not been set up yet.' },
    };
  }

  if (!valid) {
    return {
      status: 401,
      body: { error: 'Incorrect admin password.' },
    };
  }

  const session = issueAdminPasscodeToken();
  return {
    status: 200,
    body: session,
  };
}

export function verifySessionResult(authHeader: string | undefined): ApiResult {
  const header = authHeader || '';
  const token = header.startsWith('Bearer ') ? header.slice(7).trim() : '';
  if (!token || !verifyAdminPasscodeToken(token)) {
    return {
      status: 401,
      body: { valid: false },
    };
  }
  return {
    status: 200,
    body: { valid: true },
  };
}
