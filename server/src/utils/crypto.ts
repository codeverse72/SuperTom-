import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';

export interface TokenPayload {
  userId: string;
  telegramId: string;
  username?: string;
}

/**
 * Signs a JWT Access Token.
 */
export function signAccessToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    expiresIn: env.JWT_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

/**
 * Signs a JWT Refresh Token for session rotation.
 */
export function signRefreshToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_REFRESH_SECRET, {
    expiresIn: env.JWT_REFRESH_EXPIRES_IN as jwt.SignOptions['expiresIn'],
  });
}

/**
 * Verifies and decodes a JWT Access Token.
 */
export function verifyAccessToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.JWT_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Verifies and decodes a JWT Refresh Token.
 */
export function verifyRefreshToken(token: string): TokenPayload | null {
  try {
    return jwt.verify(token, env.JWT_REFRESH_SECRET) as TokenPayload;
  } catch {
    return null;
  }
}

/**
 * Generates a cryptographically secure random uniform float [0, 1).
 */
export function secureRandomFloat(): number {
  const randomBuffer = crypto.randomBytes(4);
  const randomUint32 = randomBuffer.readUInt32LE(0);
  return randomUint32 / 0x100000000;
}

/**
 * Hashes a string using SHA-256 for session token storage.
 */
export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

/**
 * Validates TRON TRC20 Wallet Address format.
 * Must start with 'T', contain valid Base58 characters, and be exactly 34 characters long.
 */
export function isValidTronAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  const trimmed = address.trim();
  const tronRegex = /^T[1-9A-HJ-NP-za-km-z]{33}$/;
  return tronRegex.test(trimmed);
}

/**
 * Validates TON (The Open Network) Wallet Address format.
 * Standard user-friendly addresses start with EQ or UQ and are 48 base64/base64url characters,
 * or raw format (-1:hex or 0:hex).
 */
export function isValidTonAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  const trimmed = address.trim();
  const tonRegex = /^(EQ|UQ)[a-zA-Z0-9_-]{46}$|^(-1|0):[0-9a-fA-F]{64}$/;
  return tonRegex.test(trimmed);
}

/**
 * Validates BEP20 (Binance Smart Chain) / EVM Wallet Address format.
 * Starts with 0x followed by 40 hex characters.
 */
export function isValidBscAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  const trimmed = address.trim();
  const bscRegex = /^0x[a-fA-F0-9]{40}$/;
  return bscRegex.test(trimmed);
}

/**
 * Validates Solana Wallet Address format.
 * Base58 string between 32 and 44 characters long.
 */
export function isValidSolanaAddress(address: string): boolean {
  if (!address || typeof address !== 'string') return false;
  const trimmed = address.trim();
  const solRegex = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
  return solRegex.test(trimmed);
}

/**
 * Validates wallet address according to the chosen blockchain network or currency.
 */
export function validateNetworkAddress(networkOrCurrency: string, address: string): { isValid: boolean; error?: string } {
  if (!address || typeof address !== 'string') {
    return { isValid: false, error: 'Wallet address is required' };
  }
  const trimmed = address.trim();
  const norm = networkOrCurrency.toUpperCase();

  // TRON-based (TRC20, TRX)
  if (norm === 'TRC20' || norm === 'TRON' || norm === 'TRX' || norm.includes('TRC20')) {
    if (!isValidTronAddress(trimmed)) {
      return { isValid: false, error: 'Invalid TRON address. TRON addresses start with "T" and contain 34 characters.' };
    }
    return { isValid: true };
  }

  // TON-based (TON, GRAM)
  if (norm === 'TON' || norm === 'GRAM' || norm.includes('TON')) {
    if (!isValidTonAddress(trimmed)) {
      return { isValid: false, error: 'Invalid TON address. Must be a valid 48-character TON address starting with EQ or UQ.' };
    }
    return { isValid: true };
  }

  // EVM-based (BEP20, BNB, BASE, ETH, USDC)
  if (norm === 'BEP20' || norm === 'BNB' || norm === 'BASE' || norm.includes('BEP20') || norm.includes('BASE')) {
    if (!isValidBscAddress(trimmed)) {
      return { isValid: false, error: `Invalid ${networkOrCurrency} address. Must be a valid 42-character address starting with 0x.` };
    }
    return { isValid: true };
  }

  // Solana-based (SOL)
  if (norm === 'SOL' || norm === 'SOLANA' || norm.includes('SOL')) {
    if (!isValidSolanaAddress(trimmed)) {
      return { isValid: false, error: 'Invalid Solana address. Must be a valid 32-44 character Base58 address.' };
    }
    return { isValid: true };
  }

  // Default fallback check (accepts any valid address among the 4 families)
  if (isValidTronAddress(trimmed) || isValidTonAddress(trimmed) || isValidBscAddress(trimmed) || isValidSolanaAddress(trimmed)) {
    return { isValid: true };
  }

  return { isValid: false, error: `Invalid wallet address for ${networkOrCurrency}.` };
}

