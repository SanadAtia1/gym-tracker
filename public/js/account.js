// The account settings panel opened from the round button in the header:
// profile, password, other devices, data export, sign out and deletion.
// It is a <dialog>, which sits above the page's toast, so each form reports
// its result in its own status line instead.
import { api } from './api.js';

const byId = (id) => document.getElementById(id);
const panel = byId('account-panel');
const accountButton = byId('account-btn');
const nameForm = byId('account-name-form');
const passwordForm = byId('account-password-form');
const deleteForm = byId('account-delete-form');
const deleteConfirm = byId('account-delete-confirm');
const deleteButton = byId('account-delete-btn');
const devicesStatus = byId('account-devices-status');

let handlers = {
    onNameChange: () => {},
    onSignOut: () => {},
    onDeleted: () => {},
    onDemoSignup: () => {}
};

// Demo accounts have a made-up email and no password, so the panel hides the
// email, security and deletion rows for them and shows a signup prompt.
function setDemo(isDemo) {
    panel.classList.toggle('is-demo', Boolean(isDemo));
}

function initialOf(name) {
    return (name.trim()[0] || '?').toUpperCase();
}

function setStatus(el, text, isError = false) {
    el.textContent = text;
    el.classList.toggle('error', isError);
}

function statusOf(form) {
    return form.querySelector('.account-status');
}

// SQLite stores CURRENT_TIMESTAMP as "YYYY-MM-DD HH:MM:SS" in UTC.
function memberSince(createdAt) {
    const date = new Date(`${String(createdAt).replace(' ', 'T')}Z`);
    if (Number.isNaN(date.getTime())) {
        return '';
    }
    return `Member since ${date.toLocaleDateString(undefined, { month: 'long', year: 'numeric' })}`;
}

function showName(name) {
    byId('account-name').textContent = name;
    byId('account-name-value').textContent = name;
    byId('account-avatar').textContent = initialOf(name);
    byId('account-btn-initial').textContent = initialOf(name);
}

function showDevices(count) {
    byId('account-stat-devices').textContent = count;
    byId('account-devices-text').textContent = count === 1
        ? 'Only this device is signed in.'
        : `Signed in on ${count} devices, including this one.`;
    byId('account-sign-out-others-btn').disabled = count <= 1;
}

function render(account) {
    showName(account.name);
    setDemo(account.is_demo);
    byId('account-email').textContent = account.is_demo ? 'Demo account' : account.email;
    byId('account-email-value').textContent = account.email;
    byId('account-since').textContent = memberSince(account.created_at);
    byId('account-stat-workouts').textContent = account.workouts.toLocaleString();
    byId('account-stat-sets').textContent = account.sets.toLocaleString();
    document.querySelectorAll('.account-hidden-username').forEach((input) => {
        input.value = account.email;
    });
    nameForm.elements[0].value = account.name;
    showDevices(account.devices);
}

// Each open starts from a clean slate: sections closed, fields and messages cleared.
function resetPanel() {
    panel.querySelectorAll('details').forEach((details) => { details.open = false; });
    [passwordForm, deleteForm].forEach((form) => form.reset());
    panel.querySelectorAll('.account-status').forEach((el) => setStatus(el, ''));
    deleteButton.disabled = true;
}

async function openPanel() {
    resetPanel();
    panel.showModal();
    panel.querySelector('.account-sheet').scrollTop = 0;
    const data = await api('/account');
    if (data.success) {
        render(data.account);
    }
}

export function closeAccountPanel() {
    if (panel.open) {
        panel.close();
    }
}

// Called once the user is known, so the header button shows their initial.
export function setAccountUser(user) {
    showName(user.name);
    setDemo(user.is_demo);
}

export function initAccount(callbacks) {
    handlers = { ...handlers, ...callbacks };
}

// Disables the submit button while a request is in flight.
async function submitWith(form, request) {
    const button = form.querySelector('button[type="submit"]');
    button.disabled = true;
    try {
        return await request();
    } finally {
        button.disabled = false;
    }
}

accountButton.addEventListener('click', openPanel);
byId('account-close-btn').addEventListener('click', closeAccountPanel);

// A tap on the dimmed backdrop (outside the sheet) closes the panel.
panel.addEventListener('click', (event) => {
    if (event.target === panel) {
        closeAccountPanel();
    }
});

nameForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = await submitWith(nameForm, () => api('/account', {
        method: 'PATCH',
        body: { name: nameForm.elements[0].value }
    }));
    setStatus(statusOf(nameForm), data.message, !data.success);
    if (data.success) {
        showName(data.name);
        handlers.onNameChange(data.name);
    }
});

passwordForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const status = statusOf(passwordForm);
    const newPassword = byId('account-new-password').value;
    if (newPassword !== byId('account-confirm-password').value) {
        setStatus(status, 'New passwords do not match.', true);
        return;
    }

    const data = await submitWith(passwordForm, () => api('/account/password', {
        method: 'POST',
        body: { currentPassword: byId('account-current-password').value, newPassword }
    }));
    setStatus(status, data.message, !data.success);
    if (data.success) {
        passwordForm.reset();
        showDevices(1);
    }
});

byId('account-sign-out-others-btn').addEventListener('click', async () => {
    const data = await api('/account/sign-out-others', { method: 'POST' });
    setStatus(devicesStatus, data.message, !data.success);
    if (data.success) {
        showDevices(1);
    }
});

byId('logout-btn').addEventListener('click', () => {
    closeAccountPanel();
    handlers.onSignOut();
});

byId('account-demo-signup-btn').addEventListener('click', () => {
    closeAccountPanel();
    handlers.onDemoSignup();
});

deleteConfirm.addEventListener('input', () => {
    deleteButton.disabled = deleteConfirm.value.trim() !== 'DELETE';
});

deleteForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = await submitWith(deleteForm, () => api('/account', {
        method: 'DELETE',
        body: {
            password: byId('account-delete-password').value,
            confirm: deleteConfirm.value.trim()
        }
    }));
    if (!data.success) {
        setStatus(statusOf(deleteForm), data.message, true);
        deleteButton.disabled = deleteConfirm.value.trim() !== 'DELETE';
        return;
    }
    closeAccountPanel();
    handlers.onDeleted(data.message);
});
