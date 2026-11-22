/**
 * Central error translation.
 *
 * The browser must never surface database text, SQL, stack traces or internal
 * identifiers. Services throw AppError with a message that is safe to show; this
 * module is the single place that decides what "safe" means.
 */

export const ERROR_CODES = {
  validation: 'validation',
  permission: 'permission',
  rateLimit: 'rate_limit',
  notFound: 'not_found',
  conflict: 'conflict',
  auth: 'auth',
  network: 'network',
  unknown: 'unknown',
};

const SAFE_MESSAGES = {
  [ERROR_CODES.permission]: "You don't have permission to perform this action.",
  [ERROR_CODES.rateLimit]: 'Too many attempts. Please wait a moment before trying again.',
  [ERROR_CODES.notFound]: 'That record could not be found. It may have been removed.',
  [ERROR_CODES.conflict]: 'That record already exists. Use a different code.',
  [ERROR_CODES.auth]: 'Unable to sign in. Please check your details and try again.',
  [ERROR_CODES.network]: 'Something went wrong while connecting. Please try again.',
  [ERROR_CODES.validation]: 'Please check the information you entered.',
  [ERROR_CODES.unknown]: "We're experiencing a temporary issue. Please try again later.",
};

export class AppError extends Error {
  constructor(message, { code = ERROR_CODES.unknown, fieldErrors = null, cause } = {}) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.cause = cause;
  }
}

function isBrowserNetworkFailure(error) {
  const message = String(error?.message || '').toLowerCase();
  return (
    message.includes('failed to fetch') ||
    message.includes('networkerror') ||
    message.includes('network request failed') ||
    message.includes('load failed')
  );
}

/**
 * Our own SQL functions raise messages written for people. Everything else is
 * replaced, so a PostgREST or Postgres message can never reach the screen.
 */
function isSafeValidationMessage(message) {
  if (!message) return false;
  const lower = message.toLowerCase();
  const forbidden = [
    'sql',
    'postgres',
    'pg_',
    'relation',
    'column',
    'constraint',
    'syntax error',
    'violates',
    'duplicate key',
    'stack',
    'at character',
    'rls',
    'row-level security',
    'policy',
    'schema',
    'function public.',
  ];
  if (forbidden.some((word) => lower.includes(word))) return false;
  return message.length > 0 && message.length <= 160;
}

function codeFromError(error) {
  const code = String(error?.code || '');
  const status = Number(error?.status || 0);
  const message = String(error?.message || '');

  if (code === 'PT429' || status === 429 || /too many requests|rate limit/i.test(message)) {
    return ERROR_CODES.rateLimit;
  }
  if (code === '42501' || status === 403 || /permission denied|not authorized/i.test(message)) {
    return ERROR_CODES.permission;
  }
  if (code === 'P0002' || status === 404) return ERROR_CODES.notFound;
  if (code === '23505') return ERROR_CODES.conflict;
  if (['22023', '23514', '22P02', '23503', '23502', '22001'].includes(code)) {
    return ERROR_CODES.validation;
  }
  return null;
}

/** Convert any thrown value into an AppError with a safe message. */
export function toAppError(error, fallbackCode = ERROR_CODES.unknown) {
  if (error instanceof AppError) return error;

  if (isBrowserNetworkFailure(error)) {
    return new AppError(SAFE_MESSAGES[ERROR_CODES.network], {
      code: ERROR_CODES.network,
      cause: error,
    });
  }

  const mapped = codeFromError(error);
  if (mapped === ERROR_CODES.validation) {
    const message = String(error?.message || '');
    return new AppError(
      isSafeValidationMessage(message) ? message : SAFE_MESSAGES[ERROR_CODES.validation],
      { code: ERROR_CODES.validation, cause: error },
    );
  }
  if (mapped) {
    return new AppError(SAFE_MESSAGES[mapped], { code: mapped, cause: error });
  }

  // Auth endpoints return 400 with a generic body; never echo it.
  if (error?.status === 400 || fallbackCode === ERROR_CODES.auth) {
    return new AppError(SAFE_MESSAGES[ERROR_CODES.auth], {
      code: ERROR_CODES.auth,
      cause: error,
    });
  }

  return new AppError(SAFE_MESSAGES[fallbackCode] || SAFE_MESSAGES[ERROR_CODES.unknown], {
    code: fallbackCode,
    cause: error,
  });
}

export function getErrorMessage(error) {
  return toAppError(error).message;
}

/** Diagnostics stay in the console and never include payloads or secrets. */
export function logDiagnostic(scope, error) {
  if (!import.meta.env.DEV) return;
  const safe = {
    scope,
    code: error?.code ?? null,
    status: error?.status ?? null,
    name: error?.name ?? null,
  };
  console.error('[ParkEase]', safe);
}

/**
 * Only same-origin absolute paths are allowed as post-login destinations.
 * Blocks "//evil.test", "https://…", "javascript:…" and backslash tricks.
 */
export function safeRedirectPath(value) {
  if (typeof value !== 'string') return null;
  const path = value.trim();
  if (!path.startsWith('/')) return null;
  if (path.startsWith('//') || path.includes('\\')) return null;
  if (path.startsWith('/login') || path.startsWith('/register')) return null;
  return path.length <= 300 ? path : null;
}
