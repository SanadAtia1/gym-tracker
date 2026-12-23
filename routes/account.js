// Account settings for the signed-in user: profile, password, other devices,
// data export and account deletion. Mounted after requireAuth, so req.user is
// always set. A wrong current password returns 403, not 401, because the
// frontend treats 401 as an expired session and signs the user out.
const express = require('express');
const db = require('../db.js');
const { fail, stringValue, isValidPassword } = require('../lib/validation.js');
const {
    sessionTokenFrom,
    digestToken,
    hashPassword,
    passwordMatches,
    clearSessionCookie
} = require('../lib/auth.js');

const router = express.Router();
const wrongPasswordMessage = 'Your current password is incorrect.';
const demoMessage = 'Demo accounts have no password. Create your own account to use this.';

// Demo accounts have no usable password and are deleted on sign-out, so the
// password, device and deletion settings do not apply to them.
function refuseDemo(req, res, next) {
    if (req.user.is_demo) {
        return fail(res, 403, demoMessage);
    }
    next();
}

function currentTokenHash(req) {
    return digestToken(sessionTokenFrom(req) || '');
}

async function checkPassword(userId, password) {
    const row = db.prepare('SELECT password_hash FROM users WHERE user_id = ?').get(userId);
    return Boolean(row) && passwordMatches(password, row.password_hash);
}

function signOutOtherDevices(req) {
    return db.prepare(`
        DELETE FROM auth_sessions
        WHERE userRef = ? AND token_hash != ?
    `).run(req.user.user_id, currentTokenHash(req)).changes;
}

// Everything the settings panel shows when it opens.
router.get('/account', (req, res) => {
    const userId = req.user.user_id;
    const profile = db.prepare(`
        SELECT name, email, created_at, is_demo FROM users WHERE user_id = ?
    `).get(userId);
    const stats = db.prepare(`
        SELECT
            (SELECT COUNT(*) FROM sessions WHERE userRef = ?) AS workouts,
            (SELECT COUNT(*) FROM logs l
                JOIN sessions s ON s.session_id = l.sessionRef
                WHERE s.userRef = ?) AS sets,
            (SELECT COUNT(*) FROM auth_sessions
                WHERE userRef = ? AND expires_at > ?) AS devices
    `).get(userId, userId, userId, Date.now());

    return res.json({
        success: true,
        account: { ...profile, is_demo: Boolean(profile.is_demo), ...stats }
    });
});

router.patch('/account', (req, res) => {
    const name = stringValue(req.body.name).trim();
    if (!name || name.length > 80) {
        return fail(res, 400, 'Enter a name between 1 and 80 characters.');
    }

    db.prepare('UPDATE users SET name = ? WHERE user_id = ?').run(name, req.user.user_id);
    return res.json({ success: true, message: 'Name updated', name });
});

// Changing the password keeps this device signed in and signs out the rest,
// so anyone using the old password elsewhere loses access.
router.post('/account/password', refuseDemo, async (req, res) => {
    const currentPassword = stringValue(req.body.currentPassword);
    const newPassword = stringValue(req.body.newPassword);

    if (!isValidPassword(newPassword)) {
        return fail(res, 400, 'New password must be between 8 and 128 characters.');
    }
    if (!(await checkPassword(req.user.user_id, currentPassword))) {
        return fail(res, 403, wrongPasswordMessage);
    }
    if (currentPassword === newPassword) {
        return fail(res, 400, 'Choose a password different from your current one.');
    }

    const passwordHash = await hashPassword(newPassword);
    db.transaction(() => {
        db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
            .run(passwordHash, req.user.user_id);
        db.prepare('DELETE FROM password_reset_tokens WHERE userRef = ?')
            .run(req.user.user_id);
        signOutOtherDevices(req);
    })();

    return res.json({
        success: true,
        message: 'Password changed. Other devices have been signed out.'
    });
});

router.post('/account/sign-out-others', refuseDemo, (req, res) => {
    const count = signOutOtherDevices(req);
    return res.json({
        success: true,
        message: count === 0
            ? 'No other devices were signed in.'
            : `Signed out ${count} other ${count === 1 ? 'device' : 'devices'}.`
    });
});

// Spreadsheet apps run cells that start with these characters as formulas,
// so text cells that do are prefixed with an apostrophe.
function csvCell(value) {
    if (value === null || value === undefined) {
        return '';
    }
    let text = String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) {
        text = `'${text}`;
    }
    return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// One row per logged set. Sessions with no sets still get a row so their
// notes are not lost. Set numbers count up within each exercise per session.
router.get('/account/export', (req, res) => {
    const rows = db.prepare(`
        SELECT s.session_id, s.date, s.dayLogged, s.notes,
               e.exercise_id, e.exercise, l.weight, l.reps
        FROM sessions s
        LEFT JOIN logs l ON l.sessionRef = s.session_id
        LEFT JOIN exercises e ON e.exercise_id = l.exerciseRef
        WHERE s.userRef = ?
        ORDER BY s.date, s.session_id, l.log_id
    `).all(req.user.user_id);

    const setCounts = new Map();
    const lines = [['Date', 'Split day', 'Exercise', 'Set', 'Weight (lbs)', 'Reps', 'Session notes']];
    for (const row of rows) {
        let setNumber = '';
        if (row.exercise_id !== null) {
            const key = `${row.session_id}:${row.exercise_id}`;
            setNumber = (setCounts.get(key) || 0) + 1;
            setCounts.set(key, setNumber);
        }
        lines.push([row.date, row.dayLogged, row.exercise, setNumber, row.weight, row.reps, row.notes]);
    }

    const csv = lines.map((line) => line.map(csvCell).join(',')).join('\r\n');
    const today = new Date().toISOString().slice(0, 10);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="workout-history-${today}.csv"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.send(`\uFEFF${csv}\r\n`);
});

// Deleting the user cascades to sessions, sets, exercises, split days,
// login sessions and pending email links (see schema.sql).
router.delete('/account', refuseDemo, async (req, res) => {
    if (stringValue(req.body.confirm) !== 'DELETE') {
        return fail(res, 400, 'Type DELETE to confirm.');
    }
    if (!(await checkPassword(req.user.user_id, stringValue(req.body.password)))) {
        return fail(res, 403, wrongPasswordMessage);
    }

    db.prepare('DELETE FROM users WHERE user_id = ?').run(req.user.user_id);
    clearSessionCookie(res);
    return res.json({ success: true, message: 'Your account and all its data were deleted.' });
});

module.exports = router;
