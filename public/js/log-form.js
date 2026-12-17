// The form for logging every set of one exercise in an open session.
import { api } from './api.js';
import { displayMsg, createBtn, createNumberInput, createExerciseCard, createSetHeader } from './ui.js';
import { formatExercise, formatSetSummary } from './format.js';
import { startRestTimer, unlockRestAudio } from './rest-timer.js';

const maxBatchSets = 20;

// Sets typed or ticked in a log form but not yet logged are kept per
// session + exercise, so a reload doesn't lose them. Cleared on log.
const draftPrefix = 'gymSetDraft:';
const draftMaxAgeMs = 2 * 24 * 60 * 60 * 1000;

function readDraft(key) {
    try {
        const draft = JSON.parse(localStorage.getItem(key));
        if (draft && Array.isArray(draft.rows) && draft.rows.length) {
            return draft;
        }
    } catch {
        // Corrupt draft: treat as none.
    }
    return null;
}

// Drop drafts from workouts that were never logged.
function pruneDrafts() {
    for (let i = localStorage.length - 1; i >= 0; i -= 1) {
        const key = localStorage.key(i);
        if (!key || !key.startsWith(draftPrefix)) {
            continue;
        }
        const savedAt = readDraft(key)?.savedAt || 0;
        if (Date.now() - savedAt > draftMaxAgeMs) {
            localStorage.removeItem(key);
        }
    }
}
pruneDrafts();

// Each form is bound to the session it was opened for, so viewing another
// date cannot redirect its submit. Collapsed by default.
export function createLogForm(exercise, sessionId) {
    const { li, details, summaryText, body } = createExerciseCard('log-exercise-item');

    const summaryTitle = document.createElement('span');
    summaryTitle.className = 'session-exercise-summary-title';
    summaryTitle.textContent = formatExercise(exercise);
    summaryText.appendChild(summaryTitle);

    if (exercise.weight != null && exercise.reps != null) {
        const previous = document.createElement('span');
        previous.className = 'session-exercise-summary-previous';
        previous.textContent = `Previous: ${exercise.weight} lbs × ${exercise.reps} reps`;
        summaryText.appendChild(previous);
    }

    const form = document.createElement('form');
    form.className = 'multi-set-form';
    body.appendChild(form);

    const setsContainer = document.createElement('div');
    setsContainer.className = 'set-rows';
    setsContainer.appendChild(createSetHeader('set-rows-header'));
    form.appendChild(setsContainer);

    const targetSets = Number(exercise.target_sets) > 0 ? Number(exercise.target_sets) : 1;
    const defaultWeight = exercise.weight != null ? String(exercise.weight) : '';
    const defaultReps = exercise.target_reps != null
        ? String(exercise.target_reps)
        : (exercise.reps != null ? String(exercise.reps) : '');
    const draftKey = `${draftPrefix}${sessionId}:${exercise.exercise_id}`;

    const setRows = () => [...setsContainer.querySelectorAll('.set-row')];

    function saveDraft() {
        const rows = setRows().map((row) => ({
            weight: row.querySelector('.new-weight-input').value,
            reps: row.querySelector('.new-reps-input').value,
            done: row.classList.contains('set-done')
        }));
        localStorage.setItem(draftKey, JSON.stringify({ rows, savedAt: Date.now() }));
    }

    function renumberSetRows() {
        setRows().forEach((row, index) => {
            row.querySelector('.set-label').textContent = `Set ${index + 1}`;
            row.querySelector('.set-done-btn')
                .setAttribute('aria-label', `Set ${index + 1} done`);
        });
    }

    function addSetRow(weightValue = defaultWeight, repsValue = defaultReps, done = false) {
        if (setRows().length >= maxBatchSets) {
            displayMsg(`You can log at most ${maxBatchSets} sets at once.`, true);
            return;
        }

        const row = document.createElement('div');
        row.className = 'set-row';
        row.classList.toggle('set-done', done);

        const setLabel = document.createElement('span');
        setLabel.className = 'set-label';

        const weightInput = createNumberInput('new-weight-input', 'Weight', weightValue, { step: 'any' });
        const repsInput = createNumberInput('new-reps-input', 'Completed reps', repsValue);

        // Ticking a set marks it done and starts the rest timer. The sets are
        // still sent together by "Log sets".
        const doneBtn = document.createElement('button');
        doneBtn.type = 'button';
        doneBtn.className = 'set-done-btn';
        doneBtn.textContent = '✓';
        doneBtn.setAttribute('aria-pressed', String(done));
        doneBtn.addEventListener('click', () => {
            const nowDone = !row.classList.contains('set-done');
            row.classList.toggle('set-done', nowDone);
            doneBtn.setAttribute('aria-pressed', String(nowDone));
            if (nowDone) {
                startRestTimer();
            }
            saveDraft();
        });

        row.append(setLabel, weightInput, repsInput, doneBtn);
        setsContainer.appendChild(row);
        renumberSetRows();
    }

    const draft = readDraft(draftKey);
    if (draft) {
        draft.rows.slice(0, maxBatchSets).forEach((saved) => {
            addSetRow(String(saved.weight ?? ''), String(saved.reps ?? ''), Boolean(saved.done));
        });
        // Reopen a lift that was in progress before the reload.
        details.open = draft.rows.some((saved) => saved.done);
    } else {
        for (let setNumber = 0; setNumber < targetSets; setNumber += 1) {
            addSetRow();
        }
    }
    form.addEventListener('input', saveDraft);

    const actions = document.createElement('div');
    actions.className = 'multi-set-actions';
    const addSetBtn = createBtn('Add set', 'add-set-btn', 'button');
    const logSetsBtn = createBtn('Log sets', 'new-log-btn');
    actions.append(addSetBtn, logSetsBtn);
    form.appendChild(actions);

    // A new set copies the last one's values.
    addSetBtn.addEventListener('click', () => {
        const lastWeight = setsContainer.querySelector('.set-row:last-child .new-weight-input');
        const lastReps = setsContainer.querySelector('.set-row:last-child .new-reps-input');
        addSetRow(lastWeight?.value || defaultWeight, lastReps?.value || defaultReps);
        saveDraft();
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const sets = [];
        for (const row of setRows()) {
            const weightInput = row.querySelector('.new-weight-input');
            const repsInput = row.querySelector('.new-reps-input');
            if (!weightInput.reportValidity() || !repsInput.reportValidity()) {
                return;
            }
            sets.push({ weight: weightInput.value, reps: repsInput.value });
        }
        // With ticks in use the timer already ran per set; only start one
        // here for a lift logged without ticking anything.
        const usedTicks = Boolean(setsContainer.querySelector('.set-row.set-done'));
        unlockRestAudio();

        const data = await api('/logs/batch', {
            method: 'POST',
            body: { sessionID: sessionId, exerciseID: exercise.exercise_id, sets }
        });
        if (!data.success) {
            displayMsg(data.message, true);
            return;
        }

        localStorage.removeItem(draftKey);
        if (!usedTicks) {
            startRestTimer();
        }
        // Replace the form with a one-line record of what was logged.
        const done = document.createElement('span');
        done.textContent = `${formatExercise(exercise)} - ${formatSetSummary(data.sets)}`;
        li.className = 'list-elements';
        li.replaceChildren(done);
    });

    return li;
}
