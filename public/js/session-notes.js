// The optional note attached to a workout session.
import { api } from './api.js';
import { displayMsg, createBtn } from './ui.js';

function summaryLabel(notes = '') {
    const trimmed = String(notes || '').trim();
    if (!trimmed) {
        return 'Add note';
    }
    const preview = trimmed.length > 48 ? `${trimmed.slice(0, 48)}…` : trimmed;
    return `Note · ${preview}`;
}

// Returns the saved text, or null if saving failed.
async function saveNotes(sessionId, notes) {
    const data = await api(`/sessions/${sessionId}/notes`, {
        method: 'PATCH',
        body: { notes }
    });
    displayMsg(data.message, !data.success);
    return data.success ? data.notes || '' : null;
}

// Collapsed by default so notes stay available without a permanent empty box.
export function createSessionNotes(sessionId, initialNotes = '') {
    const details = document.createElement('details');
    details.className = 'session-notes-details';

    const summary = document.createElement('summary');
    summary.textContent = summaryLabel(initialNotes);

    const body = document.createElement('div');
    body.className = 'session-notes-body';

    const textarea = document.createElement('textarea');
    textarea.className = 'session-notes-textarea';
    textarea.maxLength = 2000;
    textarea.rows = 3;
    textarea.placeholder = 'Optional — cues, how it felt, anything to remember.';
    textarea.value = initialNotes || '';

    const actions = document.createElement('div');
    actions.className = 'session-notes-actions';
    const saveBtn = createBtn('Save', 'save-session-notes-btn', 'button');
    actions.appendChild(saveBtn);

    body.append(textarea, actions);
    details.append(summary, body);

    saveBtn.addEventListener('click', async () => {
        const savedNotes = await saveNotes(sessionId, textarea.value);
        if (savedNotes === null) {
            return;
        }
        textarea.value = savedNotes;
        summary.textContent = summaryLabel(savedNotes);
        details.open = false;
    });

    return details;
}
