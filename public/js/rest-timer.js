// Rest timer. Counts down to a fixed end time rather than counting ticks, so
// it stays accurate when the phone locks or the tab is backgrounded. The end
// time is kept in localStorage so a reload resumes it.
const timerEl = document.getElementById('rest-timer');
const timerLabel = document.getElementById('rest-timer-label');
const timerTime = document.getElementById('rest-timer-time');
const timerBar = document.getElementById('rest-timer-bar');
const timerDuration = document.getElementById('rest-timer-duration');
const compactButton = document.getElementById('rest-timer-compact');
const compactTime = document.getElementById('rest-timer-compact-time');
const compactRing = document.getElementById('rest-timer-ring');
const storageKeys = {
    defaultSeconds: 'gymRestDefaultSeconds',
    compact: 'gymRestCompact',
    endAt: 'gymRestEndAt',
    totalMs: 'gymRestTotalMs'
};
const baseTitle = document.title;
const timer = {
    endAt: 0,
    totalMs: 0,
    intervalId: 0,
    hideId: 0,
    audioContext: null
};

function defaultRestSeconds() {
    const saved = Number(localStorage.getItem(storageKeys.defaultSeconds));
    return Number.isInteger(saved) && saved > 0 ? saved : 90;
}

// Compact mode shrinks the panel to a ring in the corner. The last choice is
// remembered; with none yet, phones start compact and wider screens don't.
function prefersCompact() {
    const saved = localStorage.getItem(storageKeys.compact);
    if (saved !== null) {
        return saved === '1';
    }
    return window.matchMedia('(max-width: 700px)').matches;
}

function setCompact(compact) {
    localStorage.setItem(storageKeys.compact, compact ? '1' : '0');
    timerEl.classList.toggle('compact', compact);
}

function formatClock(totalSeconds) {
    const seconds = Math.max(0, Math.ceil(totalSeconds));
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

// Browsers only allow sound after a user gesture, so the audio context is
// created when a click starts the timer, then reused for the beep.
export function unlockRestAudio() {
    const AudioContextClass = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextClass) {
        return;
    }
    if (!timer.audioContext) {
        timer.audioContext = new AudioContextClass();
    }
    if (timer.audioContext.state === 'suspended') {
        timer.audioContext.resume().catch(() => {});
    }
}

function playBeep() {
    const context = timer.audioContext;
    if (!context || context.state !== 'running') {
        return;
    }
    [0, 0.3, 0.6].forEach((offset) => {
        const oscillator = context.createOscillator();
        const gain = context.createGain();
        oscillator.frequency.value = 880;
        gain.gain.setValueAtTime(0.0001, context.currentTime + offset);
        gain.gain.exponentialRampToValueAtTime(0.3, context.currentTime + offset + 0.02);
        gain.gain.exponentialRampToValueAtTime(0.0001, context.currentTime + offset + 0.2);
        oscillator.connect(gain).connect(context.destination);
        oscillator.start(context.currentTime + offset);
        oscillator.stop(context.currentTime + offset + 0.22);
    });
}

function clearHandles() {
    clearInterval(timer.intervalId);
    clearTimeout(timer.hideId);
    timer.intervalId = 0;
    timer.hideId = 0;
}

function remember() {
    localStorage.setItem(storageKeys.endAt, String(timer.endAt));
    localStorage.setItem(storageKeys.totalMs, String(timer.totalMs));
}

function forget() {
    localStorage.removeItem(storageKeys.endAt);
    localStorage.removeItem(storageKeys.totalMs);
}

function render() {
    const remainingMs = timer.endAt - Date.now();
    if (remainingMs <= 0) {
        finish();
        return;
    }
    const clock = formatClock(remainingMs / 1000);
    const percent = Math.min(100, (remainingMs / timer.totalMs) * 100);
    timerTime.textContent = clock;
    compactTime.textContent = clock;
    timerBar.style.width = `${percent}%`;
    compactRing.style.strokeDashoffset = String(100 - percent);
    document.title = `(${clock}) ${baseTitle}`;
}

function run() {
    clearHandles();
    timerEl.classList.remove('hidden', 'done');
    timerEl.classList.toggle('compact', prefersCompact());
    timerLabel.textContent = 'Rest';
    render();
    timer.intervalId = setInterval(render, 250);
}

export function startRestTimer(seconds = defaultRestSeconds()) {
    unlockRestAudio();
    timer.totalMs = seconds * 1000;
    timer.endAt = Date.now() + timer.totalMs;
    remember();
    run();
}

function adjust(deltaSeconds) {
    if (!timer.intervalId) {
        // After it finishes, +15s starts a fresh short rest.
        if (deltaSeconds > 0) {
            startRestTimer(deltaSeconds);
        }
        return;
    }
    timer.endAt += deltaSeconds * 1000;
    timer.totalMs = Math.max(
        timer.totalMs + deltaSeconds * 1000,
        timer.endAt - Date.now(),
        1
    );
    remember();
    render();
}

function finish() {
    clearHandles();
    forget();
    timerEl.classList.add('done');
    timerLabel.textContent = 'Rest over, next set';
    timerTime.textContent = '0:00';
    compactTime.textContent = 'Go';
    timerBar.style.width = '0%';
    compactRing.style.strokeDashoffset = '0';
    document.title = baseTitle;
    playBeep();
    if (navigator.vibrate) {
        navigator.vibrate([200, 100, 200]);
    }
    timer.hideId = setTimeout(stopRestTimer, 5000);
}

export function stopRestTimer() {
    clearHandles();
    forget();
    timer.endAt = 0;
    timerEl.classList.add('hidden');
    timerEl.classList.remove('done');
    document.title = baseTitle;
}

// Pick up a timer that was running before a reload. One that ended while the
// page was closed is simply dropped.
export function resumeRestTimer() {
    const endAt = Number(localStorage.getItem(storageKeys.endAt));
    const totalMs = Number(localStorage.getItem(storageKeys.totalMs));
    if (!endAt || !totalMs || endAt <= Date.now()) {
        forget();
        return;
    }
    timer.endAt = endAt;
    timer.totalMs = totalMs;
    run();
}

timerDuration.value = String(defaultRestSeconds());
timerDuration.addEventListener('change', () => {
    localStorage.setItem(storageKeys.defaultSeconds, timerDuration.value);
});
document.getElementById('rest-timer-btn').addEventListener('click', () => startRestTimer());
document.getElementById('rest-timer-minus').addEventListener('click', () => adjust(-15));
document.getElementById('rest-timer-plus').addEventListener('click', () => adjust(15));
document.getElementById('rest-timer-done').addEventListener('click', stopRestTimer);
compactButton.addEventListener('click', () => setCompact(false));
document.getElementById('rest-timer-minimize').addEventListener('click', () => setCompact(true));
