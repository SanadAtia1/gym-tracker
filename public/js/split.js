// The "Manage split" card: number of days in the split, and adding exercises.
import { api } from './api.js';
import { displayMsg } from './ui.js';
import { dayForm, inputDay } from './dom.js';
import { clearDayCard, removeCreateSessionButton } from './workout.js';

const maxSplitDays = 14;
const exerciseSection = document.querySelector('.exercise-section');
const splitForm = document.getElementById('split-form');
const splitDaysInput = document.getElementById('split-days');
const exerciseForm = document.getElementById('exercise-form');
const exerciseName = document.getElementById('exercise-name');
const exerciseSets = document.getElementById('exercise-sets');
const exerciseReps = document.getElementById('exercise-reps');
const exerciseDay = document.getElementById('exercise-day');

// Fill both day pickers with Day 1..dayCount, keeping each selection if it
// still fits.
export function updateDayOptions(dayCount) {
    [inputDay, exerciseDay].forEach((select) => {
        const previous = Number(select.value) || 1;
        select.replaceChildren();
        for (let day = 1; day <= dayCount; day += 1) {
            select.add(new Option(`Day ${day}`, day));
        }
        select.value = String(Math.min(previous, dayCount));
    });
    splitDaysInput.value = dayCount;
}

export function resetSplitCard() {
    exerciseForm.reset();
    exerciseDay.value = '1';
    exerciseSection.open = false;
}

splitForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const requestedDays = Number(splitDaysInput.value);
    if (!Number.isInteger(requestedDays) || requestedDays < 1 || requestedDays > maxSplitDays) {
        splitDaysInput.reportValidity();
        return;
    }

    const data = await api('/users/me/split', {
        method: 'PATCH',
        body: { splitDays: requestedDays }
    });
    displayMsg(data.message, !data.success);
    if (!data.success) {
        return;
    }

    updateDayOptions(data.splitDays);
    clearDayCard();
    removeCreateSessionButton();
});

// After adding, show that day's plan so the new exercise is visible.
exerciseForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    const data = await api('/exercises', {
        method: 'POST',
        body: {
            exercise: exerciseName.value,
            sets: exerciseSets.value,
            reps: exerciseReps.value,
            day: exerciseDay.value
        }
    });
    displayMsg(data.message, !data.success);
    if (!data.success) {
        return;
    }

    exerciseName.value = '';
    exerciseSets.value = '';
    exerciseReps.value = '';
    inputDay.value = exerciseDay.value;
    dayForm.requestSubmit();
    exerciseName.focus();
});
