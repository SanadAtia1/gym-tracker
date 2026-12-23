// Entry point: wires the header and starts the app. Each imported module
// attaches its own event listeners when it loads.
import { api, setUnauthorizedHandler } from './api.js';
import { displayMsg, clearMsg } from './ui.js';
import { initAuth, showAuth, showSignup } from './auth.js';
import { homeButton, progressButton, showWorkoutView, showProgressView } from './nav.js';
import { updateDayOptions, resetSplitCard } from './split.js';
import { resetWorkoutCards } from './workout.js';
import { resumeRestTimer } from './rest-timer.js';
import { loadProgressExercises } from './progress-chart.js';
import { refreshHeatmap } from './heatmap.js';
import { initAccount, setAccountUser } from './account.js';
import './session-history.js';

const authView = document.getElementById('auth-view');
const appView = document.getElementById('app-view');
const userGreeting = document.getElementById('user-greeting');
const demoBanner = document.getElementById('demo-banner');

function showApp(user) {
    authView.classList.add('hidden');
    appView.classList.remove('hidden');
    userGreeting.textContent = `Signed in as ${user.name}`;
    demoBanner.classList.toggle('hidden', !user.is_demo);
    setAccountUser(user);
    updateDayOptions(user.split_days);
    showWorkoutView();
    resumeRestTimer();
}

function goHome() {
    appView.classList.remove('workout-started');
    showWorkoutView();
    resetWorkoutCards();
    resetSplitCard();
    clearMsg();
}

homeButton.addEventListener('click', goHome);

progressButton.addEventListener('click', () => {
    showProgressView();
    loadProgressExercises();
    refreshHeatmap();
});

initAccount({
    onNameChange(name) {
        userGreeting.textContent = `Signed in as ${name}`;
    },
    async onSignOut() {
        await api('/auth/logout', { method: 'POST' });
        goHome();
        showAuth();
        displayMsg('Signed out', false);
    },
    onDeleted(message) {
        goHome();
        showAuth();
        displayMsg(message, false);
    },
    onDemoSignup: leaveDemoForSignup
});

// Leaving the demo signs out (which deletes the demo account) and opens signup.
async function leaveDemoForSignup() {
    await api('/auth/logout', { method: 'POST' });
    goHome();
    showSignup();
}

document.getElementById('demo-signup-btn').addEventListener('click', leaveDemoForSignup);

setUnauthorizedHandler(() => {
    showAuth();
    displayMsg('Your session expired. Please sign in again.', true);
});

initAuth(showApp);
