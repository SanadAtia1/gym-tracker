// Throwaway demo accounts, so a visitor can try the app without signing up.
// Each visitor gets their own account seeded with about twelve weeks of
// training, so nobody sees or overwrites another visitor's changes. Demo
// accounts have no usable password, are deleted on sign-out, and are purged
// after demoAccountTtlHours (see purge.js).
const crypto = require('node:crypto');
const db = require('../db.js');

const demoAccountTtlHours = 24;
const demoSessionDurationMs = demoAccountTtlHours * 60 * 60 * 1000;
const maxLiveDemoAccounts = 500;
const demoSplitDays = 4;
const historyDays = 84;
// Monday, Tuesday, Thursday, Saturday.
const trainingWeekdays = new Set([1, 2, 4, 6]);

// One row per lift per day. Bench Press appears on Day 1 (heavy) and Day 4
// (volume) to show per-day targets. `step` is the weight added each time
// that day comes round; weights are rounded to the nearest 2.5 lbs.
const program = [
    { day: 1, exercise: 'Bench Press', sets: 3, reps: 5, start: 155, step: 2.5 },
    { day: 1, exercise: 'Overhead Press', sets: 3, reps: 8, start: 85, step: 1.25 },
    { day: 1, exercise: 'Incline Dumbbell Press', sets: 3, reps: 10, start: 50, step: 1 },
    { day: 1, exercise: 'Triceps Pushdown', sets: 3, reps: 12, start: 40, step: 1 },

    { day: 2, exercise: 'Deadlift', sets: 3, reps: 5, start: 245, step: 5 },
    { day: 2, exercise: 'Barbell Row', sets: 3, reps: 8, start: 125, step: 2.5 },
    { day: 2, exercise: 'Lat Pulldown', sets: 3, reps: 10, start: 110, step: 2 },
    { day: 2, exercise: 'Dumbbell Curl', sets: 3, reps: 12, start: 25, step: 0.5 },

    { day: 3, exercise: 'Back Squat', sets: 3, reps: 5, start: 205, step: 5 },
    { day: 3, exercise: 'Romanian Deadlift', sets: 3, reps: 8, start: 165, step: 2.5 },
    { day: 3, exercise: 'Leg Press', sets: 3, reps: 10, start: 270, step: 5 },
    { day: 3, exercise: 'Calf Raise', sets: 4, reps: 15, start: 90, step: 2.5 },

    { day: 4, exercise: 'Bench Press', sets: 4, reps: 8, start: 125, step: 2.5 },
    { day: 4, exercise: 'Seated Cable Row', sets: 3, reps: 10, start: 100, step: 2 },
    { day: 4, exercise: 'Lateral Raise', sets: 3, reps: 15, start: 15, step: 0.5 },
    { day: 4, exercise: 'Face Pull', sets: 3, reps: 15, start: 35, step: 1 }
];

const sessionNotes = [
    'Felt strong today. Bar speed was good on every set.',
    'Left shoulder a bit tight. Warm up longer next time.',
    'Short on sleep, still hit every rep.',
    'Last set was a grind. Hold this weight next week.',
    'Gym was packed, so I swapped the order around.'
];

const roundToPlate = (weight) => Math.round(weight / 2.5) * 2.5;
const isoDate = (date) => date.toISOString().slice(0, 10);

function countLiveDemoAccounts() {
    return db.prepare('SELECT COUNT(*) AS count FROM users WHERE is_demo = 1').get().count;
}

// Returns the new user's ID. Everything is inserted in one transaction, so a
// failure never leaves a half-seeded account behind.
function createDemoAccount() {
    const email = `demo-${crypto.randomBytes(8).toString('hex')}@demo.invalid`;

    return db.transaction(() => {
        // 'demo:' is not a valid scrypt hash, so no password can ever match.
        const userId = db.prepare(`
            INSERT INTO users (name, email, password_hash, email_verified_at, split_days, is_demo)
            VALUES ('Demo lifter', ?, 'demo:no-password', CURRENT_TIMESTAMP, ?, 1)
        `).run(email, demoSplitDays).lastInsertRowid;

        const insertExercise = db.prepare('INSERT INTO exercises (exercise, userRef) VALUES (?, ?)');
        const insertJunction = db.prepare(`
            INSERT INTO junction (day, exerciseRef, target_sets, target_reps) VALUES (?, ?, ?, ?)
        `);
        const exerciseIds = new Map();
        for (const lift of program) {
            if (!exerciseIds.has(lift.exercise)) {
                exerciseIds.set(lift.exercise, insertExercise.run(lift.exercise, userId).lastInsertRowid);
            }
            insertJunction.run(lift.day, exerciseIds.get(lift.exercise), lift.sets, lift.reps);
        }

        const insertSession = db.prepare(`
            INSERT INTO sessions (date, dayLogged, userRef, notes) VALUES (?, ?, ?, ?)
        `);
        const insertLog = db.prepare(`
            INSERT INTO logs (sessionRef, exerciseRef, weight, reps) VALUES (?, ?, ?, ?)
        `);

        // History stops two days ago, so "today" is free to start a workout in
        // every visitor's time zone.
        const today = new Date();
        today.setUTCHours(0, 0, 0, 0);
        const timesTrained = new Map();
        let day = 1;
        let sessionCount = 0;

        for (let daysAgo = historyDays; daysAgo >= 2; daysAgo--) {
            const date = new Date(today);
            date.setUTCDate(date.getUTCDate() - daysAgo);
            // Skip about one planned workout in ten so the heatmap looks real.
            if (!trainingWeekdays.has(date.getUTCDay()) || Math.random() < 0.1) {
                continue;
            }

            const note = sessionCount % 6 === 2
                ? sessionNotes[(sessionCount / 6 | 0) % sessionNotes.length]
                : null;
            const sessionId = insertSession.run(isoDate(date), day, userId, note).lastInsertRowid;
            sessionCount++;

            for (const lift of program.filter((entry) => entry.day === day)) {
                const key = `${lift.day}:${lift.exercise}`;
                const times = timesTrained.get(key) ?? 0;
                timesTrained.set(key, times + 1);

                const weight = roundToPlate(lift.start + lift.step * times);
                for (let set = 1; set <= lift.sets; set++) {
                    // The last set sometimes falls a rep or two short.
                    const missed = set === lift.sets && Math.random() < 0.3
                        ? 1 + (Math.random() < 0.3 ? 1 : 0)
                        : 0;
                    insertLog.run(sessionId, exerciseIds.get(lift.exercise), weight, lift.reps - missed);
                }
            }

            day = (day % demoSplitDays) + 1;
        }

        return userId;
    })();
}

function deleteDemoAccount(userId) {
    db.prepare('DELETE FROM users WHERE user_id = ? AND is_demo = 1').run(userId);
}

module.exports = {
    demoAccountTtlHours,
    demoSessionDurationMs,
    maxLiveDemoAccounts,
    countLiveDemoAccounts,
    createDemoAccount,
    deleteDemoAccount
};
