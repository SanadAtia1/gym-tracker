// Queries shared by more than one route file.
const db = require('../db.js');

// Ownership checks. Logs carry no userRef, so they are scoped through their
// parent session. These keep one user from touching another's rows by ID.
function findOwnedSession(sessionId, userId) {
    return db.prepare('SELECT * FROM sessions WHERE session_id = ? AND userRef = ?')
        .get(sessionId, userId);
}

function ownsExercise(exerciseId, userId) {
    return Boolean(
        db.prepare('SELECT 1 FROM exercises WHERE exercise_id = ? AND userRef = ?')
            .get(exerciseId, userId)
    );
}

function ownsLog(logId, userId) {
    return Boolean(db.prepare(`
        SELECT 1
        FROM logs l
        JOIN sessions s ON s.session_id = l.sessionRef
        WHERE l.log_id = ? AND s.userRef = ?
    `).get(logId, userId));
}

// The same lift can appear on several days with different prescriptions
// (e.g. incline 4x8 vs 3x10). "Previous" follows the progression track: the
// heaviest set from the most recent session whose day programmed the same
// target sets/reps. Join it as `ml` with ml.session_rank = 1 AND ml.set_rank = 1.
// The single placeholder is the user ID.
const previousPerformanceCte = `
    WITH matching_logs AS (
        SELECT l.exerciseRef, l.weight, l.reps,
               j_match.target_sets, j_match.target_reps,
               ROW_NUMBER() OVER (
                   PARTITION BY l.exerciseRef, j_match.target_sets, j_match.target_reps, s.session_id
                   ORDER BY l.weight DESC, l.reps DESC, l.log_id ASC
               ) AS set_rank,
               DENSE_RANK() OVER (
                   PARTITION BY l.exerciseRef, j_match.target_sets, j_match.target_reps
                   ORDER BY s.date DESC, s.session_id DESC
               ) AS session_rank
        FROM logs l
        JOIN sessions s ON s.session_id = l.sessionRef
        JOIN junction j_match ON j_match.exerciseRef = l.exerciseRef
            AND j_match.day = s.dayLogged
        WHERE s.userRef = ?
    )
`;
const previousPerformanceJoin = `
    LEFT JOIN matching_logs ml ON ml.exerciseRef = e.exercise_id
        AND ml.target_sets IS j.target_sets
        AND ml.target_reps IS j.target_reps
        AND ml.session_rank = 1
        AND ml.set_rank = 1
`;

// An exercise that is on no day and has no logs is just a leftover name.
// Exercises with logs are kept so their history survives.
const deleteUnusedExercisesSql = `
    DELETE FROM exercises
    WHERE NOT EXISTS (SELECT 1 FROM junction j WHERE j.exerciseRef = exercises.exercise_id)
      AND NOT EXISTS (SELECT 1 FROM logs l WHERE l.exerciseRef = exercises.exercise_id)
`;

module.exports = {
    findOwnedSession,
    ownsExercise,
    ownsLog,
    previousPerformanceCte,
    previousPerformanceJoin,
    deleteUnusedExercisesSql
};
