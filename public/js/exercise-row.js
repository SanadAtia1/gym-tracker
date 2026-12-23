// A planned exercise in the day card (no session open): shows its targets,
// with Edit (name, sets, reps) and Delete (remove from this day).
import { api } from './api.js';
import { displayMsg, createBtn, createNumberInput } from './ui.js';
import { formatExercise } from './format.js';

export function createPlannedExerciseItem(exercise) {
    const li = document.createElement('li');
    li.className = 'list-elements';

    const span = document.createElement('span');
    span.textContent = formatExercise(exercise);

    const actions = document.createElement('div');
    actions.className = 'exercise-actions';
    const editBtn = createBtn('Edit', 'edit-exercise-btn');
    const removeBtn = createBtn('Delete', 'remove-exercise-btn');
    actions.append(editBtn, removeBtn);
    li.append(span, actions);

    // Edit and Delete are hidden while an editor or confirmation is open.
    function showButtons(visible) {
        const display = visible ? 'inline-block' : 'none';
        editBtn.style.display = display;
        removeBtn.style.display = display;
    }

    editBtn.addEventListener('click', () => {
        showButtons(false);
        li.appendChild(createEditor(exercise, {
            onSaved() {
                span.textContent = formatExercise(exercise);
                showButtons(true);
            },
            onCancel: () => showButtons(true)
        }));
    });

    removeBtn.addEventListener('click', () => {
        showButtons(false);
        actions.appendChild(createRemoveConfirmation(exercise, {
            onRemoved: () => li.remove(),
            onCancel: () => showButtons(true)
        }));
    });

    return li;
}

function createRemoveConfirmation(exercise, { onRemoved, onCancel }) {
    const confirmation = document.createElement('div');
    confirmation.className = 'remove-confirmation';

    const prompt = document.createElement('span');
    prompt.textContent = `Delete from Day ${exercise.day}?`;
    const confirmBtn = createBtn('Delete', 'confirm-remove-exercise-btn', 'button');
    const keepBtn = createBtn('Cancel', 'keep-exercise-btn', 'button');
    confirmation.append(prompt, confirmBtn, keepBtn);

    keepBtn.addEventListener('click', () => {
        confirmation.remove();
        onCancel();
    });

    confirmBtn.addEventListener('click', async () => {
        const data = await api(
            `/days/${exercise.day}/exercises/${exercise.exercise_id}`,
            { method: 'DELETE' }
        );
        displayMsg(data.message, !data.success);
        if (data.success) {
            onRemoved();
        }
    });

    return confirmation;
}

function createEditor(exercise, { onSaved, onCancel }) {
    const form = document.createElement('form');
    form.className = 'edit-exercise-controls';

    const nameInput = document.createElement('input');
    nameInput.type = 'text';
    nameInput.className = 'edit-exercise-name';
    nameInput.value = exercise.exercise;
    nameInput.required = true;
    nameInput.maxLength = 100;
    nameInput.setAttribute('aria-label', 'Exercise name');

    const setsInput = createNumberInput(
        'edit-exercise-sets', 'Target sets', exercise.target_sets || '', { min: '1' }
    );
    const repsInput = createNumberInput(
        'edit-exercise-reps', 'Target reps', exercise.target_reps || '', { min: '1' }
    );

    const saveBtn = createBtn('Save', 'save-exercise-btn');
    const cancelBtn = createBtn('Cancel', 'cancel-exercise-btn', 'button');
    form.append(nameInput, setsInput, repsInput, saveBtn, cancelBtn);

    cancelBtn.addEventListener('click', () => {
        form.remove();
        onCancel();
    });

    form.addEventListener('submit', async (event) => {
        event.preventDefault();
        const data = await api(`/exercises/${exercise.exercise_id}`, {
            method: 'PATCH',
            body: {
                exercise: nameInput.value,
                day: exercise.day,
                sets: setsInput.value,
                reps: repsInput.value
            }
        });
        displayMsg(data.message, !data.success);
        if (!data.success) {
            return;
        }

        Object.assign(exercise, data.exercise);
        form.remove();
        onSaved();
    });

    return form;
}
