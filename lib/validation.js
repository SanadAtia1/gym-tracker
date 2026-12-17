const maxSplitDays = 14;

// Every response uses { success, message, ...data } with a matching HTTP status.
function fail(res, status, message, extra = {}) {
    return res.status(status).json({ success: false, message, ...extra });
}

// A request value as a string, or '' when it is missing or not a string.
function stringValue(value) {
    return typeof value === 'string' ? value : '';
}

function normalizeEmail(value) {
    return stringValue(value).trim().toLowerCase();
}

function isValidPassword(password) {
    return password.length >= 8 && password.length <= 128;
}

// Parse a route or body value as a positive whole-number ID, or return null.
function positiveInt(value) {
    const number = Number(value);
    return Number.isInteger(number) && number > 0 ? number : null;
}

function validDay(value) {
    const day = positiveInt(value);
    return day !== null && day <= maxSplitDays ? day : null;
}

// Validate YYYY-MM-DD without allowing JavaScript's Date parser to silently
// turn impossible dates such as February 31 into a different calendar day.
function isValidCalendarDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
        return false;
    }

    const [year, month, day] = value.split('-').map(Number);
    const parsed = new Date(Date.UTC(year, month - 1, day));
    return parsed.getUTCFullYear() === year &&
        parsed.getUTCMonth() === month - 1 &&
        parsed.getUTCDate() === day;
}

// Weight must be a non-negative number and reps a non-negative whole number.
// Blank strings are rejected rather than silently becoming 0.
function parseSetValue(value, { integer }) {
    if (value === undefined || value === null || String(value).trim() === '') {
        return null;
    }
    const number = Number(value);
    if (!Number.isFinite(number) || number < 0 || (integer && !Number.isInteger(number))) {
        return null;
    }
    return number;
}

module.exports = {
    maxSplitDays,
    fail,
    stringValue,
    normalizeEmail,
    isValidPassword,
    positiveInt,
    validDay,
    isValidCalendarDate,
    parseSetValue
};
