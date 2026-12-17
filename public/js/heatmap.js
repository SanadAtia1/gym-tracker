// Progress view: a calendar heatmap of training days for one year.
import { api } from './api.js';
import { displayMsg } from './ui.js';
import { plural } from './format.js';
import { viewSessionOn } from './nav.js';

const heatmap = document.getElementById('consistency-heatmap');
const yearLabel = document.getElementById('heatmap-year');
const summary = document.getElementById('heatmap-summary');

let shownYear = new Date().getFullYear();

function intensityClass(logCount) {
    if (logCount <= 0) {
        return 'heat-empty';
    }
    if (logCount <= 3) {
        return 'heat-1';
    }
    if (logCount <= 8) {
        return 'heat-2';
    }
    if (logCount <= 15) {
        return 'heat-3';
    }
    return 'heat-4';
}

// One month: a label plus a 7-column grid, padded so day 1 sits on its weekday.
function createMonth(year, month, byDate) {
    const monthBlock = document.createElement('div');
    monthBlock.className = 'heatmap-month';

    const label = document.createElement('span');
    label.className = 'heatmap-month-label';
    label.textContent = new Date(year, month, 1).toLocaleString(undefined, { month: 'short' });

    const grid = document.createElement('div');
    grid.className = 'heatmap-grid';

    const startWeekday = new Date(year, month, 1).getDay();
    for (let pad = 0; pad < startWeekday; pad += 1) {
        const spacer = document.createElement('span');
        spacer.className = 'heat-cell heat-spacer';
        grid.appendChild(spacer);
    }

    const daysInMonth = new Date(year, month + 1, 0).getDate();
    for (let day = 1; day <= daysInMonth; day += 1) {
        const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
        const entry = byDate.get(date);
        const cell = document.createElement('button');
        cell.type = 'button';
        cell.className = `heat-cell ${intensityClass(entry ? entry.logCount : 0)}`;
        cell.title = entry
            ? `${date}: Day ${entry.dayLogged}, ${plural(entry.logCount, 'set')}`
            : `${date}: rest`;
        cell.setAttribute('aria-label', cell.title);
        if (entry) {
            cell.addEventListener('click', () => viewSessionOn(date));
        }
        grid.appendChild(cell);
    }

    monthBlock.append(label, grid);
    return monthBlock;
}

async function loadHeatmap(year) {
    shownYear = year;
    yearLabel.textContent = String(year);

    const data = await api(`/progress/consistency?year=${year}`);
    if (!data.success) {
        displayMsg(data.message || 'Could not load consistency data.', true);
        return;
    }

    const days = data.days || [];
    const byDate = new Map(days.map((day) => [day.date, day]));
    const months = document.createElement('div');
    months.className = 'heatmap-months';
    for (let month = 0; month < 12; month += 1) {
        months.appendChild(createMonth(year, month, byDate));
    }
    heatmap.replaceChildren(months);

    const totalSets = days.reduce((sum, day) => sum + day.logCount, 0);
    summary.textContent = days.length
        ? `${plural(days.length, 'training day')} · ${plural(totalSets, 'set')} logged in ${year}`
        : `No sessions logged in ${year} yet.`;
}

export function refreshHeatmap() {
    loadHeatmap(shownYear);
}

document.getElementById('heatmap-prev-year').addEventListener('click', () => {
    loadHeatmap(shownYear - 1);
});

document.getElementById('heatmap-next-year').addEventListener('click', () => {
    loadHeatmap(shownYear + 1);
});
