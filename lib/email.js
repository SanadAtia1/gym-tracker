// Names are inserted into HTML email content, so escape HTML special characters
// to prevent user input from becoming markup.
function escapeHtml(value) {
    return String(value)
        .replaceAll('&', '&amp;')
        .replaceAll('<', '&lt;')
        .replaceAll('>', '&gt;')
        .replaceAll('"', '&quot;')
        .replaceAll("'", '&#039;');
}

function appBaseUrl(req) {
    return process.env.APP_URL || `${req.protocol}://${req.get('host')}`;
}

// Shared sender for every transactional email. In production this goes
// through Resend. In development there is no provider, so the link is logged
// and returned to the frontend, which keeps the whole flow testable locally.
async function sendLinkEmail({ to, subject, heading, intro, buttonLabel, url, footer }) {
    if (!process.env.RESEND_API_KEY) {
        if (process.env.NODE_ENV === 'production') {
            throw new Error('RESEND_API_KEY is required in production');
        }
        console.log(`Development link for ${to} (${subject}): ${url}`);
        return { devUrl: url };
    }

    const response = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        // A stalled provider should fail the request, not leave it hanging.
        signal: AbortSignal.timeout(10_000),
        headers: {
            Authorization: `Bearer ${process.env.RESEND_API_KEY}`,
            'Content-Type': 'application/json'
        },
        body: JSON.stringify({
            from: process.env.EMAIL_FROM || 'Gym Tracker <onboarding@resend.dev>',
            to: [to],
            subject,
            html: `
                <div style="font-family:Arial,sans-serif;color:#171717">
                    <h1>${heading}</h1>
                    <p>${intro}</p>
                    <p>
                        <a href="${url}"
                           style="display:inline-block;padding:12px 20px;border-radius:8px;background:#FFDB58;color:#171717;text-decoration:none;font-weight:700">
                            ${buttonLabel}
                        </a>
                    </p>
                    <p>${footer}</p>
                </div>
            `
        })
    });

    if (!response.ok) {
        const details = await response.text();
        throw new Error(`Resend rejected "${subject}": ${response.status} ${details}`);
    }

    return {};
}

async function sendVerificationEmail(user, token, req) {
    const url = `${appBaseUrl(req)}/auth/verify?token=${encodeURIComponent(token)}`;
    const { devUrl } = await sendLinkEmail({
        to: user.email,
        subject: 'Verify your Gym Tracker account',
        heading: `Welcome, ${escapeHtml(user.name)}!`,
        intro: 'Verify your email to finish setting up your Gym Tracker account.',
        buttonLabel: 'Verify email',
        url,
        footer: 'This link expires in 24 hours.'
    });
    return { verificationUrl: devUrl };
}

async function sendPasswordResetEmail(user, token, req) {
    const url = `${appBaseUrl(req)}/?resetToken=${encodeURIComponent(token)}`;
    const { devUrl } = await sendLinkEmail({
        to: user.email,
        subject: 'Reset your Gym Tracker password',
        heading: 'Password reset',
        intro: `Hello ${escapeHtml(user.name)}, use the link below to choose a new password.`,
        buttonLabel: 'Reset password',
        url,
        footer: 'This link expires in one hour. Ignore this email if you did not request it.'
    });
    return { resetUrl: devUrl };
}

// Sent when someone signs up with an email that already has a verified
// account, so the signup response can stay the same as for a new email.
async function sendAccountExistsEmail(user, req) {
    await sendLinkEmail({
        to: user.email,
        subject: 'You already have a Gym Tracker account',
        heading: 'You already have an account',
        intro: `Hello ${escapeHtml(user.name)}, someone tried to sign up with this email, but it already has an account. If that was you, sign in instead. Forgot your password? Use "Forgot password" on the sign-in screen.`,
        buttonLabel: 'Sign in',
        url: `${appBaseUrl(req)}/`,
        footer: 'If this was not you, you can ignore this email. Your account has not changed.'
    });
}

module.exports = { sendVerificationEmail, sendPasswordResetEmail, sendAccountExistsEmail };
