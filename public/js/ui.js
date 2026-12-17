// Small DOM helpers shared across the app.
const msgDiv = document.getElementById('message-handler');
let msgTimer = 0;

// Shows a toast for three seconds.
export function displayMsg(text, isError) {
    clearTimeout(msgTimer);
    msgDiv.classList.toggle('error', Boolean(isError));
    msgDiv.textContent = text;
    msgTimer = setTimeout(() => {
        msgDiv.textContent = '';
    }, 3000);
}

export function clearMsg() {
    clearTimeout(msgTimer);
    msgDiv.textContent = '';
    msgDiv.classList.remove('error');
}

// Buttons are styled by id. Without a type, a button inside a form submits it.
export function createBtn(text, id, type) {
    const button = document.createElement('button');
    button.textContent = text;
    button.id = id;
    if (type) {
        button.type = type;
    }
    return button;
}

export function createNumberInput(className, label, value = '', { step = '1', min = '0' } = {}) {
    const input = document.createElement('input');
    input.type = 'number';
    input.min = min;
    input.step = step;
    input.className = className;
    input.value = value;
    input.required = true;
    input.setAttribute('aria-label', label);
    return input;
}

// Today as YYYY-MM-DD in the browser's time zone (not UTC).
export function localCalendarDate() {
    const now = new Date();
    const month = String(now.getMonth() + 1).padStart(2, '0');
    const day = String(now.getDate()).padStart(2, '0');
    return `${now.getFullYear()}-${month}-${day}`;
}

// The collapsible card used for each exercise, both when logging and in
// session history: li > details > summary + body.
export function createExerciseCard(extraClass = '') {
    const li = document.createElement('li');
    li.className = `session-exercise-item ${extraClass}`.trim();

    const details = document.createElement('details');
    details.className = 'session-exercise-details';

    const summary = document.createElement('summary');
    summary.className = 'session-exercise-summary';

    const summaryText = document.createElement('span');
    summaryText.className = 'session-exercise-summary-text';
    summary.appendChild(summaryText);

    const body = document.createElement('div');
    body.className = 'session-exercise-body';

    details.append(summary, body);
    li.appendChild(details);
    return { li, details, summaryText, body };
}

// Column headings above a grid of set rows.
export function createSetHeader(className) {
    const header = document.createElement('div');
    header.className = className;
    header.setAttribute('aria-hidden', 'true');
    header.innerHTML = '<span></span><span>lbs</span><span>reps</span><span></span>';
    return header;
}
