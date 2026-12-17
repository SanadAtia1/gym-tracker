// Progress view: a line chart of one exercise's max weight, volume or e1RM.
import { api } from './api.js';
import { displayMsg } from './ui.js';
import { plural } from './format.js';

const exerciseSelect = document.getElementById('progress-exercise');
const metricSelect = document.getElementById('progress-metric');
const chart = document.getElementById('progress-chart');
const chartEmpty = document.getElementById('progress-chart-empty');
const svgNs = 'http://www.w3.org/2000/svg';
const metricLabels = { maxWeight: 'Max weight', volume: 'Volume', estimated1rm: 'Est. 1RM' };

let points = [];

function svgEl(tag, attributes = {}) {
    const element = document.createElementNS(svgNs, tag);
    Object.entries(attributes).forEach(([name, value]) => {
        element.setAttribute(name, String(value));
    });
    return element;
}

function showEmpty(message) {
    points = [];
    chart.replaceChildren();
    chartEmpty.textContent = message;
    chartEmpty.classList.remove('hidden');
}

// Soft gradient under the line (purely decorative).
function areaGradient() {
    const defs = svgEl('defs');
    const gradient = svgEl('linearGradient', { x1: 0, y1: 0, x2: 0, y2: 1 });
    gradient.id = 'chart-area-fill';
    [['0%', '0.28'], ['100%', '0']].forEach(([offset, opacity]) => {
        gradient.appendChild(svgEl('stop', {
            offset,
            'stop-color': '#FFDB58',
            'stop-opacity': opacity
        }));
    });
    defs.appendChild(gradient);
    return defs;
}

function renderChart() {
    const metric = metricSelect.value;
    chart.replaceChildren();

    if (!points.length) {
        chartEmpty.textContent = 'No logged sets yet for this exercise.';
        chartEmpty.classList.remove('hidden');
        return;
    }
    chartEmpty.classList.add('hidden');

    const values = points.map((point) => Number(point[metric]) || 0);
    const width = 640;
    const height = 260;
    const padding = { top: 20, right: 24, bottom: 44, left: 52 };
    const plotWidth = width - padding.left - padding.right;
    const plotHeight = height - padding.top - padding.bottom;
    const baseline = padding.top + plotHeight;
    const minValue = Math.min(...values);
    const maxValue = Math.max(...values);
    const valueSpan = maxValue - minValue || 1;
    const yMin = Math.max(0, minValue - valueSpan * 0.1);
    const yMax = maxValue + valueSpan * 0.1;
    const ySpan = yMax - yMin || 1;

    const coords = points.map((point, index) => ({
        x: padding.left + (
            points.length === 1
                ? plotWidth / 2
                : (index / (points.length - 1)) * plotWidth
        ),
        y: baseline - ((Number(point[metric]) - yMin) / ySpan) * plotHeight,
        point
    }));

    const svg = svgEl('svg', {
        viewBox: `0 0 ${width} ${height}`,
        class: 'progress-chart-svg',
        role: 'img',
        'aria-label': `${metricLabels[metric] || metricLabels.maxWeight} over ${points.length} sessions`
    });

    svg.appendChild(svgEl('path', {
        d: `M ${padding.left} ${padding.top} V ${baseline} H ${padding.left + plotWidth}`,
        class: 'chart-axis'
    }));

    // Five horizontal grid lines with value labels.
    for (let tick = 0; tick <= 4; tick += 1) {
        const value = yMin + (ySpan * tick) / 4;
        const y = baseline - (tick / 4) * plotHeight;
        svg.appendChild(svgEl('line', {
            x1: padding.left, x2: padding.left + plotWidth, y1: y, y2: y, class: 'chart-grid'
        }));
        const label = svgEl('text', {
            x: padding.left - 8, y: y + 4, 'text-anchor': 'end', class: 'chart-label'
        });
        label.textContent = Number.isInteger(value) ? String(value) : value.toFixed(1);
        svg.appendChild(label);
    }

    if (coords.length > 1) {
        const linePoints = coords.map((coord) => `${coord.x},${coord.y}`).join(' ');
        svg.appendChild(areaGradient());
        svg.appendChild(svgEl('polygon', {
            points: `${coords[0].x},${baseline} ${linePoints} ${coords[coords.length - 1].x},${baseline}`,
            class: 'chart-area'
        }));
        // Normalised length lets CSS animate the line drawing in.
        svg.appendChild(svgEl('polyline', { points: linePoints, pathLength: 1, class: 'chart-line' }));
    }

    // Date labels on the first, middle and last points.
    const labelIndexes = new Set([0, coords.length - 1]);
    if (coords.length > 2) {
        labelIndexes.add(Math.floor((coords.length - 1) / 2));
    }

    coords.forEach((coord, index) => {
        const circle = svgEl('circle', { cx: coord.x, cy: coord.y, r: 4.5, class: 'chart-point' });
        circle.style.animationDelay =
            `${Math.round((index / Math.max(coords.length - 1, 1)) * 700)}ms`;
        const title = svgEl('title');
        title.textContent =
            `${coord.point.date}: ${coord.point[metric]} (${plural(coord.point.setCount, 'set')})`;
        circle.appendChild(title);
        svg.appendChild(circle);

        if (labelIndexes.has(index)) {
            const dateLabel = svgEl('text', {
                x: coord.x, y: height - 14, 'text-anchor': 'middle', class: 'chart-label'
            });
            dateLabel.textContent = coord.point.date.slice(5);
            svg.appendChild(dateLabel);
        }
    });

    chart.appendChild(svg);
}

async function loadExerciseHistory(exerciseId) {
    if (!exerciseId) {
        showEmpty('Choose an exercise to see its chart.');
        return;
    }

    const data = await api(`/progress/exercises/${exerciseId}`);
    if (!data.success) {
        displayMsg(data.message || 'Could not load exercise history.', true);
        return;
    }

    points = data.points || [];
    renderChart();
}

// Refill the exercise picker, keeping the current choice if it still exists.
export async function loadProgressExercises() {
    const data = await api('/progress/exercises');
    if (!data.success) {
        displayMsg(data.message || 'Could not load exercises.', true);
        return;
    }

    const previousValue = exerciseSelect.value;
    exerciseSelect.replaceChildren(new Option('Select an exercise', ''));
    data.exercises.forEach((exercise) => {
        exerciseSelect.add(new Option(exercise.exercise, String(exercise.exercise_id)));
    });

    if (previousValue && [...exerciseSelect.options].some((opt) => opt.value === previousValue)) {
        exerciseSelect.value = previousValue;
        loadExerciseHistory(previousValue);
    } else {
        showEmpty(data.exercises.length
            ? 'Choose an exercise to see its chart.'
            : 'Log a few workouts to unlock progress charts.');
    }
}

exerciseSelect.addEventListener('change', () => {
    loadExerciseHistory(exerciseSelect.value);
});

metricSelect.addEventListener('change', () => {
    if (points.length) {
        renderChart();
    }
});
