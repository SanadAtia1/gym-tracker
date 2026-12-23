// Workout sessions (one per calendar date) and the sets logged in them.
const express = require('express');
const db = require('../db.js');
const {
    fail,
    stringValue,
    positiveInt,
    validDay,
    isValidCalendarDate,
    parseSetValue
} = require('../lib/validation.js');
const {
    findOwnedSession,
    ownsExercise,
    ownsLog,
    previousPerformanceCte,
    previousPerformanceJoin
} = require('../lib/queries.js');

const router = express.Router();
const maxSessionNotesLength = 2000;
const maxBatchSets = 20;
const duplicateSessionMessage = 'A session already exists for today.';

function nextSplitDay(lastDayLogged, splitDays) {
    const clamped = Math.min(Math.max(Number(lastDayLogged) || 0, 0), splitDays);
    if (clamped < 1) {
        return 1;
    }
    return (clamped % splitDays) + 1;
}

function countSessionLogs(sessionId) {
    return db.prepare(`
        SELECT COUNT(*) AS count FROM logs WHERE sessionRef = ?
    `).get(sessionId).count;
}

function countUnloggedExercises(sessionId, day, userId) {
    return db.prepare(`
        SELECT COUNT(*) AS count
        FROM exercises e
        JOIN junction j ON j.exerciseRef = e.exercise_id
        LEFT JOIN logs l ON l.exerciseRef = e.exercise_id AND l.sessionRef = ?
        WHERE l.log_id IS NULL AND j.day = ? AND e.userRef = ?
    `).get(sessionId, day, userId).count;
}

function findSessionByDate(date, userId) {
    return db.prepare('SELECT * FROM sessions WHERE date = ? AND userRef = ?')
        .get(date, userId);
}

function insertSession(date, day, userId) {
    return db.prepare('INSERT INTO sessions (date, dayLogged, userRef) VALUES (?, ?, ?)')
        .run(date, day, userId).lastInsertRowid;
}

// Start a session for a chosen day. Unlike start-today, this lets the user
// pick any day in their split (for example, to skip one).
router.post('/sessions', (req, res) => {
    const day = validDay(req.body.day);
    const sessionDate = stringValue(req.body.date);
    if (day === null || !isValidCalendarDate(sessionDate)) {
        return fail(res, 400, 'Invalid workout day or date.');
    }

    // The browser supplies its local YYYY-MM-DD value so late-night workouts
    // are not shifted by SQLite's UTC-based CURRENT_DATE.
    if (findSessionByDate(sessionDate, req.user.user_id)) {
        return fail(res, 409, duplicateSessionMessage);
    }

    try {
        const sessID = insertSession(sessionDate, day, req.user.user_id);
        return res.status(201).json({
            success: true,
            message: 'Session created',
            sessID,
            day,
            notes: ''
        });
    } catch (error) {
        // The UNIQUE(userRef, date) index is the backstop for duplicates.
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return fail(res, 409, duplicateSessionMessage);
        }
        throw error;
    }
});

// One-tap start: resume today's session if it exists, otherwise open the next
// day in the user's split after their most recent workout.
router.post('/sessions/start-today', (req, res) => {
    const sessionDate = stringValue(req.body.date);
    if (!isValidCalendarDate(sessionDate)) {
        return fail(res, 400, 'Invalid date.');
    }

    const existing = findSessionByDate(sessionDate, req.user.user_id);
    if (existing) {
        const logCount = countSessionLogs(existing.session_id);
        const unloggedCount = countUnloggedExercises(
            existing.session_id,
            existing.dayLogged,
            req.user.user_id
        );
        const complete = unloggedCount === 0 && logCount > 0;
        return res.json({
            success: true,
            created: false,
            sessID: existing.session_id,
            day: existing.dayLogged,
            notes: existing.notes || '',
            hasLogs: logCount > 0,
            unloggedCount,
            complete,
            message: complete
                ? `Day ${existing.dayLogged} is already logged for today.`
                : `Resuming today's Day ${existing.dayLogged} session.`
        });
    }

    const lastSession = db.prepare(`
        SELECT dayLogged
        FROM sessions
        WHERE userRef = ?
        ORDER BY date DESC, session_id DESC
        LIMIT 1
    `).get(req.user.user_id);
    const day = nextSplitDay(lastSession?.dayLogged, req.user.split_days);
    let sessID;
    try {
        sessID = insertSession(sessionDate, day, req.user.user_id);
    } catch (error) {
        // Two taps at once can both find no session; the unique index lets
        // only the first insert through.
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return fail(res, 409, duplicateSessionMessage);
        }
        throw error;
    }

    return res.status(201).json({
        success: true,
        created: true,
        sessID,
        day,
        notes: '',
        hasLogs: false,
        unloggedCount: countUnloggedExercises(sessID, day, req.user.user_id),
        complete: false,
        message: `Started Day ${day} for today.`
    });
});

