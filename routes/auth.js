// Account routes: signup, email verification, sign in/out and password reset.
// Mounted at /auth, before requireAuth, so none of these need a session.
const express = require('express');
const db = require('../db.js');
const {
    fail,
    stringValue,
    normalizeEmail,
    isValidPassword
} = require('../lib/validation.js');
const {
    sessionTokenFrom,
    digestToken,
    hashPassword,
    passwordMatchesUser,
    clearSessionCookie,
    createAuthSession,
    createVerificationToken,
    createPasswordResetToken,
    getAuthenticatedUser
} = require('../lib/auth.js');
const {
    sendVerificationEmail,
    sendPasswordResetEmail,
    sendAccountExistsEmail
} = require('../lib/email.js');
const {
    demoSessionDurationMs,
    maxLiveDemoAccounts,
    countLiveDemoAccounts,
    createDemoAccount,
    deleteDemoAccount
} = require('../lib/demo.js');

const router = express.Router();
const passwordLengthMessage = 'Password must be between 8 and 128 characters.';
const invalidResetMessage = 'That password reset link is invalid or expired.';

// Create an unverified account. No login session is issued until the user
// proves ownership of the email address through the verification link.
router.post('/signup', async (req, res) => {
    const name = stringValue(req.body.name).trim();
    const email = normalizeEmail(req.body.email);
    const password = stringValue(req.body.password);

    // .invalid is a reserved domain that can never receive mail (demo accounts
    // use it), so sending a verification email there would only bounce.
    if (!name || name.length > 80 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) ||
        email.endsWith('.invalid')) {
        return fail(res, 400, 'Enter a valid name and email address.');
    }
    if (!isValidPassword(password)) {
        return fail(res, 400, passwordLengthMessage);
    }

    try {
        // Store the derived password hash, never the original password.
        const passwordHash = await hashPassword(password);

        // An unverified signup is replaced rather than refused. Otherwise
        // someone could sign up first with another person's email and a
        // password they know, then wait for the owner to verify it. Replacing
        // it also issues a new link, which cancels any earlier one.
        // A verified account gets a "you already have an account" email
        // instead, and the response is the same either way, so signup does
        // not reveal which emails have accounts.
        const registerUser = db.transaction(() => {
            const existing = db.prepare(`
                SELECT user_id, email_verified_at FROM users WHERE email = ?
            `).get(email);

            if (existing?.email_verified_at) {
                return { userId: existing.user_id, alreadyVerified: true };
            }
            if (existing) {
                db.prepare(`
                    UPDATE users
                    SET name = ?, password_hash = ?, created_at = CURRENT_TIMESTAMP
                    WHERE user_id = ?
                `).run(name, passwordHash, existing.user_id);
                return { userId: existing.user_id, alreadyVerified: false };
            }
            const result = db.prepare(`
                INSERT INTO users (name, email, password_hash)
                VALUES (?, ?, ?)
            `).run(name, email, passwordHash);
            return { userId: result.lastInsertRowid, alreadyVerified: false };
        });

        const { userId, alreadyVerified } = registerUser();
        let delivery = {};

        try {
            if (alreadyVerified) {
                const owner = db.prepare('SELECT name, email FROM users WHERE user_id = ?').get(userId);
                await sendAccountExistsEmail(owner, req);
            } else {
                const verificationToken = createVerificationToken(userId);
                delivery = await sendVerificationEmail({ name, email }, verificationToken, req);
            }
        } catch (emailError) {
            console.error('Error sending verification email:', emailError);
            return fail(
                res,
                502,
                'Account created, but the verification email could not be sent. Please try resending it.',
                { accountCreated: true }
            );
        }

        return res.status(201).json({
            success: true,
            requiresVerification: true,
            message: 'Account created. Check your email to verify it.',
            verificationUrl: delivery.verificationUrl
        });
    } catch (error) {
        console.error('Error creating account:', error);
        return fail(res, 500, 'Unable to create account.');
    }
});

// Check both the password and email-verification state before issuing a
// persistent session cookie.
router.post('/login', async (req, res) => {
    const email = normalizeEmail(req.body.email);
    const password = stringValue(req.body.password);
    const user = db.prepare('SELECT * FROM users WHERE email = ?').get(email);

    // Use the same generic response (and the same hashing time) for an unknown
    // email and a bad password so callers cannot discover which email
    // addresses have accounts.
    if (!(await passwordMatchesUser(password, user))) {
        return fail(res, 401, 'Incorrect email or password.');
    }
    if (!user.email_verified_at) {
        return fail(res, 403, 'Verify your email before signing in.', {
            requiresVerification: true
        });
    }

    createAuthSession(user.user_id, res);
    return res.json({
        success: true,
        message: 'Signed in',
        user: {
            user_id: user.user_id,
            name: user.name,
            email: user.email,
            split_days: user.split_days
        }
    });
});

