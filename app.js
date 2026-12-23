require('dotenv').config();

const { assertProductionConfig } = require('./lib/config.js');
assertProductionConfig();

const express = require('express');
const { applyRateLimits } = require('./lib/rate-limits.js');
const { requireAuth } = require('./lib/auth.js');
const { schedulePurge } = require('./lib/purge.js');

const app = express();
const port = process.env.PORT || 3000;

// Behind a known reverse proxy, this lets rate limiting use the visitor's IP
// instead of treating every request as if it came from the proxy.
if (process.env.TRUST_PROXY === 'true') {
    app.set('trust proxy', 1);
}

app.use(express.static('public'));
app.use(express.json());
applyRateLimits(app);

app.use('/auth', require('./routes/auth.js'));

// Every route mounted below this line requires a valid signed-in session.
app.use(requireAuth);
app.use(require('./routes/exercises.js'));
app.use(require('./routes/sessions.js'));
app.use(require('./routes/progress.js'));
app.use(require('./routes/account.js'));

schedulePurge();

app.listen(port, () => {
    console.log(`Server is running on port ${port}`);
});
