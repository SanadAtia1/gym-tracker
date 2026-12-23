const crypto = require('node:crypto');
const { promisify } = require('node:util');
const db = require('../db.js');
const { fail } = require('./validation.js');

const scrypt = promisify(crypto.scrypt);
const sessionCookieName = 'gym_session';
const sessionDurationMs = 7 * 24 * 60 * 60 * 1000;
const verificationDurationMs = 24 * 60 * 60 * 1000;
const passwordResetDurationMs = 60 * 60 * 1000;

// A cookie that is not valid percent-encoding is kept as-is rather than
// throwing, so one malformed cookie on the domain cannot break every request.
function safeDecode(value) {
    try {
        return decodeURIComponent(value);
    } catch {
        return value;
    }
}

// Express does not parse cookies by default. This converts the Cookie header
// into a simple object so the session token can be retrieved by name.
function parseCookies(cookieHeader = '') {
    return Object.fromEntries(
        cookieHeader
            .split(';')
            .map(cookie => cookie.trim())
            .filter(cookie => cookie.includes('='))
            .map(cookie => {
                const separator = cookie.indexOf('=');
                return [
                    safeDecode(cookie.slice(0, separator)),
                    safeDecode(cookie.slice(separator + 1))
                ];
            })
    );
}

function sessionTokenFrom(req) {
    return parseCookies(req.headers.cookie)[sessionCookieName];
}

// Only a SHA-256 digest is stored in SQLite. If the database leaks, the raw
// session or verification token cannot be used directly.
function digestToken(token) {
    return crypto.createHash('sha256').update(token).digest('hex');
}

// scrypt is a password-specific key derivation function. A unique random salt
// ensures that users with the same password still have different stored hashes.
async function hashPassword(password) {
    const salt = crypto.randomBytes(16).toString('hex');
    const derivedKey = await scrypt(password, salt, 64);
    return `scrypt:${salt}:${derivedKey.toString('hex')}`;
}

// Recreate the key using the stored salt, then compare in constant time to
// avoid leaking information through comparison timing.
async function passwordMatches(password, storedHash) {
    const [algorithm, salt, hash] = String(storedHash).split(':');
    if (algorithm !== 'scrypt' || !salt || !hash) {
        return false;
    }

    const derivedKey = await scrypt(password, salt, 64);
    const storedKey = Buffer.from(hash, 'hex');
    return storedKey.length === derivedKey.length &&
        crypto.timingSafeEqual(storedKey, derivedKey);
}

// Sign-in compares against this when the email is unknown, so an unknown
// email takes as long to reject as a wrong password and response timing
// does not reveal which emails have accounts.
const dummyPasswordHash = hashPassword(crypto.randomBytes(16).toString('hex'));

async function passwordMatchesUser(password, user) {
    const storedHash = user ? user.password_hash : await dummyPasswordHash;
    const matches = await passwordMatches(password, storedHash);
    return Boolean(user) && matches;
}

// HttpOnly prevents browser JavaScript from reading the token. SameSite=Lax
// limits cross-site cookie sending, and production cookies are HTTPS-only.
// A Max-Age of 0 removes the cookie from the browser.
function writeSessionCookie(res, token, maxAgeSeconds) {
    const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
    res.setHeader(
        'Set-Cookie',
        `${sessionCookieName}=${encodeURIComponent(token)}; HttpOnly; SameSite=Lax; Path=/; Max-Age=${maxAgeSeconds}${secure}`
    );
}

function clearSessionCookie(res) {
    writeSessionCookie(res, '', 0);
}

// The browser receives the random token, while SQLite stores only its digest
// and the user it belongs to. Sessions remain valid for seven days unless a
// shorter duration is given (demo accounts).
function createAuthSession(userID, res, durationMs = sessionDurationMs) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + durationMs;

    db.prepare(`
        INSERT INTO auth_sessions (token_hash, userRef, expires_at)
        VALUES (?, ?, ?)
    `).run(digestToken(token), userID, expiresAt);

    writeSessionCookie(res, token, Math.floor(durationMs / 1000));
}

// A user can have only one active link of each kind. Creating a new link
// invalidates any older one before storing the new token digest.
function createOneTimeToken(table, userID, durationMs) {
    const token = crypto.randomBytes(32).toString('base64url');
    const expiresAt = Date.now() + durationMs;

    db.transaction(() => {
        db.prepare(`DELETE FROM ${table} WHERE userRef = ?`).run(userID);
        db.prepare(`
            INSERT INTO ${table} (token_hash, userRef, expires_at)
            VALUES (?, ?, ?)
        `).run(digestToken(token), userID, expiresAt);
    })();

    return token;
}

function createVerificationToken(userID) {
    return createOneTimeToken('email_verification_tokens', userID, verificationDurationMs);
}

// Reset links expire after one hour because they grant access to the account.
function createPasswordResetToken(userID) {
    return createOneTimeToken('password_reset_tokens', userID, passwordResetDurationMs);
}

// Resolve an unexpired session cookie to its user. Returning the split setting
// here also lets the frontend configure its day selectors after page load.
function getAuthenticatedUser(req) {
    const token = sessionTokenFrom(req);
    if (!token) {
        return undefined;
    }

    return db.prepare(`
        SELECT u.user_id, u.name, u.email, u.split_days, u.is_demo
        FROM auth_sessions a
        JOIN users u ON u.user_id = a.userRef
        WHERE a.token_hash = ? AND a.expires_at > ?
    `).get(digestToken(token), Date.now());
}

// Protected routes use req.user instead of trusting a user ID supplied by the
// client. Every later ownership check is based on this authenticated user.
function requireAuth(req, res, next) {
    const user = getAuthenticatedUser(req);
    if (!user) {
        return fail(res, 401, 'Please sign in.');
    }

    req.user = user;
    next();
}

module.exports = {
    sessionTokenFrom,
    digestToken,
    hashPassword,
    passwordMatches,
    passwordMatchesUser,
    clearSessionCookie,
    createAuthSession,
    createVerificationToken,
    createPasswordResetToken,
    getAuthenticatedUser,
    requireAuth
};
