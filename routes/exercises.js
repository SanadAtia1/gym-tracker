// Split setup: the number of days, and which exercises sit on each day.
const express = require('express');
const db = require('../db.js');
const { maxSplitDays, fail, stringValue, positiveInt, validDay } = require('../lib/validation.js');
const {
    previousPerformanceCte,
    previousPerformanceJoin,
    deleteUnusedExercisesSql
} = require('../lib/queries.js');

const router = express.Router();
const maxExerciseNameLength = 100;
const targetsMessage = 'Enter a name and positive whole numbers for day, sets, and reps.';
const nameLengthMessage = `Exercise names must be ${maxExerciseNameLength} characters or fewer.`;

// Store split length with the account so it follows the user across devices.
router.patch('/users/me/split', (req, res) => {
    const splitDays = validDay(req.body.splitDays);
    if (splitDays === null) {
        return fail(res, 400, `Split must contain between 1 and ${maxSplitDays} days.`);
    }

    db.prepare('UPDATE users SET split_days = ? WHERE user_id = ?')
        .run(splitDays, req.user.user_id);
    return res.json({
        success: true,
        message: `Split updated to ${splitDays} days`,
        splitDays
    });
});

// Return the exercises assigned to a workout day, including each exercise's
// latest logged performance (see previousPerformanceCte).
router.get('/days/:day', (req, res) => {
    const day = validDay(req.params.day);
    if (day === null) {
        return fail(res, 400, 'Invalid workout day.');
    }

    const exercises = db.prepare(`
        ${previousPerformanceCte}
        SELECT e.exercise, e.exercise_id, j.target_sets, j.target_reps,
               ml.weight, ml.reps, j.junction_id, j.day
        FROM exercises e
        JOIN junction j ON j.exerciseRef = e.exercise_id
        ${previousPerformanceJoin}
        WHERE j.day = ? AND e.userRef = ?
        ORDER BY j.junction_id ASC
    `).all(req.user.user_id, day, req.user.user_id);

    return res.json({ success: true, exercises });
});

// Create or reuse an exercise, then assign it to the selected workout day.
router.post('/exercises', (req, res) => {
    const exercise = stringValue(req.body.exercise).trim();
    const day = validDay(req.body.day);
    const targetSets = positiveInt(req.body.sets);
    const targetReps = positiveInt(req.body.reps);

    if (!exercise || day === null || targetSets === null || targetReps === null) {
        return fail(res, 400, targetsMessage);
    }
    if (exercise.length > maxExerciseNameLength) {
        return fail(res, 400, nameLengthMessage);
    }

    // Keep creation and day assignment atomic: either both database changes
    // succeed or neither is saved.
    const createExercise = db.transaction(() => {
        // Reuse an existing exercise for this user so multiple workout days
        // point to the same exercise_id and therefore share log history.
        // Targets live on junction so each day can keep its own prescription.
        const existing = db.prepare(`
            SELECT exercise_id
            FROM exercises
            WHERE exercise = ? AND userRef = ?
        `).get(exercise, req.user.user_id);

        const exerciseID = existing
            ? existing.exercise_id
            : db.prepare('INSERT INTO exercises (exercise, userRef) VALUES (?, ?)')
                .run(exercise, req.user.user_id).lastInsertRowid;

        // The junction table represents the many-to-many relationship between
        // workout days and exercises. INSERT OR IGNORE prevents duplicate pairs.
        const assignment = db.prepare(`
            INSERT OR IGNORE INTO junction (day, exerciseRef, target_sets, target_reps)
            VALUES (?, ?, ?, ?)
        `).run(day, exerciseID, targetSets, targetReps);

        // Throwing rolls the whole transaction back, including any ID the
        // ignored insert reserved.
        if (assignment.changes === 0) {
            const error = new Error('Exercise already assigned');
            error.code = 'EXERCISE_ALREADY_ASSIGNED';
            throw error;
        }

        return exerciseID;
    });

    try {
        const exerciseID = createExercise();
        return res.status(201).json({
            success: true,
            message: 'Exercise added',
            exerciseID
        });
    } catch (error) {
        if (error.code === 'EXERCISE_ALREADY_ASSIGNED') {
            return fail(res, 409, 'That exercise is already assigned to this day.');
        }
        console.error('Error creating exercise:', error);
        return fail(res, 500, 'Unable to add exercise.');
    }
});

