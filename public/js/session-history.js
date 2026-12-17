// The session history card: look up a date, then edit or delete what was
// logged. Continuing a workout hands off to the day card.
import { api } from './api.js';
import { displayMsg, createBtn, createNumberInput, createExerciseCard, createSetHeader } from './ui.js';
import { formatExerciseSessionSummary } from './format.js';
import { sessionForm, inputDate, sessHead, logList, showList, hideList } from './dom.js';
import { createSessionNotes } from './session-notes.js';
import { clearDayCard, resumeSessionFromHistory } from './workout.js';

function deleteLog(logId) {
    return api(`/logs/${logId}`, { method: 'DELETE' });
}

function notesItem(session) {
    const li = document.createElement('li');
    li.className = 'session-notes-item';
    li.appendChild(createSessionNotes(session.session_id, session.notes || ''));
    return li;
}

// Logs arrive sorted by exercise; group consecutive logs of the same lift.
function groupLogsByExercise(logs) {
    const groups = [];
    logs.forEach((log) => {
        const lastGroup = groups[groups.length - 1];
        if (lastGroup && lastGroup.exercise === log.exercise) {
            lastGroup.sets.push(log);
        } else {
            groups.push({ exercise: log.exercise, sets: [log] });
        }
    });
    return groups;
}

// Collapsed summary by default; open to edit each logged set individually.
function createLoggedExerciseItem(group) {
    const { li, details, summaryText, body } = createExerciseCard();

    const setsWrap = document.createElement('div');
    setsWrap.className = 'session-set-edit-list';
    body.appendChild(setsWrap);

    const rowControls = [];

    function refreshSummary() {
        summaryText.textContent = formatExerciseSessionSummary(group.exercise, group.sets);
    }

    function renderSetRows() {
        rowControls.length = 0;
        setsWrap.replaceChildren(createSetHeader('session-set-edit-header'));

        group.sets.forEach((log, index) => {
            const row = document.createElement('div');
            row.className = 'session-set-edit-row';

            const label = document.createElement('span');
            label.className = 'set-label';
            label.textContent = `Set ${index + 1}`;

            const weightInput = createNumberInput('updated-weight-input', 'Weight', log.weight, { step: 'any' });
            const repsInput = createNumberInput('updated-reps-input', 'Completed reps', log.reps);
            const removeBtn = createBtn('Remove', 'remove-set-btn', 'button');

            row.append(label, weightInput, repsInput, removeBtn);
            setsWrap.appendChild(row);
            rowControls.push({ log, weightInput, repsInput });

            removeBtn.addEventListener('click', async () => {
                if (group.sets.length === 1) {
                    displayMsg('Use Delete exercise to remove the whole lift.', true);
                    return;
                }
                const data = await deleteLog(log.log_id);
                if (!data.success) {
                    displayMsg(data.message, true);
                    return;
                }
                group.sets = group.sets.filter((set) => set.log_id !== log.log_id);
                refreshSummary();
                renderSetRows();
                displayMsg('Set removed.', false);
            });
        });
    }

    refreshSummary();
    renderSetRows();

    const actions = document.createElement('div');
    actions.className = 'session-exercise-actions';
    const saveBtn = createBtn('Save sets', 'save-edit-btn', 'button');
    const deleteBtn = createBtn('Delete exercise', 'delete-log-btn', 'button');
    actions.append(saveBtn, deleteBtn);
    body.appendChild(actions);

    saveBtn.addEventListener('click', async () => {
        const allValid = rowControls.every((control) =>
            control.weightInput.reportValidity() && control.repsInput.reportValidity()
        );
        if (!allValid) {
            return;
        }

        for (const control of rowControls) {
            const weight = control.weightInput.value;
            const reps = control.repsInput.value;
            const data = await api(`/logs/${control.log.log_id}`, {
                method: 'PATCH',
                body: { weight, reps }
            });
            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }
            control.log.weight = weight;
            control.log.reps = reps;
        }

        refreshSummary();
        details.open = false;
        displayMsg('Sets updated.', false);
    });

    deleteBtn.addEventListener('click', async () => {
        for (const log of [...group.sets]) {
            const data = await deleteLog(log.log_id);
            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }
            group.sets = group.sets.filter((set) => set.log_id !== log.log_id);
        }
        li.remove();
        displayMsg('Exercise logs deleted.', false);
    });

    return li;
}

function renderLoggedSession(session, logs, unloggedCount) {
    sessHead.innerText = `Day ${session.dayLogged} - Logged on ${session.date} `;
    logList.appendChild(notesItem(session));

    if (unloggedCount > 0) {
        const continueBtn = createBtn('Continue workout', 'continue-workout-btn');
        logList.appendChild(continueBtn);
        continueBtn.addEventListener('click', async () => {
            await resumeSessionFromHistory(
                session.dayLogged,
                session.session_id,
                session.notes || '',
                { unloggedOnly: true }
            );
        });
    }

    groupLogsByExercise(logs).forEach((group) => {
        logList.appendChild(createLoggedExerciseItem(group));
    });
}

// A session was started but nothing logged: offer to log or delete it.
function renderEmptySession(session) {
    sessHead.innerText = `Session created ${session.date}`;
    logList.appendChild(notesItem(session));

    const li = document.createElement('li');
    li.className = 'list-elements';
    const span = document.createElement('span');
    span.textContent = 'No logs found ';
    const actions = document.createElement('div');
    actions.className = 'list-divs';
    const startLoggingBtn = createBtn('Start logging', 'start-logging-btn');
    const deleteSessionBtn = createBtn('Delete session', 'delete-session-btn');
    actions.append(startLoggingBtn, deleteSessionBtn);
    li.append(span, actions);
    logList.appendChild(li);

    startLoggingBtn.addEventListener('click', async () => {
        actions.replaceChildren();
        await resumeSessionFromHistory(
            session.dayLogged,
            session.session_id,
            session.notes || ''
        );
    });

    deleteSessionBtn.addEventListener('click', async () => {
        const data = await api(`/sessions/${session.session_id}`, { method: 'DELETE' });
        if (!data.success) {
            displayMsg(data.message, true);
            return;
        }
        hideList(logList);
        sessHead.innerText = 'View Sessions';
        clearDayCard();
        displayMsg(data.message, false);
    });
}

sessionForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    showList(logList);

    const data = await api(`/sessions/${inputDate.value}`);
    if (!data.success || !data.session) {
        displayMsg(data.message, true);
        return;
    }
    if (data.logs.length > 0) {
        renderLoggedSession(data.session, data.logs, Number(data.unloggedCount) || 0);
    } else {
        renderEmptySession(data.session);
    }
});
