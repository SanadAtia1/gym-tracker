const msgDiv = document.getElementById('message-handler');
        const dayButton = document.querySelector('.submit-day-btn');
        const dayForm = document.getElementById('day-form');
        const sessionForm = document.getElementById('session-form');
        const dayList = document.querySelector('.exercise-list');
        const logList = document.querySelector('.sess-log-list');
        const inputDay = document.querySelector('#day-select');
        const inputDate = document.querySelector('#sess-date');
        const dayDiv = document.querySelector('.day-section');
        const dayHead = document.getElementById('day-header');
        const sessHead = document.getElementById('session-header');
        const startTodayButton = document.getElementById('start-today-btn');
        const sessionNotesSlot = document.getElementById('session-notes-slot');
        const homeButton = document.getElementById('home-btn');
        const progressButton = document.getElementById('progress-btn');
        const viewSwitch = document.querySelector('.view-switch');
        const workoutView = document.getElementById('workout-view');
        const progressView = document.getElementById('progress-view');
        const progressExerciseSelect = document.getElementById('progress-exercise');
        const progressMetricSelect = document.getElementById('progress-metric');
        const progressChart = document.getElementById('progress-chart');
        const progressChartEmpty = document.getElementById('progress-chart-empty');
        const consistencyHeatmap = document.getElementById('consistency-heatmap');
        const heatmapYearLabel = document.getElementById('heatmap-year');
        const heatmapSummary = document.getElementById('heatmap-summary');
        const heatmapPrevYearBtn = document.getElementById('heatmap-prev-year');
        const heatmapNextYearBtn = document.getElementById('heatmap-next-year');
        const exerciseSection = document.querySelector('.exercise-section');
        const exerciseForm = document.getElementById('exercise-form');
        const exerciseName = document.getElementById('exercise-name');
        const exerciseSets = document.getElementById('exercise-sets');
        const exerciseReps = document.getElementById('exercise-reps');
        const exerciseDay = document.getElementById('exercise-day');
        const splitForm = document.getElementById('split-form');
        const splitDaysInput = document.getElementById('split-days');
        const authView = document.getElementById('auth-view');
        const appView = document.getElementById('app-view');
        const authCard = document.getElementById('auth-card');
        const loginForm = document.getElementById('login-form');
        const signupForm = document.getElementById('signup-form');
        const forgotPasswordForm = document.getElementById('forgot-password-form');
        const resetPasswordForm = document.getElementById('reset-password-form');
        const devResetLink = document.getElementById('dev-reset-link');
        const logoutButton = document.getElementById('logout-btn');
        const userGreeting = document.getElementById('user-greeting');
        const verificationHelp = document.getElementById('verification-help');
        const verificationHelpText = document.getElementById('verification-help-text');
        const devVerificationLink = document.getElementById('dev-verification-link');
        const resendVerificationButton = document.getElementById('resend-verification-btn');
        const maxSplitDays = 14;
        const maxBatchSets = 20;
        let sessionID;
        let prevTimer;
        let pendingVerificationEmail = '';
        let passwordResetToken = '';
        let progressPoints = [];
        let heatmapYear = new Date().getFullYear();

        function createBtn(text, id) {
            const button = document.createElement('button');
            button.textContent = text;
            button.id = id;
            return button;
        }

        function createNumberInput(className, label, value = '', step = '1') {
            const input = document.createElement('input');
            input.type = 'number';
            input.min = '0';
            input.step = step;
            input.className = className;
            input.value = value;
            input.required = true;
            input.setAttribute('aria-label', label);
            return input;
        }

        function getLocalCalendarDate() {
            const now = new Date();
            const year = now.getFullYear();
            const month = String(now.getMonth() + 1).padStart(2, '0');
            const day = String(now.getDate()).padStart(2, '0');
            return `${year}-${month}-${day}`;
        }

        function formatExercise(exercise) {
            if (exercise.target_sets && exercise.target_reps) {
                return `${exercise.exercise} - ${exercise.target_sets} sets x ${exercise.target_reps} reps`;
            }
            return exercise.exercise;
        }

        function updateDayOptions(dayCount) {
            const previousDay = Number(inputDay.value) || 1;
            const previousExerciseDay = Number(exerciseDay.value) || 1;
            inputDay.replaceChildren();
            exerciseDay.replaceChildren();

            for (let day = 1; day <= dayCount; day += 1) {
                const dayOption = new Option(`Day ${day}`, day);
                const exerciseDayOption = new Option(`Day ${day}`, day);
                inputDay.add(dayOption);
                exerciseDay.add(exerciseDayOption);
            }

            inputDay.value = String(Math.min(previousDay, dayCount));
            exerciseDay.value = String(Math.min(previousExerciseDay, dayCount));
            splitDaysInput.value = dayCount;
        }

        function displayMsg(text, isError) {
            if (prevTimer > 0) {
                clearTimeout(prevTimer);
                msgDiv.classList.remove('error');
            }
            if (isError) {
                msgDiv.classList.add('error');
            }
            msgDiv.textContent = text;

            prevTimer = setTimeout(() => {
                msgDiv.textContent = '';
            }, 3000);
        }

        function showAuth() {
            appView.classList.add('hidden');
            authView.classList.remove('hidden');
            authCard.classList.remove('signup-mode', 'recovery-mode', 'reset-mode');
            loginForm.reset();
            signupForm.reset();
            forgotPasswordForm.reset();
            resetPasswordForm.reset();
            verificationHelp.classList.add('hidden');
            devVerificationLink.classList.add('hidden');
            devResetLink.classList.add('hidden');
            pendingVerificationEmail = '';
            passwordResetToken = '';
        }

        function showApp(user) {
            authView.classList.add('hidden');
            appView.classList.remove('hidden');
            userGreeting.textContent = `Signed in as ${user.name}`;
            updateDayOptions(user.split_days);
            showWorkoutView();
        }

        function notesSummaryLabel(notes = '') {
            const trimmed = String(notes || '').trim();
            if (!trimmed) {
                return 'Add note';
            }
            const preview = trimmed.length > 48 ? `${trimmed.slice(0, 48)}…` : trimmed;
            return `Note · ${preview}`;
        }

        async function saveSessionNotes(forSessionId, notesValue) {
            const response = await apiFetch(`/sessions/${forSessionId}/notes`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ notes: notesValue })
            });
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message, true);
                return null;
            }
            displayMsg(data.message, false);
            return data.notes || '';
        }

        // Collapsed by default so notes stay available without a permanent empty box.
        function createSessionNotesDetails(forSessionId, initialNotes = '') {
            const details = document.createElement('details');
            details.className = 'session-notes-details';

            const summary = document.createElement('summary');
            summary.textContent = notesSummaryLabel(initialNotes);
            details.appendChild(summary);

            const body = document.createElement('div');
            body.className = 'session-notes-body';

            const textarea = document.createElement('textarea');
            textarea.className = 'session-notes-textarea';
            textarea.maxLength = 2000;
            textarea.rows = 3;
            textarea.placeholder = 'Optional — cues, how it felt, anything to remember.';
            textarea.value = initialNotes || '';

            const actions = document.createElement('div');
            actions.className = 'session-notes-actions';
            const saveBtn = createBtn('Save', 'save-session-notes-btn');
            saveBtn.type = 'button';
            actions.appendChild(saveBtn);

            body.append(textarea, actions);
            details.appendChild(body);

            saveBtn.addEventListener('click', async () => {
                const savedNotes = await saveSessionNotes(forSessionId, textarea.value);
                if (savedNotes === null) {
                    return;
                }
                textarea.value = savedNotes;
                summary.textContent = notesSummaryLabel(savedNotes);
                details.open = false;
            });

            return details;
        }

        function hideSessionNotes() {
            sessionNotesSlot.replaceChildren();
        }

        function showSessionNotes(forSessionId, notes = '') {
            sessionNotesSlot.replaceChildren(
                createSessionNotesDetails(forSessionId, notes)
            );
        }

        // Collapsed summary by default; open to edit each logged set individually.
        function createSessionExerciseDetails(group) {
            const li = document.createElement('li');
            li.className = 'session-exercise-item';

            const details = document.createElement('details');
            details.className = 'session-exercise-details';

            const summary = document.createElement('summary');
            summary.className = 'session-exercise-summary';

            const summaryText = document.createElement('span');
            summaryText.className = 'session-exercise-summary-text';
            summaryText.textContent = formatExerciseSessionSummary(
                group.exercise,
                group.sets
            );
            summary.appendChild(summaryText);
            details.appendChild(summary);

            const body = document.createElement('div');
            body.className = 'session-exercise-body';
            details.appendChild(body);

            const setsWrap = document.createElement('div');
            setsWrap.className = 'session-set-edit-list';
            body.appendChild(setsWrap);

            const rowControls = [];

            function refreshSummary() {
                summaryText.textContent = formatExerciseSessionSummary(
                    group.exercise,
                    group.sets
                );
            }

            function renderSetRows() {
                setsWrap.replaceChildren();
                rowControls.length = 0;

                const header = document.createElement('div');
                header.className = 'session-set-edit-header';
                header.setAttribute('aria-hidden', 'true');
                header.innerHTML =
                    '<span></span><span>lbs</span><span>reps</span><span></span>';
                setsWrap.appendChild(header);

                group.sets.forEach((log, index) => {
                    const row = document.createElement('div');
                    row.className = 'session-set-edit-row';

                    const label = document.createElement('span');
                    label.className = 'set-label';
                    label.textContent = `Set ${index + 1}`;

                    const weightInput = createNumberInput(
                        'updated-weight-input',
                        'Weight',
                        log.weight,
                        'any'
                    );
                    const repsInput = createNumberInput(
                        'updated-reps-input',
                        'Completed reps',
                        log.reps
                    );

                    const removeBtn = createBtn('Remove', 'remove-set-btn');
                    removeBtn.type = 'button';

                    row.append(label, weightInput, repsInput, removeBtn);
                    setsWrap.appendChild(row);

                    const control = { log, row, label, weightInput, repsInput };
                    rowControls.push(control);

                    removeBtn.addEventListener('click', async () => {
                        if (group.sets.length === 1) {
                            displayMsg('Use Delete exercise to remove the whole lift.', true);
                            return;
                        }

                        await apiFetch(`/logs/${log.log_id}`, { method: 'DELETE' });
                        group.sets = group.sets.filter((set) => set.log_id !== log.log_id);
                        refreshSummary();
                        renderSetRows();
                        displayMsg('Set removed.', false);
                    });
                });
            }

            renderSetRows();

            const actions = document.createElement('div');
            actions.className = 'session-exercise-actions';

            const saveBtn = createBtn('Save sets', 'save-edit-btn');
            saveBtn.type = 'button';
            const deleteBtn = createBtn('Delete exercise', 'delete-log-btn');
            deleteBtn.type = 'button';
            actions.append(saveBtn, deleteBtn);
            body.appendChild(actions);

            saveBtn.addEventListener('click', async () => {
                for (const control of rowControls) {
                    if (
                        !control.weightInput.reportValidity() ||
                        !control.repsInput.reportValidity()
                    ) {
                        return;
                    }
                }

                for (const control of rowControls) {
                    const weight = control.weightInput.value;
                    const reps = control.repsInput.value;
                    const updateResponse = await apiFetch(`/logs/${control.log.log_id}`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json' },
                        body: JSON.stringify({ weight, reps })
                    });
                    const updateData = await updateResponse.json();
                    if (!updateData.success) {
                        displayMsg(updateData.message, true);
                        return;
                    }
                    control.log.weight = weight;
                    control.log.reps = reps;
                }

                refreshSummary();
                details.open = false;
                displayMsg('Sets updated.', false);
            });

            deleteBtn.addEventListener('click', async () => {
                for (const log of [...group.sets]) {
                    await apiFetch(`/logs/${log.log_id}`, { method: 'DELETE' });
                }
                li.remove();
                displayMsg('Exercise logs deleted.', false);
            });

            li.appendChild(details);
            return li;
        }

        function clearWorkoutPanels() {
            dayList.replaceChildren();
            logList.replaceChildren();
            dayList.style.display = 'none';
            logList.style.display = 'none';
            hideSessionNotes();

            const createSession = document.getElementById('create-sess-btn');
            if (createSession) {
                createSession.remove();
            }
        }

        async function openSessionForLogging(day, forSessionId, notes = '', options = {}) {
            const { unloggedOnly = false } = options;
            sessionID = forSessionId;
            inputDay.value = String(day);
            dayHead.innerText = `Day ${day}`;
            logList.replaceChildren();
            logList.style.display = 'none';
            sessHead.innerText = 'View Sessions';
            inputDate.value = '';
            showSessionNotes(forSessionId, notes);

            if (unloggedOnly) {
                const response = await apiFetch(`/sessions/${forSessionId}/day/${day}`);
                const data = await response.json();
                dayList.replaceChildren();
                dayList.style.display = 'inline-block';
                if (!data.logsExist) {
                    displayMsg(data.message || 'No remaining exercises to log.', true);
                    return;
                }
                data.logs.forEach((log) => {
                    dayList.appendChild(logExercise(log, forSessionId));
                });
                return;
            }

            await getDays(`/days/${day}`, true, forSessionId);
        }

        // Session history never mounts log forms — hand off to the day card.
        // If that session is already open for logging, keep a single surface.
        async function resumeSessionFromHistory(day, forSessionId, notes = '', options = {}) {
            const alreadyOpen = Number(sessionID) === Number(forSessionId)
                && dayList.querySelector('.log-exercise-item');
            if (alreadyOpen) {
                displayMsg('Workout already open — continue logging on the left.', false);
                dayHead.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
                return;
            }
            await openSessionForLogging(day, forSessionId, notes, options);
        }

        // Slides the yellow pill in the header's Home/Progress switch.
        function setActiveNav(isProgress) {
            viewSwitch.classList.toggle('progress-active', isProgress);
            const [active, inactive] = isProgress
                ? [progressButton, homeButton]
                : [homeButton, progressButton];
            active.setAttribute('aria-current', 'page');
            inactive.removeAttribute('aria-current');
        }

        function showWorkoutView() {
            workoutView.classList.remove('hidden');
            progressView.classList.add('hidden');
            setActiveNav(false);
        }

        function showProgressView() {
            workoutView.classList.add('hidden');
            progressView.classList.remove('hidden');
            setActiveNav(true);
            loadProgressExercises();
            loadConsistencyHeatmap(heatmapYear);
        }

        function formatSetSummary(sets) {
            return sets.map((set) => `${set.weight} lbs × ${set.reps}`).join(', ');
        }

        function formatExerciseSessionSummary(exerciseName, sets) {
            if (!sets.length) {
                return exerciseName;
            }

            const setCount = sets.length;
            const uniform = sets.every(
                (set) => set.weight == sets[0].weight && set.reps == sets[0].reps
            );

            if (uniform) {
                return `${exerciseName}: ${sets[0].weight} lbs × ${setCount} sets × ${sets[0].reps} reps`;
            }

            return `${exerciseName}: ${setCount} sets — ${formatSetSummary(sets)}`;
        }

        function metricLabel(metric) {
            if (metric === 'volume') {
                return 'Volume';
            }
            if (metric === 'estimated1rm') {
                return 'Est. 1RM';
            }
            return 'Max weight';
        }

        function renderProgressChart() {
            const metric = progressMetricSelect.value;
            progressChart.replaceChildren();

            if (!progressPoints.length) {
                progressChartEmpty.textContent = 'No logged sets yet for this exercise.';
                progressChartEmpty.classList.remove('hidden');
                return;
            }

            progressChartEmpty.classList.add('hidden');

            const values = progressPoints.map((point) => Number(point[metric]) || 0);
            const width = 640;
            const height = 260;
            const padding = { top: 20, right: 24, bottom: 44, left: 52 };
            const plotWidth = width - padding.left - padding.right;
            const plotHeight = height - padding.top - padding.bottom;
            const minValue = Math.min(...values);
            const maxValue = Math.max(...values);
            const valueSpan = maxValue - minValue || 1;
            const yMin = Math.max(0, minValue - valueSpan * 0.1);
            const yMax = maxValue + valueSpan * 0.1;
            const ySpan = yMax - yMin || 1;

            const coords = progressPoints.map((point, index) => {
                const x = padding.left + (
                    progressPoints.length === 1
                        ? plotWidth / 2
                        : (index / (progressPoints.length - 1)) * plotWidth
                );
                const y = padding.top + plotHeight - ((Number(point[metric]) - yMin) / ySpan) * plotHeight;
                return { x, y, point };
            });

            const ns = 'http://www.w3.org/2000/svg';
            const svg = document.createElementNS(ns, 'svg');
            svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
            svg.setAttribute('class', 'progress-chart-svg');
            svg.setAttribute('role', 'img');
            svg.setAttribute(
                'aria-label',
                `${metricLabel(metric)} over ${progressPoints.length} sessions`
            );

            const axis = document.createElementNS(ns, 'path');
            axis.setAttribute(
                'd',
                `M ${padding.left} ${padding.top} V ${padding.top + plotHeight} H ${padding.left + plotWidth}`
            );
            axis.setAttribute('class', 'chart-axis');
            svg.appendChild(axis);

            for (let tick = 0; tick <= 4; tick += 1) {
                const value = yMin + (ySpan * tick) / 4;
                const y = padding.top + plotHeight - (tick / 4) * plotHeight;
                const grid = document.createElementNS(ns, 'line');
                grid.setAttribute('x1', String(padding.left));
                grid.setAttribute('x2', String(padding.left + plotWidth));
                grid.setAttribute('y1', String(y));
                grid.setAttribute('y2', String(y));
                grid.setAttribute('class', 'chart-grid');
                svg.appendChild(grid);

                const label = document.createElementNS(ns, 'text');
                label.setAttribute('x', String(padding.left - 8));
                label.setAttribute('y', String(y + 4));
                label.setAttribute('text-anchor', 'end');
                label.setAttribute('class', 'chart-label');
                label.textContent = Number.isInteger(value) ? String(value) : value.toFixed(1);
                svg.appendChild(label);
            }

            if (coords.length > 1) {
                const linePoints = coords.map((coord) => `${coord.x},${coord.y}`).join(' ');
                const baseline = padding.top + plotHeight;

                // Soft gradient under the line (purely decorative).
                const defs = document.createElementNS(ns, 'defs');
                const gradient = document.createElementNS(ns, 'linearGradient');
                gradient.id = 'chart-area-fill';
                gradient.setAttribute('x1', '0');
                gradient.setAttribute('y1', '0');
                gradient.setAttribute('x2', '0');
                gradient.setAttribute('y2', '1');
                [['0%', '0.28'], ['100%', '0']].forEach(([offset, opacity]) => {
                    const stop = document.createElementNS(ns, 'stop');
                    stop.setAttribute('offset', offset);
                    stop.setAttribute('stop-color', '#FFDB58');
                    stop.setAttribute('stop-opacity', opacity);
                    gradient.appendChild(stop);
                });
                defs.appendChild(gradient);
                svg.appendChild(defs);

                const area = document.createElementNS(ns, 'polygon');
                area.setAttribute(
                    'points',
                    `${coords[0].x},${baseline} ${linePoints} ${coords[coords.length - 1].x},${baseline}`
                );
                area.setAttribute('class', 'chart-area');
                svg.appendChild(area);

                const line = document.createElementNS(ns, 'polyline');
                line.setAttribute('points', linePoints);
                // Normalised length lets CSS animate the line drawing in.
                line.setAttribute('pathLength', '1');
                line.setAttribute('class', 'chart-line');
                svg.appendChild(line);
            }

            const labelIndexes = new Set([0, coords.length - 1]);
            if (coords.length > 2) {
                labelIndexes.add(Math.floor((coords.length - 1) / 2));
            }

            coords.forEach((coord, index) => {
                const circle = document.createElementNS(ns, 'circle');
                circle.setAttribute('cx', String(coord.x));
                circle.setAttribute('cy', String(coord.y));
                circle.setAttribute('r', '4.5');
                circle.setAttribute('class', 'chart-point');
                circle.style.animationDelay =
                    `${Math.round((index / Math.max(coords.length - 1, 1)) * 700)}ms`;
                const title = document.createElementNS(ns, 'title');
                title.textContent =
                    `${coord.point.date}: ${coord.point[metric]} ` +
                    `(${coord.point.setCount} set${coord.point.setCount === 1 ? '' : 's'})`;
                circle.appendChild(title);
                svg.appendChild(circle);

                if (labelIndexes.has(index)) {
                    const dateLabel = document.createElementNS(ns, 'text');
                    dateLabel.setAttribute('x', String(coord.x));
                    dateLabel.setAttribute('y', String(height - 14));
                    dateLabel.setAttribute('text-anchor', 'middle');
                    dateLabel.setAttribute('class', 'chart-label');
                    dateLabel.textContent = coord.point.date.slice(5);
                    svg.appendChild(dateLabel);
                }
            });

            progressChart.appendChild(svg);
        }

        async function loadProgressExercises() {
            const response = await apiFetch('/progress/exercises');
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message || 'Could not load exercises.', true);
                return;
            }

            const previousValue = progressExerciseSelect.value;
            progressExerciseSelect.replaceChildren(new Option('Select an exercise', ''));
            data.exercises.forEach((exercise) => {
                progressExerciseSelect.add(
                    new Option(exercise.exercise, String(exercise.exercise_id))
                );
            });

            if (previousValue && [...progressExerciseSelect.options].some((opt) => opt.value === previousValue)) {
                progressExerciseSelect.value = previousValue;
                loadExerciseHistory(previousValue);
            } else {
                progressPoints = [];
                progressChart.replaceChildren();
                progressChartEmpty.textContent = data.exercises.length
                    ? 'Choose an exercise to see its chart.'
                    : 'Log a few workouts to unlock progress charts.';
                progressChartEmpty.classList.remove('hidden');
            }
        }

        async function loadExerciseHistory(exerciseId) {
            if (!exerciseId) {
                progressPoints = [];
                progressChart.replaceChildren();
                progressChartEmpty.textContent = 'Choose an exercise to see its chart.';
                progressChartEmpty.classList.remove('hidden');
                return;
            }

            const response = await apiFetch(`/progress/exercises/${exerciseId}`);
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message || 'Could not load exercise history.', true);
                return;
            }

            progressPoints = data.points || [];
            renderProgressChart();
        }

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

        async function loadConsistencyHeatmap(year) {
            heatmapYear = year;
            heatmapYearLabel.textContent = String(year);

            const response = await apiFetch(`/progress/consistency?year=${year}`);
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message || 'Could not load consistency data.', true);
                return;
            }

            const byDate = new Map(
                (data.days || []).map((day) => [day.date, day])
            );
            consistencyHeatmap.replaceChildren();

            const months = document.createElement('div');
            months.className = 'heatmap-months';

            for (let month = 0; month < 12; month += 1) {
                const monthBlock = document.createElement('div');
                monthBlock.className = 'heatmap-month';

                const label = document.createElement('span');
                label.className = 'heatmap-month-label';
                label.textContent = new Date(year, month, 1).toLocaleString(undefined, {
                    month: 'short'
                });
                monthBlock.appendChild(label);

                const grid = document.createElement('div');
                grid.className = 'heatmap-grid';

                const firstDay = new Date(year, month, 1);
                const startWeekday = firstDay.getDay();
                const daysInMonth = new Date(year, month + 1, 0).getDate();

                for (let pad = 0; pad < startWeekday; pad += 1) {
                    const spacer = document.createElement('span');
                    spacer.className = 'heat-cell heat-spacer';
                    grid.appendChild(spacer);
                }

                for (let day = 1; day <= daysInMonth; day += 1) {
                    const date = `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
                    const entry = byDate.get(date);
                    const cell = document.createElement('button');
                    cell.type = 'button';
                    cell.className = `heat-cell ${intensityClass(entry ? entry.logCount : 0)}`;
                    cell.title = entry
                        ? `${date}: Day ${entry.dayLogged}, ${entry.logCount} set${entry.logCount === 1 ? '' : 's'}`
                        : `${date}: rest`;
                    cell.setAttribute('aria-label', cell.title);
                    if (entry) {
                        cell.addEventListener('click', () => {
                            showWorkoutView();
                            inputDate.value = date;
                            sessionForm.requestSubmit();
                        });
                    }
                    grid.appendChild(cell);
                }

                monthBlock.appendChild(grid);
                months.appendChild(monthBlock);
            }

            consistencyHeatmap.appendChild(months);
            const trainedDays = data.days.length;
            const totalSets = data.days.reduce((sum, day) => sum + day.logCount, 0);
            heatmapSummary.textContent = trainedDays
                ? `${trainedDays} training day${trainedDays === 1 ? '' : 's'} · ${totalSets} set${totalSets === 1 ? '' : 's'} logged in ${year}`
                : `No sessions logged in ${year} yet.`;
        }

        function showVerificationHelp(email, verificationUrl) {
            pendingVerificationEmail = email;
            verificationHelpText.textContent =
                `Check ${email} for a verification link before signing in.`;
            verificationHelp.classList.remove('hidden');
            authCard.classList.remove('signup-mode', 'recovery-mode', 'reset-mode');

            if (verificationUrl) {
                devVerificationLink.href = verificationUrl;
                devVerificationLink.classList.remove('hidden');
            } else {
                devVerificationLink.classList.add('hidden');
            }
        }

        async function apiFetch(url, options) {
            const response = await fetch(url, options);
            if (response.status === 401 && !url.startsWith('/auth/')) {
                showAuth();
                displayMsg('Your session expired. Please sign in again.', true);
                throw new Error('Authentication required');
            }
            return response;
        }

        document.getElementById('show-signup-btn').addEventListener('click', () => {
            authCard.classList.remove('recovery-mode', 'reset-mode');
            authCard.classList.add('signup-mode');
        });

        document.getElementById('show-login-btn').addEventListener('click', () => {
            authCard.classList.remove('signup-mode', 'recovery-mode', 'reset-mode');
        });

        document.getElementById('show-forgot-password-btn').addEventListener('click', () => {
            document.getElementById('recovery-email').value =
                document.getElementById('login-email').value;
            authCard.classList.remove('signup-mode', 'reset-mode');
            authCard.classList.add('recovery-mode');
        });

        document.querySelectorAll('.back-to-login-btn').forEach(button => {
            button.addEventListener('click', () => {
                authCard.classList.remove('signup-mode', 'recovery-mode', 'reset-mode');
                passwordResetToken = '';
            });
        });

        loginForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const response = await apiFetch('/auth/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: document.getElementById('login-email').value,
                    password: document.getElementById('login-password').value
                })
            });
            const data = await response.json();
            if (!data.success) {
                if (data.requiresVerification) {
                    showVerificationHelp(
                        document.getElementById('login-email').value
                    );
                }
                displayMsg(data.message, true);
                return;
            }
            showApp(data.user);
            displayMsg(data.message, false);
        });

        signupForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const response = await apiFetch('/auth/signup', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    name: document.getElementById('signup-name').value,
                    email: document.getElementById('signup-email').value,
                    password: document.getElementById('signup-password').value
                })
            });
            const data = await response.json();
            if (!data.success) {
                if (data.accountCreated) {
                    showVerificationHelp(
                        document.getElementById('signup-email').value
                    );
                }
                displayMsg(data.message, true);
                return;
            }
            showVerificationHelp(
                document.getElementById('signup-email').value,
                data.verificationUrl
            );
            displayMsg(data.message, false);
        });

        resendVerificationButton.addEventListener('click', async () => {
            if (!pendingVerificationEmail) {
                return;
            }
            const response = await apiFetch('/auth/resend-verification', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ email: pendingVerificationEmail })
            });
            const data = await response.json();
            if (data.verificationUrl) {
                devVerificationLink.href = data.verificationUrl;
                devVerificationLink.classList.remove('hidden');
            }
            displayMsg(data.message, false);
        });

        forgotPasswordForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const response = await apiFetch('/auth/forgot-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    email: document.getElementById('recovery-email').value
                })
            });
            const data = await response.json();
            if (data.resetUrl) {
                devResetLink.href = data.resetUrl;
                devResetLink.classList.remove('hidden');
            }
            displayMsg(data.message, false);
        });

        resetPasswordForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const password = document.getElementById('reset-password').value;
            const confirmation = document.getElementById('reset-password-confirm').value;
            if (password !== confirmation) {
                displayMsg('Passwords do not match.', true);
                return;
            }

            const response = await apiFetch('/auth/reset-password', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ token: passwordResetToken, password })
            });
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }

            resetPasswordForm.reset();
            passwordResetToken = '';
            authCard.classList.remove('reset-mode');
            displayMsg(data.message, false);
        });

        logoutButton.addEventListener('click', async () => {
            await apiFetch('/auth/logout', { method: 'POST' });
            homeButton.click();
            showAuth();
            displayMsg('Signed out', false);
        });

        async function initializeAuth() {
            const params = new URLSearchParams(window.location.search);
            if (params.get('resetToken')) {
                showAuth();
                passwordResetToken = params.get('resetToken');
                authCard.classList.add('reset-mode');
                window.history.replaceState({}, '', '/');
                return;
            }

            const response = await fetch('/auth/me');
            if (!response.ok) {
                showAuth();
                if (params.get('verification') === 'invalid') {
                    displayMsg('That verification link is invalid or expired.', true);
                }
                window.history.replaceState({}, '', '/');
                return;
            }
            const data = await response.json();
            showApp(data.user);
            if (params.get('verified') === '1') {
                displayMsg('Email verified. Your account is ready.', false);
            }
            window.history.replaceState({}, '', '/');
        }

        initializeAuth();

        async function getDays(url, createInputFields, forSessionId) {
            const response = await apiFetch(url);
            const data = await response.json();
            dayList.replaceChildren();
            dayList.style.display = 'inline-block';
            data.forEach(day => {
                if (!createInputFields) {
                    const li = document.createElement('li');
                    li.className = 'list-elements';
                    const span = document.createElement('span');
                    span.textContent = formatExercise(day);
                    li.appendChild(span);

                    const exerciseActions = document.createElement('div');
                    exerciseActions.className = 'exercise-actions';
                    li.appendChild(exerciseActions);

                    const editExerciseBtn = createBtn('Edit', 'edit-exercise-btn');
                    exerciseActions.appendChild(editExerciseBtn);

                    const removeExerciseBtn = createBtn('Delete', 'remove-exercise-btn');
                    exerciseActions.appendChild(removeExerciseBtn);

                    editExerciseBtn.addEventListener('click', () => {
                        showExerciseEditor(li, span, editExerciseBtn, removeExerciseBtn, day);
                    });

                    removeExerciseBtn.addEventListener('click', () => {
                        editExerciseBtn.style.display = 'none';
                        removeExerciseBtn.style.display = 'none';

                        const confirmation = document.createElement('div');
                        confirmation.className = 'remove-confirmation';

                        const prompt = document.createElement('span');
                        prompt.textContent = `Delete from Day ${day.day}?`;

                        const confirmButton = createBtn('Delete', 'confirm-remove-exercise-btn');
                        const keepButton = createBtn('Cancel', 'keep-exercise-btn');
                        confirmButton.type = 'button';
                        keepButton.type = 'button';
                        confirmation.append(prompt, confirmButton, keepButton);
                        exerciseActions.appendChild(confirmation);

                        keepButton.addEventListener('click', () => {
                            confirmation.remove();
                            editExerciseBtn.style.display = 'inline-block';
                            removeExerciseBtn.style.display = 'inline-block';
                        });

                        confirmButton.addEventListener('click', async () => {
                            const response = await apiFetch(
                                `/days/${day.day}/exercises/${day.exercise_id}`,
                                { method: 'DELETE' }
                            );
                            const data = await response.json();

                            if (!data.success) {
                                displayMsg(data.message, true);
                                return;
                            }

                            li.remove();
                            displayMsg(data.message, false);
                        });
                    });

                    dayList.appendChild(li); 
                } else {
                    const li = logExercise(day, forSessionId);
                    dayList.appendChild(li);
                }
            });
        }

        function showExerciseEditor(li, span, editButton, removeButton, exercise) {
            editButton.style.display = 'none';
            removeButton.style.display = 'none';

            const controls = document.createElement('form');
            controls.className = 'edit-exercise-controls';

            const nameInput = document.createElement('input');
            nameInput.type = 'text';
            nameInput.className = 'edit-exercise-name';
            nameInput.value = exercise.exercise;
            nameInput.required = true;
            nameInput.setAttribute('aria-label', 'Exercise name');

            const setsInput = document.createElement('input');
            setsInput.type = 'number';
            setsInput.min = '1';
            setsInput.className = 'edit-exercise-sets';
            setsInput.value = exercise.target_sets || '';
            setsInput.required = true;
            setsInput.setAttribute('aria-label', 'Target sets');

            const repsInput = document.createElement('input');
            repsInput.type = 'number';
            repsInput.min = '1';
            repsInput.className = 'edit-exercise-reps';
            repsInput.value = exercise.target_reps || '';
            repsInput.required = true;
            repsInput.setAttribute('aria-label', 'Target reps');

            const saveButton = createBtn('Save', 'save-exercise-btn');
            const cancelButton = createBtn('Cancel', 'cancel-exercise-btn');
            cancelButton.type = 'button';

            controls.append(nameInput, setsInput, repsInput, saveButton, cancelButton);
            li.appendChild(controls);

            cancelButton.addEventListener('click', () => {
                controls.remove();
                editButton.style.display = 'inline-block';
                removeButton.style.display = 'inline-block';
            });

            controls.addEventListener('submit', async (event) => {
                event.preventDefault();
                if (
                    !nameInput.reportValidity() ||
                    !setsInput.reportValidity() ||
                    !repsInput.reportValidity()
                ) {
                    return;
                }

                const response = await apiFetch(`/exercises/${exercise.exercise_id}`, {
                    method: 'PATCH',
                    headers: {
                        'Content-Type': 'application/json'
                    },
                    body: JSON.stringify({
                        exercise: nameInput.value,
                        day: exercise.day,
                        sets: setsInput.value,
                        reps: repsInput.value
                    })
                });
                const data = await response.json();

                if (!data.success) {
                    displayMsg(data.message, true);
                    return;
                }

                Object.assign(exercise, data.exercise);
                span.textContent = formatExercise(exercise);
                controls.remove();
                editButton.style.display = 'inline-block';
                removeButton.style.display = 'inline-block';
                displayMsg(data.message, false);
            });
        }

        // Bind each log form to the session it was opened for. Viewing another
        // date must not redirect these submits via the mutable sessionID var.
        // Collapsed by default; expand to edit every set for that lift.
        function logExercise(day, forSessionId) {
            const li = document.createElement('li');
            li.className = 'session-exercise-item log-exercise-item';

            const details = document.createElement('details');
            details.className = 'session-exercise-details';

            const summary = document.createElement('summary');
            summary.className = 'session-exercise-summary';

            const summaryText = document.createElement('span');
            summaryText.className = 'session-exercise-summary-text';

            const summaryTitle = document.createElement('span');
            summaryTitle.className = 'session-exercise-summary-title';
            summaryTitle.textContent = formatExercise(day);
            summaryText.appendChild(summaryTitle);

            if (day.weight != null && day.reps != null) {
                const previous = document.createElement('span');
                previous.className = 'session-exercise-summary-previous';
                previous.textContent = `Previous: ${day.weight} lbs × ${day.reps} reps`;
                summaryText.appendChild(previous);
            }
            summary.appendChild(summaryText);
            details.appendChild(summary);

            const body = document.createElement('div');
            body.className = 'session-exercise-body';
            details.appendChild(body);

            const form = document.createElement('form');
            form.className = 'multi-set-form';
            body.appendChild(form);

            const setsContainer = document.createElement('div');
            setsContainer.className = 'set-rows';
            form.appendChild(setsContainer);

            const header = document.createElement('div');
            header.className = 'set-rows-header';
            header.setAttribute('aria-hidden', 'true');
            header.innerHTML =
                '<span></span><span>lbs</span><span>reps</span>';
            setsContainer.appendChild(header);

            const targetSets = Number(day.target_sets) > 0 ? Number(day.target_sets) : 1;
            const defaultWeight = day.weight != null ? String(day.weight) : '';
            const defaultReps = day.target_reps != null
                ? String(day.target_reps)
                : (day.reps != null ? String(day.reps) : '');

            function currentSetCount() {
                return setsContainer.querySelectorAll('.set-row').length;
            }

            function addSetRow(weightValue = defaultWeight, repsValue = defaultReps) {
                if (currentSetCount() >= maxBatchSets) {
                    displayMsg(`You can log at most ${maxBatchSets} sets at once.`, true);
                    return;
                }

                const row = document.createElement('div');
                row.className = 'set-row';

                const setLabel = document.createElement('span');
                setLabel.className = 'set-label';
                setLabel.textContent = `Set ${currentSetCount() + 1}`;

                const weightInput = createNumberInput('new-weight-input', 'Weight', weightValue, 'any');
                const repsInput = createNumberInput('new-reps-input', 'Completed reps', repsValue);

                row.append(setLabel, weightInput, repsInput);
                setsContainer.appendChild(row);
                renumberSetRows();
            }

            function renumberSetRows() {
                [...setsContainer.querySelectorAll('.set-label')].forEach((label, index) => {
                    label.textContent = `Set ${index + 1}`;
                });
            }

            for (let setNumber = 0; setNumber < targetSets; setNumber += 1) {
                addSetRow();
            }

            const actions = document.createElement('div');
            actions.className = 'multi-set-actions';
            form.appendChild(actions);

            const addSetBtn = createBtn('Add set', 'add-set-btn');
            addSetBtn.type = 'button';
            actions.appendChild(addSetBtn);

            const logSetsBtn = createBtn('Log sets', 'new-log-btn');
            actions.appendChild(logSetsBtn);

            addSetBtn.addEventListener('click', () => {
                const lastWeight = setsContainer.querySelector('.set-row:last-child .new-weight-input');
                const lastReps = setsContainer.querySelector('.set-row:last-child .new-reps-input');
                addSetRow(lastWeight?.value || defaultWeight, lastReps?.value || defaultReps);
            });

            form.addEventListener('submit', (event) => {
                event.preventDefault();
                const rows = [...setsContainer.querySelectorAll('.set-row')];
                const sets = [];

                for (const row of rows) {
                    const weightInput = row.querySelector('.new-weight-input');
                    const repsInput = row.querySelector('.new-reps-input');
                    if (!weightInput.reportValidity() || !repsInput.reportValidity()) {
                        return;
                    }
                    sets.push({ weight: weightInput.value, reps: repsInput.value });
                }

                async function newLogs() {
                    const response = await apiFetch('/logs/batch', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json'
                        },
                        body: JSON.stringify({
                            sessionID: forSessionId,
                            exerciseID: day.exercise_id,
                            sets
                        })
                    });
                    const data = await response.json();
                    if (data.success) {
                        li.className = 'list-elements';
                        li.replaceChildren();
                        const done = document.createElement('span');
                        done.textContent =
                            `${formatExercise(day)} - ${formatSetSummary(data.sets)}`;
                        li.appendChild(done);
                    } else {
                        displayMsg(data.message, true);
                    }
                }

                newLogs();
            });

            li.appendChild(details);
            return li;
         }

        homeButton.addEventListener('click', () => {
            showWorkoutView();
            clearWorkoutPanels();
            dayHead.innerText = 'Begin logging';
            sessHead.innerText = 'View Sessions';
            inputDate.value = '';
            inputDay.value = '1';
            exerciseForm.reset();
            exerciseDay.value = '1';
            exerciseSection.open = false;
            sessionID = undefined;

            if (prevTimer > 0) {
                clearTimeout(prevTimer);
            }
            msgDiv.textContent = '';
            msgDiv.classList.remove('error');
        });

        progressButton.addEventListener('click', () => {
            showProgressView();
        });

        startTodayButton.addEventListener('click', async () => {
            showWorkoutView();
            const response = await apiFetch('/sessions/start-today', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ date: getLocalCalendarDate() })
            });
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }

            const createSession = document.getElementById('create-sess-btn');
            if (createSession) {
                createSession.remove();
            }

            if (data.complete) {
                sessionID = undefined;
                inputDay.value = String(data.day);
                dayHead.innerText = `Day ${data.day}`;
                hideSessionNotes();
                dayList.replaceChildren();
                dayList.style.display = 'none';
                inputDate.value = getLocalCalendarDate();
                sessionForm.requestSubmit();
                displayMsg(data.message, false);
                return;
            }

            displayMsg(data.message, false);
            await openSessionForLogging(
                data.day,
                data.sessID,
                data.notes || '',
                { unloggedOnly: Boolean(data.hasLogs) }
            );
        });

        progressExerciseSelect.addEventListener('change', () => {
            loadExerciseHistory(progressExerciseSelect.value);
        });

        progressMetricSelect.addEventListener('change', () => {
            if (progressPoints.length) {
                renderProgressChart();
            }
        });

        heatmapPrevYearBtn.addEventListener('click', () => {
            loadConsistencyHeatmap(heatmapYear - 1);
        });

        heatmapNextYearBtn.addEventListener('click', () => {
            loadConsistencyHeatmap(heatmapYear + 1);
        });

        splitForm.addEventListener('submit', async (event) => {
            event.preventDefault();
            const requestedDays = Number(splitDaysInput.value);

            if (
                !Number.isInteger(requestedDays) ||
                requestedDays < 1 ||
                requestedDays > maxSplitDays
            ) {
                splitDaysInput.reportValidity();
                return;
            }

            const response = await apiFetch('/users/me/split', {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ splitDays: requestedDays })
            });
            const data = await response.json();
            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }

            updateDayOptions(data.splitDays);
            dayList.style.display = 'none';
            dayHead.innerText = 'View exercises - Begin logging';

            const createSession = document.getElementById('create-sess-btn');
            if (createSession) {
                createSession.remove();
            }

            displayMsg(data.message, false);
        });

        exerciseForm.addEventListener('submit', async (event) => {
            event.preventDefault();

            const response = await apiFetch('/exercises', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                    exercise: exerciseName.value,
                    sets: exerciseSets.value,
                    reps: exerciseReps.value,
                    day: exerciseDay.value
                })
            });
            const data = await response.json();

            if (!data.success) {
                displayMsg(data.message, true);
                return;
            }

            displayMsg(data.message, false);
            exerciseName.value = '';
            exerciseSets.value = '';
            exerciseReps.value = '';
            inputDay.value = exerciseDay.value;
            dayButton.click();
            exerciseName.focus();
        });

        dayForm.addEventListener('submit', (event) => {
            event.preventDefault();
            dayList.style.display = 'inline-block';
            const value = inputDay.value;
            dayHead.innerText = `Day ${value}`;
            getDays(`/days/${value}`, false);

            if (!document.getElementById('create-sess-btn')) {
                const createSession = createBtn('Create new session', 'create-sess-btn');
                dayDiv.appendChild(createSession);

                createSession.addEventListener('click', () => {
                    async function newSession(url) {
                        const response = await apiFetch(url, {
                            method: 'POST',
                            headers: {
                                'Content-Type': 'application/json'
                            },
                            body: JSON.stringify({
                                day: value,
                                date: getLocalCalendarDate()
                            })
                        });
                        const data = await response.json();
                        if(!data.duplicate) {
                            displayMsg(data.message, false);
                            await openSessionForLogging(
                                value,
                                data.sessID,
                                data.notes || ''
                            );
                        } else {
                            displayMsg(data.message, true);
                        }
                    }

                    newSession(`/sessions`);
                    createSession.remove();
                });
            }
        });

        sessionForm.addEventListener('submit', (event) => {
            event.preventDefault();
            const value = inputDate.value;
            logList.style.display = 'inline-block';
            logList.replaceChildren();
            async function getLogs(url) {
                const response = await apiFetch(url);
                const data = await response.json();
                if (data.logsExist) {
                    // History view stays read-only; remaining work hands off
                    // to the day card via Continue workout.
                    const viewedSessionId = data.logs[0].session_id;
                    const viewedDay = data.logs[0].dayLogged;
                    const viewedNotes = data.session?.notes || '';
                    const unloggedCount = Number(data.unloggedCount) || 0;
                    sessHead.innerText = `Day ${viewedDay} - Logged on ${data.logs[0].date} `;

                    const notesItem = document.createElement('li');
                    notesItem.className = 'session-notes-item';
                    notesItem.appendChild(
                        createSessionNotesDetails(viewedSessionId, viewedNotes)
                    );
                    logList.appendChild(notesItem);

                    if (unloggedCount > 0) {
                        const continueBtn = createBtn('Continue workout', 'continue-workout-btn');
                        logList.appendChild(continueBtn);
                        continueBtn.addEventListener('click', async () => {
                            await resumeSessionFromHistory(
                                viewedDay,
                                viewedSessionId,
                                viewedNotes,
                                { unloggedOnly: true }
                            );
                        });
                    }

                    const groupedLogs = [];
                    data.logs.forEach((log) => {
                        const lastGroup = groupedLogs[groupedLogs.length - 1];
                        if (lastGroup && lastGroup.exercise === log.exercise) {
                            lastGroup.sets.push(log);
                        } else {
                            groupedLogs.push({ exercise: log.exercise, sets: [log] });
                        }
                    });

                    groupedLogs.forEach((group) => {
                        logList.appendChild(createSessionExerciseDetails(group));
                    });
                } else {
                    if (data.sessionExists) {
                        sessHead.innerText = `Session created ${data.session.date}`;
                        const notesItem = document.createElement('li');
                        notesItem.className = 'session-notes-item';
                        notesItem.appendChild(
                            createSessionNotesDetails(
                                data.session.session_id,
                                data.session.notes || ''
                            )
                        );
                        logList.appendChild(notesItem);

                        const li = document.createElement('li');
                        li.className = 'list-elements';
                        const span = document.createElement('span');
                        span.textContent = `No logs found `;
                        li.appendChild(span);
                        const div = document.createElement('div');
                        div.className = 'list-divs';
                        li.appendChild(div);

                        const startLoggingBtn = createBtn('Start logging', 'start-logging-btn');
                        div.appendChild(startLoggingBtn);

                        startLoggingBtn.addEventListener('click', async () => {
                            if (document.getElementById('delete-session-btn')) {
                                deleteSessionBtn.remove();
                            }
                            startLoggingBtn.remove();
                            await resumeSessionFromHistory(
                                data.session.dayLogged,
                                data.session.session_id,
                                data.session.notes || ''
                            );
                        });

                        const deleteSessionBtn = createBtn('Delete session', 'delete-session-btn');
                        div.appendChild(deleteSessionBtn);

                        deleteSessionBtn.addEventListener('click', () => {
                            async function delSession(deleteUrl) {
                                const deleteResponse = await apiFetch(deleteUrl, {
                                    method: 'DELETE'
                                });
                                const deleteData = await deleteResponse.json();
                                logList.style.display = 'none';
                                sessHead.innerText = 'View Sessions';
                                dayList.style.display = 'none';
                                dayHead.innerText = 'Begin logging';
                                hideSessionNotes();
                                displayMsg(deleteData.message, false);
                            }
                            delSession(`/sessions/${data.session.session_id}`);
                        });

                        logList.appendChild(li);
                    } else {
                        displayMsg(data.message, true);
                    }
                }
            }

            getLogs(`/sessions/${value}`);
        });