const { rateLimit } = require('express-rate-limit');

// Every limiter uses a 15-minute window; only the request budget and the
// message differ.
function limiter(limit, message) {
    return rateLimit({
        windowMs: 15 * 60 * 1000,
        limit,
        standardHeaders: 'draft-8',
        legacyHeaders: false,
        message: { success: false, message }
    });
}

// Layered limits allow normal API usage while applying tighter protection to
// password endpoints, which are the most likely brute-force targets.
function applyRateLimits(app) {
    const recoveryLimiter = limiter(5, 'Too many password recovery attempts. Try again later.');

    app.use(limiter(500, 'Too many requests. Please try again shortly.'));
    app.use('/auth', limiter(20, 'Too many authentication attempts. Try again later.'));
    app.use('/auth/login', limiter(8, 'Too many sign-in attempts. Try again later.'));
    // Each demo account seeds a few hundred rows, so cap how fast one IP can make them.
    app.use('/auth/demo', limiter(5, 'Too many demo accounts started. Try again later.'));
    app.use('/auth/forgot-password', recoveryLimiter);
    app.use('/auth/reset-password', recoveryLimiter);

    // Account settings that check the current password.
    const accountPasswordLimiter = limiter(10, 'Too many password attempts. Try again later.');
    app.use('/account/password', accountPasswordLimiter);
    app.delete('/account', accountPasswordLimiter);
}

module.exports = { applyRateLimits };
