// The day card: shows a day's planned exercises, starts sessions, and holds
// the log forms of the session currently open for logging.
import { api } from './api.js';
import { displayMsg, createBtn, localCalendarDate } from './ui.js';
import {
    dayForm, inputDay, dayHead, dayList,
    inputDate, sessHead, logList, showList, hideList
} from './dom.js';
import { createSessionNotes } from './session-notes.js';
import { createPlannedExerciseItem } from './exercise-row.js';
import { createLogForm } from './log-form.js';
import { showWorkoutView, viewSessionOn } from './nav.js';

const daySection = document.querySelector('.day-section');
const sessionNotesSlot = document.getElementById('session-notes-slot');

// The session whose log forms are showing, if any.
let openSessionId;
// The day whose plan is showing, used by "Create new session".
let plannedDay;

function showSessionNotes(sessionId, notes = '') {
    sessionNotesSlot.replaceChildren(createSessionNotes(sessionId, notes));
}

function hideSessionNotes() {
    sessionNotesSlot.replaceChildren();
}

export function removeCreateSessionButton() {
    document.getElementById('create-sess-btn')?.remove();
}

// Empty the day card back to its starting heading.
export function clearDayCard() {
    hideList(dayList);
    hideSessionNotes();
    dayHead.innerText = 'Begin logging';
    openSessionId = undefined;
}

// Home button: reset both the day card and the session history card.
export function resetWorkoutCards() {
    clearDayCard();
    hideList(logList);
    removeCreateSessionButton();
    sessHead.innerText = 'View Sessions';
    inputDate.value = '';
    inputDay.value = '1';
}

async function showDayPlan(day) {
    plannedDay = day;
    dayHead.innerText = `Day ${day}`;
    const data = await api(`/days/${day}`);
    showList(dayList);
    if (!data.success) {
        displayMsg(data.message, true);
        return;
    }
    data.exercises.forEach((exercise) => {
        dayList.appendChild(createPlannedExerciseItem(exercise));
    });
}

// Show log forms for a session. With unloggedOnly, exercises already logged
// in it are left out.
async function openSessionForLogging(day, sessionId, notes = '', { unloggedOnly = false } = {}) {
    openSessionId = sessionId;
    inputDay.value = String(day);
    dayHead.innerText = `Day ${day}`;
    hideList(logList);
    sessHead.innerText = 'View Sessions';
    inputDate.value = '';
    showSessionNotes(sessionId, notes);

    const url = unloggedOnly ? `/sessions/${sessionId}/day/${day}` : `/days/${day}`;
    const data = await api(url);
    showList(dayList);
    if (!data.success) {
        displayMsg(data.message, true);
        return;
    }
    if (unloggedOnly && !data.exercises.length) {
        displayMsg('No remaining exercises to log.', true);
        return;
    }
    data.exercises.forEach((exercise) => {
        dayList.appendChild(createLogForm(exercise, sessionId));
    });
}

// Session history never shows log forms itself; it hands off to the day
// card. If that session is already open for logging, keep a single surface.
export async function resumeSessionFromHistory(day, sessionId, notes = '', options = {}) {
    const alreadyOpen = Number(openSessionId) === Number(sessionId)
        && dayList.querySelector('.log-exercise-item');
    if (alreadyOpen) {
        displayMsg('Workout already open — continue logging on the left.', false);
        dayHead.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
        return;
    }
    await openSessionForLogging(day, sessionId, notes, options);
}

dayForm.addEventListener('submit', (event) => {
    event.preventDefault();
    showDayPlan(inputDay.value);

    if (document.getElementById('create-sess-btn')) {
        return;
    }
    const createSession = createBtn('Create new session', 'create-sess-btn');
    daySection.appendChild(createSession);

    createSession.addEventListener('click', async () => {
        createSession.remove();
        const day = plannedDay;
        const data = await api('/sessions', {
            method: 'POST',
            body: { day, date: localCalendarDate() }
        });
        displayMsg(data.message, !data.success);
        if (data.success) {
            await openSessionForLogging(day, data.sessID, data.notes || '');
        }
    });
});

// One tap: resume today's session, or start the next day in the split.
document.getElementById('start-today-btn').addEventListener('click', async () => {
    showWorkoutView();
    const today = localCalendarDate();
    const data = await api('/sessions/start-today', {
        method: 'POST',
        body: { date: today }
    });
    if (!data.success) {
        displayMsg(data.message, true);
        return;
    }

    removeCreateSessionButton();
    displayMsg(data.message, false);
    // On phones the floating button gets out of the way once a workout is
    // under way. Home brings it back, and a reload starts without the class.
    document.getElementById('app-view').classList.add('workout-started');

    // Everything is logged already: show today's session in history instead.
    if (data.complete) {
        clearDayCard();
        inputDay.value = String(data.day);
        dayHead.innerText = `Day ${data.day}`;
        viewSessionOn(today);
        return;
    }

    await openSessionForLogging(
        data.day,
        data.sessID,
        data.notes || '',
        { unloggedOnly: Boolean(data.hasLogs) }
    );
});