export interface AdminTokenPayload {
  adminId: string;
  email: string;
  role: 'SUPER_ADMIN' | 'ADMIN' | 'SUPPORT';
  tokenType?: 'ADMIN_ACCESS';
}

const ADMIN_JWT_AUDIENCE = 'supertom-admin';
const ADMIN_JWT_ISSUER = 'supertom-backend';

/**
 * Derives a domain-separated signing key for Admin JWTs from JWT_SECRET
 * so player access tokens cannot be replayed against Admin endpoints.
 */
function getAdminJwtSecret(): string {
  const explicitAdminSecret = process.env.ADMIN_JWT_SECRET?.trim();
  if (explicitAdminSecret && explicitAdminSecret.length >= 32) {
    return explicitAdminSecret;
  }
  return crypto.createHmac('sha256', env.JWT_SECRET).update('supertom-admin-jwt-domain-v1').digest('hex');
}

/**
 * Hashes a plain-text password using PBKDF2 with a random salt.
 * Returns salt:hash format.
 */
export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
  return `${salt}:${hash}`;
}

/**
 * Non-blocking PBKDF2 password hash using libuv worker threads.
 */
export function hashPasswordAsync(password: string): Promise<string> {
  const salt = crypto.randomBytes(16).toString('hex');
  return new Promise((resolve, reject) => {
    crypto.pbkdf2(password, salt, 100000, 64, 'sha512', (err, derivedKey) => {
      if (err) {
        reject(err);
        return;
      }
      resolve(`${salt}:${derivedKey.toString('hex')}`);
    });
  });
}

/**
 * Verifies a plain-text password against a stored salt:hash string.
 */
export function verifyPassword(password: string, storedHash: string): boolean {
  try {
    const [salt, originalHash] = storedHash.split(':');
    if (!salt || !originalHash) return false;
    const computedHash = crypto.pbkdf2Sync(password, salt, 100000, 64, 'sha512').toString('hex');
    return crypto.timingSafeEqual(Buffer.from(computedHash, 'hex'), Buffer.from(originalHash, 'hex'));
  } catch {
    return false;
  }
}

/**
 * Non-blocking PBKDF2 password verification so admin logins never block the Node event loop.
 */
export function verifyPasswordAsync(password: string, storedHash: string): Promise<boolean> {
  return new Promise((resolve) => {
    try {
      const [salt, originalHash] = storedHash.split(':');
      if (!salt || !originalHash) {
        resolve(false);
        return;
      }
      crypto.pbkdf2(password, salt, 100000, 64, 'sha512', (err, derivedKey) => {
        if (err) {
          resolve(false);
          return;
        }
        try {
          const originalBuf = Buffer.from(originalHash, 'hex');
          if (derivedKey.length !== originalBuf.length) {
            resolve(false);
            return;
          }
          resolve(crypto.timingSafeEqual(derivedKey, originalBuf));
        } catch {
          resolve(false);
        }
      });
    } catch {
      resolve(false);
    }
  });
}

/**
 * Signs a domain-separated Admin JWT token.
 */
export function signAdminToken(payload: AdminTokenPayload): string {
  return jwt.sign(
    {
      adminId: payload.adminId,
      email: payload.email,
      role: payload.role,
      tokenType: 'ADMIN_ACCESS',
    },
    getAdminJwtSecret(),
    {
      expiresIn: '24h',
      audience: ADMIN_JWT_AUDIENCE,
      issuer: ADMIN_JWT_ISSUER,
    }
  );
}

/**
 * Verifies a domain-separated Admin JWT token.
 */
export function verifyAdminToken(token: string): AdminTokenPayload | null {
  try {
    const decoded = jwt.verify(token, getAdminJwtSecret(), {
      audience: ADMIN_JWT_AUDIENCE,
      issuer: ADMIN_JWT_ISSUER,
    }) as AdminTokenPayload;
    if (decoded && decoded.adminId && decoded.role && decoded.tokenType === 'ADMIN_ACCESS') {
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}


