// "1 set", "3 sets"
export function plural(count, word) {
    return `${count} ${word}${count === 1 ? '' : 's'}`;
}

export function formatExercise(exercise) {
    if (exercise.target_sets && exercise.target_reps) {
        return `${exercise.exercise} - ${exercise.target_sets} sets x ${exercise.target_reps} reps`;
    }
    return exercise.exercise;
}

export function formatSetSummary(sets) {
    return sets.map((set) => `${set.weight} lbs × ${set.reps}`).join(', ');
}

export function formatExerciseSessionSummary(exerciseName, sets) {
    if (!sets.length) {
        return exerciseName;
    }

    const uniform = sets.every(
        (set) => set.weight == sets[0].weight && set.reps == sets[0].reps
    );
    if (uniform) {
        return `${exerciseName}: ${sets[0].weight} lbs × ${sets.length} sets × ${sets[0].reps} reps`;
    }

    return `${exerciseName}: ${sets.length} sets — ${formatSetSummary(sets)}`;
}
