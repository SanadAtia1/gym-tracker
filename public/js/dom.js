// Elements used by more than one module. Elements that only one module
// touches are looked up in that module.
export const dayForm = document.getElementById('day-form');
export const inputDay = document.getElementById('day-select');
export const dayHead = document.getElementById('day-header');
export const dayList = document.querySelector('.exercise-list');

export const sessionForm = document.getElementById('session-form');
export const inputDate = document.getElementById('sess-date');
export const sessHead = document.getElementById('session-header');
export const logList = document.querySelector('.sess-log-list');

export function showList(list) {
    list.replaceChildren();
    list.style.display = 'inline-block';
}

export function hideList(list) {
    list.replaceChildren();
    list.style.display = 'none';
}
