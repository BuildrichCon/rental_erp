import dotenv from 'dotenv';
dotenv.config();

// Secrets that are published in this repository (code / docker-compose defaults).
// Anyone who has read the repo can forge login tokens signed with these.
const KNOWN_DEFAULT_JWT_SECRETS = new Set([
  'buildrich_super_secret_jwt_key_2026_india',
  'buildrich_production_jwt_secret_key_change_in_env',
]);
const LEGACY_FALLBACK_JWT_SECRET = 'buildrich_super_secret_jwt_key_2026_india';

const envJwtSecret = process.env.JWT_SECRET?.trim();

const splitList = (value?: string) =>
  (value || '')
    .split(',')
    .map((v) => v.trim())
    .filter(Boolean);

export const config = {
  port: parseInt(process.env.PORT || '4000', 10),

  // The fallback is kept only so an existing deployment without JWT_SECRET does not
  // suddenly log every user out; server.ts warns loudly at startup when it is in use.
  jwtSecret: envJwtSecret || LEGACY_FALLBACK_JWT_SECRET,
  // Zero-downtime rotation: tokens signed with any of these are still accepted until they
  // expire (JWT_EXPIRES_IN), while all NEW tokens are signed with JWT_SECRET.
  jwtPreviousSecrets: splitList(process.env.JWT_PREVIOUS_SECRETS),
  jwtSecretIsInsecure: !envJwtSecret || KNOWN_DEFAULT_JWT_SECRETS.has(envJwtSecret) || envJwtSecret.length < 32,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',

  nodeEnv: process.env.NODE_ENV || 'development',

  // Comma-separated list of extra allowed browser origins. "*" explicitly allows every origin.
  // When unset, only the built-in Buildrich / localhost origins are allowed (see app.ts).
  corsOrigins: splitList(process.env.CORS_ORIGIN),

  redisUrl: process.env.REDIS_URL || 'redis://localhost:6379',
};