// Update the name of an exercise and/or the day-specific target prescription.
router.patch('/exercises/:id', (req, res) => {
    const exerciseID = positiveInt(req.params.id);
    const current = exerciseID && db.prepare(`
        SELECT * FROM exercises WHERE exercise_id = ? AND userRef = ?
    `).get(exerciseID, req.user.user_id);

    if (!current) {
        return fail(res, 404, 'Exercise not found.');
    }

    const exercise = req.body.exercise === undefined
        ? current.exercise
        : stringValue(req.body.exercise).trim();
    const updatingTargets = req.body.sets !== undefined || req.body.reps !== undefined;
    const day = validDay(req.body.day);
    const targetSets = positiveInt(req.body.sets);
    const targetReps = positiveInt(req.body.reps);

    if (!exercise) {
        return fail(res, 400, 'Enter a name for the exercise.');
    }
    if (exercise.length > maxExerciseNameLength) {
        return fail(res, 400, nameLengthMessage);
    }
    if (updatingTargets && (day === null || targetSets === null || targetReps === null)) {
        return fail(res, 400, targetsMessage);
    }

    try {
        const updateExercise = db.transaction(() => {
            db.prepare(`
                UPDATE exercises
                SET exercise = ?
                WHERE exercise_id = ? AND userRef = ?
            `).run(exercise, exerciseID, req.user.user_id);

            if (!updatingTargets) {
                return {};
            }

            const assignment = db.prepare(`
                UPDATE junction
                SET target_sets = ?, target_reps = ?
                WHERE day = ? AND exerciseRef = ?
            `).run(targetSets, targetReps, day, exerciseID);

            if (assignment.changes === 0) {
                const error = new Error('Exercise not assigned to day');
                error.code = 'EXERCISE_NOT_ON_DAY';
                throw error;
            }

            return { day, target_sets: targetSets, target_reps: targetReps };
        });

        const dayTargets = updateExercise();

        return res.json({
            success: true,
            message: 'Exercise updated',
            exercise: {
                exercise_id: exerciseID,
                exercise,
                ...dayTargets
            }
        });
    } catch (error) {
        if (error.code === 'SQLITE_CONSTRAINT_UNIQUE') {
            return fail(res, 409, 'Another exercise already uses that name.');
        }
        if (error.code === 'EXERCISE_NOT_ON_DAY') {
            return fail(res, 404, 'Exercise was not assigned to that day.');
        }
        console.error('Error updating exercise:', error);
        return fail(res, 500, 'Unable to update exercise.');
    }
});

// Detach an exercise from one workout day without deleting its log history.
router.delete('/days/:day/exercises/:id', (req, res) => {
    const day = validDay(req.params.day);
    const exerciseID = positiveInt(req.params.id);

    if (day === null || exerciseID === null) {
        return fail(res, 400, 'Invalid day or exercise.');
    }

    const removed = db.transaction(() => {
        // Delete only the day assignment. The exercise and its logs remain
        // available if it is assigned to another day later.
        const result = db.prepare(`
            DELETE FROM junction
            WHERE day = ? AND exerciseRef = ?
              AND exerciseRef IN (
                  SELECT exercise_id FROM exercises WHERE userRef = ?
              )
        `).run(day, exerciseID, req.user.user_id);

        if (result.changes > 0) {
            db.prepare(`${deleteUnusedExercisesSql} AND exercise_id = ?`).run(exerciseID);
        }
        return result.changes > 0;
    })();

    if (!removed) {
        return fail(res, 404, 'Exercise was not assigned to that day.');
    }

    return res.json({
        success: true,
        message: 'Exercise removed from day.'
    });
});

module.exports = router;
