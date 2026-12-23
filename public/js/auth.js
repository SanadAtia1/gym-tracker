// The signed-out screen: sign in, sign up, email verification and password reset.
import { api } from './api.js';
import { displayMsg } from './ui.js';
import { stopRestTimer } from './rest-timer.js';
import { closeAccountPanel } from './account.js';

const byId = (id) => document.getElementById(id);
const authView = byId('auth-view');
const appView = byId('app-view');
const authCard = byId('auth-card');
const loginForm = byId('login-form');
const signupForm = byId('signup-form');
const forgotPasswordForm = byId('forgot-password-form');
const resetPasswordForm = byId('reset-password-form');
const devResetLink = byId('dev-reset-link');
const verificationHelp = byId('verification-help');
const verificationHelpText = byId('verification-help-text');
const devVerificationLink = byId('dev-verification-link');

let pendingVerificationEmail = '';
let passwordResetToken = '';
let onSignedIn = () => {};

// The card shows one form at a time: sign in (no mode), signup, recovery or reset.
function setAuthMode(mode) {
    authCard.classList.remove('signup-mode', 'recovery-mode', 'reset-mode');
    if (mode) {
        authCard.classList.add(`${mode}-mode`);
    }
}

// In development the server returns the email link so it can be clicked here.
function showDevLink(link, url) {
    if (url) {
        link.href = url;
        link.classList.remove('hidden');
    }
}

export function showAuth() {
    stopRestTimer();
    closeAccountPanel();
    appView.classList.add('hidden');
    authView.classList.remove('hidden');
    setAuthMode(null);
    [loginForm, signupForm, forgotPasswordForm, resetPasswordForm].forEach((form) => form.reset());
    [verificationHelp, devVerificationLink, devResetLink].forEach((el) => el.classList.add('hidden'));
    pendingVerificationEmail = '';
    passwordResetToken = '';
}

function showVerificationHelp(email, verificationUrl) {
    pendingVerificationEmail = email;
    verificationHelpText.textContent = `Check ${email} for a verification link before signing in.`;
    verificationHelp.classList.remove('hidden');
    setAuthMode(null);
    devVerificationLink.classList.add('hidden');
    showDevLink(devVerificationLink, verificationUrl);
}

// The auth view, opened on the signup form (used to leave the demo).
export function showSignup() {
    showAuth();
    setAuthMode('signup');
}

byId('show-signup-btn').addEventListener('click', () => setAuthMode('signup'));

const tryDemoButton = byId('try-demo-btn');
tryDemoButton.addEventListener('click', async () => {
    tryDemoButton.disabled = true;
    tryDemoButton.textContent = 'Loading demo…';
    try {
        const data = await api('/auth/demo', { method: 'POST' });
        if (!data.success) {
            displayMsg(data.message, true);
            return;
        }
        onSignedIn(data.user);
    } finally {
        tryDemoButton.disabled = false;
        tryDemoButton.textContent = 'Try the demo';
    }
});
byId('show-login-btn').addEventListener('click', () => setAuthMode(null));

byId('show-forgot-password-btn').addEventListener('click', () => {
    byId('recovery-email').value = byId('login-email').value;
    setAuthMode('recovery');
});

document.querySelectorAll('.back-to-login-btn').forEach((button) => {
    button.addEventListener('click', () => {
        setAuthMode(null);
        passwordResetToken = '';
    });
});

loginForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = byId('login-email').value;
    const data = await api('/auth/login', {
        method: 'POST',
        body: { email, password: byId('login-password').value }
    });
    if (!data.success) {
        if (data.requiresVerification) {
            showVerificationHelp(email);
        }
        displayMsg(data.message, true);
        return;
    }
    onSignedIn(data.user);
    displayMsg(data.message, false);
});

signupForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = byId('signup-email').value;
    const data = await api('/auth/signup', {
        method: 'POST',
        body: {
            name: byId('signup-name').value,
            email,
            password: byId('signup-password').value
        }
    });
    if (data.success || data.accountCreated) {
        showVerificationHelp(email, data.verificationUrl);
    }
    displayMsg(data.message, !data.success);
});

byId('resend-verification-btn').addEventListener('click', async () => {
    if (!pendingVerificationEmail) {
        return;
    }
    const data = await api('/auth/resend-verification', {
        method: 'POST',
        body: { email: pendingVerificationEmail }
    });
    showDevLink(devVerificationLink, data.verificationUrl);
    displayMsg(data.message, false);
});

forgotPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = await api('/auth/forgot-password', {
        method: 'POST',
        body: { email: byId('recovery-email').value }
    });
    showDevLink(devResetLink, data.resetUrl);
    displayMsg(data.message, false);
});

resetPasswordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const password = byId('reset-password').value;
    if (password !== byId('reset-password-confirm').value) {
        displayMsg('Passwords do not match.', true);
        return;
    }

    const data = await api('/auth/reset-password', {
        method: 'POST',
        body: { token: passwordResetToken, password }
    });
    if (!data.success) {
        displayMsg(data.message, true);
        return;
    }

    resetPasswordForm.reset();
    passwordResetToken = '';
    setAuthMode(null);
    displayMsg(data.message, false);
});

// Decide what to show on page load. Email links land here with a query
// string (?resetToken, ?verified, ?verification=invalid), which is then
// removed from the address bar.
export async function initAuth(handleSignedIn) {
    onSignedIn = handleSignedIn;
    const params = new URLSearchParams(window.location.search);
    window.history.replaceState({}, '', '/');

    if (params.get('resetToken')) {
        showAuth();
        passwordResetToken = params.get('resetToken');
        setAuthMode('reset');
        return;
    }

    const data = await api('/auth/me');
    if (!data.success) {
        showAuth();
        if (params.get('verification') === 'invalid') {
            displayMsg('That verification link is invalid or expired.', true);
        }
        return;
    }

    onSignedIn(data.user);
    if (params.get('verified') === '1') {
        displayMsg('Email verified. Your account is ready.', false);
    }
}