// Save or clear an optional note on a workout session.
router.patch('/sessions/:id/notes', (req, res) => {
    const sessionID = positiveInt(req.params.id);
    const notes = stringValue(req.body.notes).trim();

    if (notes.length > maxSessionNotesLength) {
        return fail(res, 400, `Notes must be ${maxSessionNotesLength} characters or fewer.`);
    }
    if (!sessionID || !findOwnedSession(sessionID, req.user.user_id)) {
        return fail(res, 404, 'Session not found.');
    }

    db.prepare(`
        UPDATE sessions SET notes = ? WHERE session_id = ? AND userRef = ?
    `).run(notes || null, sessionID, req.user.user_id);

    return res.json({
        success: true,
        notes,
        message: notes ? 'Session note saved.' : 'Session note cleared.'
    });
});

// Return the user's session for a calendar date with its logs. session is
// null when nothing was started that day.
router.get('/sessions/:date', (req, res) => {
    const sessionDate = req.params.date;
    if (!isValidCalendarDate(sessionDate)) {
        return fail(res, 400, 'Invalid date.');
    }

    const session = findSessionByDate(sessionDate, req.user.user_id);
    if (!session) {
        return res.json({
            success: true,
            session: null,
            logs: [],
            unloggedCount: 0,
            message: 'No session on this day'
        });
    }

    const logs = db.prepare(`
        SELECT e.exercise, e.exercise_id, l.weight, l.reps, l.log_id
        FROM logs l
        JOIN exercises e ON e.exercise_id = l.exerciseRef
        WHERE l.sessionRef = ?
        ORDER BY e.exercise COLLATE NOCASE ASC, l.log_id ASC
    `).all(session.session_id);

    return res.json({
        success: true,
        session,
        logs,
        unloggedCount: countUnloggedExercises(
            session.session_id,
            session.dayLogged,
            req.user.user_id
        )
    });
});

// Exercises assigned to the session's day that have not been logged in it
// yet, with Previous performance for the multi-set form prefills.
router.get('/sessions/:id/day/:day', (req, res) => {
    const sessionID = positiveInt(req.params.id);
    const day = validDay(req.params.day);
    if (!sessionID || day === null) {
        return fail(res, 400, 'Invalid session or day.');
    }
    if (!findOwnedSession(sessionID, req.user.user_id)) {
        return fail(res, 404, 'Session not found.');
    }

    // LEFT JOIN keeps every exercise assigned to the day; l.log_id IS NULL
    // narrows that list to exercises not yet logged in this session.
    const exercises = db.prepare(`
        ${previousPerformanceCte}
        SELECT e.exercise, e.exercise_id, j.target_sets, j.target_reps,
               ml.weight, ml.reps
        FROM exercises e
        JOIN junction j ON j.exerciseRef = e.exercise_id
        LEFT JOIN logs l ON l.exerciseRef = e.exercise_id AND l.sessionRef = ?
        ${previousPerformanceJoin}
        WHERE l.log_id IS NULL AND j.day = ? AND e.userRef = ?
        ORDER BY j.junction_id ASC
    `).all(req.user.user_id, sessionID, day, req.user.user_id);

    return res.json({ success: true, exercises });
});

