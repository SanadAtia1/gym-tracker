require('dotenv').config();

const { assertProductionConfig } = require('./lib/config.js');
assertProductionConfig();

const path = require('node:path');
const express = require('express');
const { applyRateLimits } = require('./lib/rate-limits.js');
const { securityHeaders } = require('./lib/security-headers.js');
const { fail } = require('./lib/validation.js');
const { requireAuth } = require('./lib/auth.js');
const { schedulePurge } = require('./lib/purge.js');

const app = express();
const port = process.env.PORT || 3000;

// Behind a known reverse proxy, this lets rate limiting use the visitor's IP
// instead of treating every request as if it came from the proxy.
if (process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
}

app.disable('x-powered-by');
app.use(securityHeaders);
app.use(express.static(path.join(__dirname, 'public')));
applyRateLimits(app);
app.use(express.json());
// Express 5 leaves req.body undefined when a request has no JSON body, which
// would make every `req.body.x` in the routes throw.
app.use((req, res, next) => {
    req.body ??= {};
    next();
});

app.use('/auth', require('./routes/auth.js'));

// Every route mounted below this line requires a valid signed-in session.
app.use(requireAuth);
app.use(require('./routes/exercises.js'));
app.use(require('./routes/sessions.js'));
app.use(require('./routes/progress.js'));
app.use(require('./routes/account.js'));

// Last-resort handler, so an unexpected error always returns the usual JSON
// shape and never Express's HTML page with a stack trace. Client errors that
// body parsing raises (such as malformed JSON) keep their 4xx status.
// Express recognises an error handler by its four parameters, so `next`
// must stay even though it is unused.
app.use((error, req, res, next) => {
    const status = Number.isInteger(error.status) && error.status >= 400 && error.status < 500
        ? error.status
        : 500;
    if (status === 500) {
        console.error('Unhandled error:', error);
    }
    if (res.headersSent) {
        return next(error);
    }
    return fail(res, status, status === 500
        ? 'Something went wrong. Please try again.'
        : 'That request could not be processed.');
});

schedulePurge();

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
