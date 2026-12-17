// Switching between the Home (workout) and Progress views.
import { inputDate, sessionForm } from './dom.js';

export const homeButton = document.getElementById('home-btn');
export const progressButton = document.getElementById('progress-btn');
const viewSwitch = document.querySelector('.view-switch');
const workoutView = document.getElementById('workout-view');
const progressView = document.getElementById('progress-view');

// Slides the yellow pill in the header's Home/Progress switch.
function setActiveNav(isProgress) {
    viewSwitch.classList.toggle('progress-active', isProgress);
    const [active, inactive] = isProgress
        ? [progressButton, homeButton]
        : [homeButton, progressButton];
    active.setAttribute('aria-current', 'page');
    inactive.removeAttribute('aria-current');
}

export function showWorkoutView() {
    workoutView.classList.remove('hidden');
    progressView.classList.add('hidden');
    setActiveNav(false);
}

export function showProgressView() {
    workoutView.classList.add('hidden');
    progressView.classList.remove('hidden');
    setActiveNav(true);
}

// Open the session history card on a date, as if it was picked by hand.
export function viewSessionOn(date) {
    showWorkoutView();
    inputDate.value = date;
    sessionForm.requestSubmit();
}
