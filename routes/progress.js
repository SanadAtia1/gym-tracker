// Read-only data for the Progress view: per-exercise charts and the heatmap.
const express = require('express');
const db = require('../db.js');
const { fail, positiveInt } = require('../lib/validation.js');

const router = express.Router();

function round2(value) {
    return Math.round(value * 100) / 100;
}

// Exercises that already have at least one log, for the progress chart picker.
router.get('/progress/exercises', (req, res) => {
    const exercises = db.prepare(`
        SELECT DISTINCT e.exercise_id, e.exercise
        FROM exercises e
        JOIN logs l ON l.exerciseRef = e.exercise_id
        JOIN sessions s ON s.session_id = l.sessionRef
        WHERE e.userRef = ? AND s.userRef = ?
        ORDER BY e.exercise COLLATE NOCASE ASC
    `).all(req.user.user_id, req.user.user_id);

    return res.json({ success: true, exercises });
});

// Per-session aggregates for one exercise: max weight, volume, and Epley 1RM.
router.get('/progress/exercises/:id', (req, res) => {
    const exerciseId = positiveInt(req.params.id);
    const exercise = exerciseId && db.prepare(`
        SELECT exercise_id, exercise
        FROM exercises
        WHERE exercise_id = ? AND userRef = ?
    `).get(exerciseId, req.user.user_id);
    if (!exercise) {
        return fail(res, 404, 'Exercise not found.');
    }

    const rows = db.prepare(`
        SELECT s.date, l.weight, l.reps, l.log_id, s.session_id
        FROM logs l
        JOIN sessions s ON s.session_id = l.sessionRef
        WHERE l.exerciseRef = ? AND s.userRef = ?
        ORDER BY s.date ASC, l.log_id ASC
    `).all(exerciseId, req.user.user_id);

    const bySession = new Map();
    for (const row of rows) {
        let point = bySession.get(row.session_id);
        if (!point) {
            point = { date: row.date, sets: [], maxWeight: 0, volume: 0, estimated1rm: 0 };
            bySession.set(row.session_id, point);
        }
        point.sets.push({ weight: row.weight, reps: row.reps });
        point.maxWeight = Math.max(point.maxWeight, row.weight);
        point.volume += row.weight * row.reps;
        point.estimated1rm = Math.max(point.estimated1rm, row.weight * (1 + row.reps / 30));
    }

    const points = [...bySession.values()].map((point) => ({
        date: point.date,
        maxWeight: point.maxWeight,
        volume: round2(point.volume),
        estimated1rm: round2(point.estimated1rm),
        setCount: point.sets.length,
        sets: point.sets
    }));

    return res.json({
        success: true,
        exercise: exercise.exercise,
        exerciseId: exercise.exercise_id,
        points
    });
});

// Calendar dates that have a workout session, used by the consistency heatmap.
router.get('/progress/consistency', (req, res) => {
    const requestedYear = Number(req.query.year);
    const year = Number.isInteger(requestedYear) && requestedYear >= 2000 && requestedYear <= 2100
        ? requestedYear
        : new Date().getFullYear();

    const days = db.prepare(`
        SELECT s.date, s.dayLogged,
               (SELECT COUNT(*) FROM logs l WHERE l.sessionRef = s.session_id) AS logCount
        FROM sessions s
        WHERE s.userRef = ? AND s.date >= ? AND s.date <= ?
        ORDER BY s.date ASC
    `).all(req.user.user_id, `${year}-01-01`, `${year}-12-31`);

    return res.json({ success: true, year, days });
});

module.exports = router;