// Verification is transactional: mark the user verified and consume the token
// together so the same one-time link cannot be reused.
router.get('/verify', (req, res) => {
    const token = stringValue(req.query.token);
    const tokenHash = token ? digestToken(token) : '';

    const verifyEmail = db.transaction(() => {
        const verification = db.prepare(`
            SELECT u.user_id
            FROM email_verification_tokens v
            JOIN users u ON u.user_id = v.userRef
            WHERE v.token_hash = ? AND v.expires_at > ?
        `).get(tokenHash, Date.now());

        if (!verification) {
            return undefined;
        }

        db.prepare(`
            UPDATE users
            SET email_verified_at = CURRENT_TIMESTAMP
            WHERE user_id = ?
        `).run(verification.user_id);
        db.prepare('DELETE FROM email_verification_tokens WHERE userRef = ?')
            .run(verification.user_id);

        return verification;
    });

    const user = verifyEmail();
    if (!user) {
        return res.redirect('/?verification=invalid');
    }

    createAuthSession(user.user_id, res);
    return res.redirect('/?verified=1');
});

// Always return the same outward response, even when the email is unknown or
// already verified, to avoid exposing account existence.
router.post('/resend-verification', async (req, res) => {
    const user = db.prepare(`
        SELECT user_id, name, email
        FROM users
        WHERE email = ? AND email_verified_at IS NULL AND is_demo = 0
    `).get(normalizeEmail(req.body.email));

    let verificationUrl;
    if (user) {
        try {
            const token = createVerificationToken(user.user_id);
            ({ verificationUrl } = await sendVerificationEmail(user, token, req));
        } catch (error) {
            console.error('Error resending verification email:', error);
        }
    }

    return res.json({
        success: true,
        message: 'If that unverified account exists, a new email has been sent.',
        verificationUrl
    });
});

// Generate a reset link without revealing whether the submitted email belongs
// to an account. The frontend always receives the same outward message.
router.post('/forgot-password', async (req, res) => {
    const user = db.prepare(`
        SELECT user_id, name, email
        FROM users
        WHERE email = ? AND email_verified_at IS NOT NULL AND is_demo = 0
    `).get(normalizeEmail(req.body.email));

    let resetUrl;
    if (user) {
        try {
            const token = createPasswordResetToken(user.user_id);
            ({ resetUrl } = await sendPasswordResetEmail(user, token, req));
        } catch (error) {
            console.error('Error sending password reset email:', error);
        }
    }

    return res.json({
        success: true,
        message: 'If that account exists, a password reset email has been sent.',
        resetUrl
    });
});

// Consume a valid one-time token, replace the password hash, and revoke every
// existing login session so other devices must authenticate with the new password.
router.post('/reset-password', async (req, res) => {
    const token = stringValue(req.body.token);
    const password = stringValue(req.body.password);

    if (!isValidPassword(password)) {
        return fail(res, 400, passwordLengthMessage);
    }

    const tokenHash = token ? digestToken(token) : '';
    const findResetToken = db.prepare(`
        SELECT userRef
        FROM password_reset_tokens
        WHERE token_hash = ? AND expires_at > ?
    `);
    if (!findResetToken.get(tokenHash, Date.now())) {
        return fail(res, 400, invalidResetMessage);
    }

    // Hashing is async, so the token is checked again inside the transaction
    // in case it was used or expired in the meantime.
    const passwordHash = await hashPassword(password);
    const resetPassword = db.transaction(() => {
        const currentToken = findResetToken.get(tokenHash, Date.now());
        if (!currentToken) {
            return false;
        }

        db.prepare('UPDATE users SET password_hash = ? WHERE user_id = ?')
            .run(passwordHash, currentToken.userRef);
        db.prepare('DELETE FROM password_reset_tokens WHERE userRef = ?')
            .run(currentToken.userRef);
        db.prepare('DELETE FROM auth_sessions WHERE userRef = ?')
            .run(currentToken.userRef);
        return true;
    });

    if (!resetPassword()) {
        return fail(res, 400, invalidResetMessage);
    }

    return res.json({
        success: true,
        message: 'Password updated. Sign in with your new password.'
    });
});

// Start a fresh demo account with sample workouts and sign straight into it.
router.post('/demo', (req, res) => {
    if (countLiveDemoAccounts() >= maxLiveDemoAccounts) {
        return fail(res, 503, 'The demo is busy right now. Please try again later.');
    }

    try {
        const userId = createDemoAccount();
        createAuthSession(userId, res, demoSessionDurationMs);
        const user = db.prepare(`
            SELECT user_id, name, email, split_days, is_demo FROM users WHERE user_id = ?
        `).get(userId);
        return res.status(201).json({ success: true, message: 'Welcome to the demo', user });
    } catch (error) {
        console.error('Error creating demo account:', error);
        return fail(res, 500, 'Unable to start the demo.');
    }
});

// Delete the server-side session as well as expiring the browser cookie.
// A demo account can't be signed into again, so it is deleted outright.
router.post('/logout', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (user?.is_demo) {
        deleteDemoAccount(user.user_id);
    }

    const token = sessionTokenFrom(req);
    if (token) {
        db.prepare('DELETE FROM auth_sessions WHERE token_hash = ?')
            .run(digestToken(token));
    }
    clearSessionCookie(res);
    return res.json({ success: true, message: 'Signed out' });
});

// Used on page load to restore the signed-in UI from an existing cookie.
router.get('/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    if (!user) {
        return fail(res, 401, 'Not signed in.');
    }
    return res.json({ success: true, user });
});

module.exports = router;
