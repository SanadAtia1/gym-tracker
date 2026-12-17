// Fail fast in production so a misconfigured deploy cannot accept signups
// without working email links or Secure-cookie settings.
function assertProductionConfig() {
    if (process.env.NODE_ENV !== 'production') {
        return;
    }

    const required = ['RESEND_API_KEY', 'EMAIL_FROM', 'APP_URL'];
    const missing = required.filter((name) => !process.env[name]?.trim());
    if (missing.length > 0) {
        console.error(`Missing required production env: ${missing.join(', ')}`);
        process.exit(1);
    }

    if (!process.env.APP_URL.startsWith('https://')) {
        console.error('APP_URL must start with https:// in production');
        process.exit(1);
    }

    if (process.env.TRUST_PROXY !== 'true') {
        console.warn(
            'TRUST_PROXY is not true. Behind a reverse proxy, rate limits and client IPs will be wrong.'
        );
    }
}

module.exports = { assertProductionConfig };
