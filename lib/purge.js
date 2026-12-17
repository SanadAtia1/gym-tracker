const db = require('../db.js');
const { deleteUnusedExercisesSql } = require('./queries.js');
const { demoAccountTtlHours } = require('./demo.js');

// Unverified accounts are removed after this long so an abandoned signup
// does not block that email forever.
const unverifiedAccountTtlDays = 7;

// Remove expired sessions and tokens, abandoned unverified accounts, expired
// demo accounts, and exercises that are on no day and have no history.
function purgeStaleRecords() {
    const now = Date.now();
    try {
        const purge = db.transaction(() => ({
            sessions: db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(now).changes,
            verificationTokens: db.prepare('DELETE FROM email_verification_tokens WHERE expires_at <= ?').run(now).changes,
            resetTokens: db.prepare('DELETE FROM password_reset_tokens WHERE expires_at <= ?').run(now).changes,
            unverifiedUsers: db.prepare(`
                DELETE FROM users
                WHERE email_verified_at IS NULL
                  AND created_at < datetime('now', ?)
            `).run(`-${unverifiedAccountTtlDays} days`).changes,
            demoUsers: db.prepare(`
                DELETE FROM users
                WHERE is_demo = 1
                  AND created_at < datetime('now', ?)
            `).run(`-${demoAccountTtlHours} hours`).changes,
            unusedExercises: db.prepare(deleteUnusedExercisesSql).run().changes
        }));
        const counts = purge();
        const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
        if (total > 0) {
            console.log('Purged stale records:', counts);
        }
    } catch (error) {
        console.error('Error purging stale records:', error);
    }
}

// Run once at startup, then hourly.
function schedulePurge() {
    purgeStaleRecords();
    setInterval(purgeStaleRecords, 60 * 60 * 1000).unref();
}

module.exports = { schedulePurge };