// Allow deletion only while a session contains no workout logs, so this
// action can never wipe out workout history by accident.
router.delete('/sessions/:id', (req, res) => {
    const sessionID = positiveInt(req.params.id);
    if (!sessionID || !findOwnedSession(sessionID, req.user.user_id)) {
        return fail(res, 404, 'Session not found.');
    }
    if (countSessionLogs(sessionID) > 0) {
        return fail(res, 409, 'Cannot delete a session that contains logs.');
    }

    db.prepare('DELETE FROM sessions WHERE session_id = ? AND userRef = ?')
        .run(sessionID, req.user.user_id);
    return res.json({ success: true, message: 'Session deleted' });
});

// Insert one or more sets for one exercise in a single transaction so a
// failed validation cannot leave a partial multi-set log behind.
router.post('/logs/batch', (req, res) => {
    const sessionID = positiveInt(req.body.sessionID);
    const exerciseID = positiveInt(req.body.exerciseID);
    const { sets } = req.body;
    if (!sessionID || !exerciseID || !Array.isArray(sets) || sets.length === 0) {
        return fail(res, 400, 'Provide a session, exercise, and at least one set.');
    }
    if (sets.length > maxBatchSets) {
        return fail(res, 400, `You can log at most ${maxBatchSets} sets at once.`);
    }

    const parsedSets = sets.map((set) => ({
        weight: parseSetValue(set?.weight, { integer: false }),
        reps: parseSetValue(set?.reps, { integer: true })
    }));
    if (parsedSets.some((set) => set.weight === null || set.reps === null)) {
        return fail(res, 400, 'Each set needs a non-negative weight and whole-number reps.');
    }

    if (
        !findOwnedSession(sessionID, req.user.user_id) ||
        !ownsExercise(exerciseID, req.user.user_id)
    ) {
        return fail(res, 404, 'Session or exercise not found.');
    }

    const insertLog = db.prepare(`
        INSERT INTO logs (sessionRef, exerciseRef, weight, reps)
        VALUES (?, ?, ?, ?)
    `);
    const logIds = db.transaction(() => parsedSets.map((set) =>
        insertLog.run(sessionID, exerciseID, set.weight, set.reps).lastInsertRowid
    ))();

    return res.status(201).json({
        success: true,
        message: `Logged ${parsedSets.length} set${parsedSets.length === 1 ? '' : 's'}.`,
        logIDs: logIds,
        sets: parsedSets
    });
});

// Delete one log. Ownership is applied through its parent session.
router.delete('/logs/:id', (req, res) => {
    const logID = positiveInt(req.params.id);
    if (!logID || !ownsLog(logID, req.user.user_id)) {
        return fail(res, 404, 'Log not found.');
    }

    db.prepare('DELETE FROM logs WHERE log_id = ?').run(logID);
    return res.json({ success: true, message: 'Log deleted' });
});

// Update either or both performance values on an existing log.
router.patch('/logs/:id', (req, res) => {
    const logID = positiveInt(req.params.id);
    if (!logID || !ownsLog(logID, req.user.user_id)) {
        return fail(res, 404, 'Log not found.');
    }

    const { weight, reps } = req.body;
    const hasWeight = weight !== undefined && String(weight).trim() !== '';
    const hasReps = reps !== undefined && String(reps).trim() !== '';
    const weightValue = parseSetValue(weight, { integer: false });
    const repsValue = parseSetValue(reps, { integer: true });

    if (!hasWeight && !hasReps) {
        return fail(res, 400, 'No valid entries provided.');
    }
    if ((hasWeight && weightValue === null) || (hasReps && repsValue === null)) {
        return fail(res, 400, 'Weight must be non-negative and reps must be a non-negative whole number.');
    }

    db.prepare(`
        UPDATE logs
        SET weight = COALESCE(?, weight), reps = COALESCE(?, reps)
        WHERE log_id = ?
    `).run(hasWeight ? weightValue : null, hasReps ? repsValue : null, logID);

    return res.json({ success: true, message: 'Log updated' });
});

module.exports = router;
