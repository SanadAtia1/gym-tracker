// Browser-side protections sent with every response.
// - The CSP allows only this site's own scripts, styles and data. The frontend
//   has no inline scripts, inline style attributes or third-party assets; the
//   one data: URL is the select arrow icon in controls.css.
// - frame-ancestors / X-Frame-Options stop other sites embedding the app
//   (clickjacking).
// - HSTS is sent only in production, where the site is HTTPS-only.
const contentSecurityPolicy = [
    "default-src 'self'",
    "img-src 'self' data:",
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'"
].join('; ');

function securityHeaders(req, res, next) {
    res.setHeader('Content-Security-Policy', contentSecurityPolicy);
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'same-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin');
    if (process.env.NODE_ENV === 'production') {
        res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
}

module.exports = { securityHeaders };
