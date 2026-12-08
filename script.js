const MODES = {
    focus: { label: "Tập trung", minutes: 25, max: 120 },
    short: { label: "Nghỉ ngắn", minutes: 5, max: 60 },
    long: { label: "Nghỉ dài", minutes: 15, max: 60 },
};

const timeEl = document.getElementById("time");
const statusEl = document.getElementById("status");
const countEl = document.getElementById("count");
const totalMinutesEl = document.getElementById("total-minutes");
const progressEl = document.getElementById("progress-bar");
const modeButtons = document.querySelectorAll("[data-mode]");
const soundToggle = document.getElementById("sound-toggle");
const notificationToggle = document.getElementById("notification-toggle");
const autostartToggle = document.getElementById("autostart-toggle");
const soundTypeSelect = document.getElementById("sound-type");
const soundVolumeInput = document.getElementById("sound-volume");
const volumeVal = document.getElementById("volume-val");
const testSoundBtn = document.getElementById("test-sound");
const themeToggle = document.getElementById("theme-toggle");
const taskInput = document.getElementById("task-input");
const taskClearBtn = document.getElementById("task-clear");
const historyList = document.getElementById("history-list");
const clearHistoryBtn = document.getElementById("clear-history");
const resetTodayBtn = document.getElementById("reset-today");
const minuteInputs = {
    focus: document.getElementById("minutes-focus"),
    short: document.getElementById("minutes-short"),
    long: document.getElementById("minutes-long"),
};

const SETTINGS_KEY = "pomodoro-settings";

function loadSettings() {
    try {
        return JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {};
    } catch (error) {
        return {};
    }
}

function saveSettings() {
    const data = {
        sound: soundToggle.checked,
        notification: notificationToggle.checked,
        autostart: autostartToggle ? autostartToggle.checked : false,
        soundType: soundTypeSelect.value,
        volume: soundVolumeInput ? Number(soundVolumeInput.value) : 80,
    };
    Object.keys(MODES).forEach((mode) => {
        data[mode] = MODES[mode].minutes;
    });
    try {
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(data));
    } catch (error) {
        // bỏ qua nếu trình duyệt chặn localStorage
    }
}

function clampMinutes(value, max) {
    const n = Math.round(Number(value));
    if (!Number.isFinite(n) || n < 1) return 1;
    return Math.min(n, max);
}

const savedSettings = loadSettings();
Object.keys(MODES).forEach((mode) => {
    if (savedSettings[mode] !== undefined) {
        MODES[mode].minutes = clampMinutes(savedSettings[mode], MODES[mode].max);
    }
    minuteInputs[mode].value = MODES[mode].minutes;
});
soundToggle.checked = savedSettings.sound !== false;
notificationToggle.checked = savedSettings.notification === true;
if (autostartToggle) {
    autostartToggle.checked = savedSettings.autostart === true;
    autostartToggle.addEventListener("change", saveSettings);
}
soundTypeSelect.value = savedSettings.soundType || "beep";
if (soundVolumeInput) {
    soundVolumeInput.value = savedSettings.volume !== undefined ? savedSettings.volume : 80;
    if (volumeVal) volumeVal.textContent = `${soundVolumeInput.value}%`;
    soundVolumeInput.addEventListener("input", () => {
        if (volumeVal) volumeVal.textContent = `${soundVolumeInput.value}%`;
        saveSettings();
    });
}

let currentMode = "focus";
let remainingSeconds = MODES[currentMode].minutes * 60;
let totalSeconds = remainingSeconds;
let timerId = null;
let endTime = null;

const STORAGE_KEY = "pomodoro-sessions";

function todayString() {
    const d = new Date();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${d.getFullYear()}-${month}-${day}`;
}

function loadSessions() {
    try {
        const data = JSON.parse(localStorage.getItem(STORAGE_KEY));
        return data && data.date === todayString() ? data.count : 0;
    } catch (error) {
        return 0;
    }
}

function saveSessions(count) {
    try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ date: todayString(), count }));
    } catch (error) {
        // bỏ qua nếu trình duyệt chặn localStorage
    }
}

const HISTORY_KEY = "pomodoro-history";

function loadHistory() {
    try {
        const raw = JSON.parse(localStorage.getItem(HISTORY_KEY));
        return Array.isArray(raw) ? raw : [];
    } catch (error) {
        return [];
    }
}

function recordSessionHistory() {
    const history = loadHistory();
    const today = todayString();
    const existing = history.find((h) => h.date === today);
    if (existing) {
        existing.count = completedSessions;
        existing.minutes = completedSessions * MODES.focus.minutes;
    } else {
        history.unshift({
            date: today,
            count: completedSessions,
            minutes: completedSessions * MODES.focus.minutes,
        });
    }
    try {
        localStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, 30)));
    } catch (e) {}
}

function renderHistory() {
    if (!historyList) return;
    const history = loadHistory();
    if (history.length === 0) {
        historyList.innerHTML = "<li><span>Chưa có lịch sử phiên làm việc</span></li>";
        return;
    }
    historyList.innerHTML = history
        .slice(0, 7)
        .map(
            (item) =>
                `<li><span>📅 ${item.date}</span><span><strong>${item.count}</strong> phiên (${item.minutes}p)</span></li>`
        )
        .join("");
}

let completedSessions = loadSessions();

function formatTime(totalSeconds) {
    const minutes = Math.floor(totalSeconds / 60);
    const seconds = totalSeconds % 60;
    return `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

function render() {
    const time = formatTime(remainingSeconds);
    timeEl.textContent = time;
    const taskName = taskInput && taskInput.value.trim();
    const taskPrefix = taskName ? `[${taskName}] ` : "";
    document.title = `${taskPrefix}${time} - ${MODES[currentMode].label}`;
    const percent = ((totalSeconds - remainingSeconds) / totalSeconds) * 100;
    progressEl.style.width = `${Math.min(100, Math.max(0, percent))}%`;
    modeButtons.forEach((btn) => {
        btn.classList.toggle("active", btn.dataset.mode === currentMode);
    });
}

function tick() {
    remainingSeconds = Math.max(0, Math.round((endTime - Date.now()) / 1000));
    render();
    if (remainingSeconds <= 0) {
        finishSession();
    }
}

function start() {
    if (timerId !== null) return;
    statusEl.textContent = "";
    endTime = Date.now() + remainingSeconds * 1000;
    timerId = setInterval(tick, 500);
}

function stop() {
    clearInterval(timerId);
    timerId = null;
}

function setMode(mode) {
    stop();
    currentMode = mode;
    remainingSeconds = MODES[mode].minutes * 60;
    totalSeconds = remainingSeconds;
    render();
}

function playBeep(force = false) {
    if (!force && !soundToggle.checked) return;
    try {
        const AudioContextClass = window.AudioContext || window.webkitAudioContext;
        const ctx = new AudioContextClass();
        const type = soundTypeSelect ? soundTypeSelect.value : "beep";
        const vol = (soundVolumeInput ? Number(soundVolumeInput.value) : 80) / 100;

        if (type === "chime") {
            const now = ctx.currentTime;
            [587, 880].forEach((freq, i) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.frequency.value = freq;
                const startAt = now + i * 0.15;
                gain.gain.setValueAtTime(0.25 * vol, startAt);
                gain.gain.exponentialRampToValueAtTime(0.001, startAt + 0.6);
                osc.start(startAt);
                osc.stop(startAt + 0.6);
            });
        } else if (type === "low") {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = "triangle";
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.value = 440;
            gain.gain.setValueAtTime(0.3 * vol, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 1.0);
            osc.start();
            osc.stop(ctx.currentTime + 1.0);
        } else {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.frequency.value = 880;
            gain.gain.setValueAtTime(0.25 * vol, ctx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
            osc.start();
            osc.stop(ctx.currentTime + 0.8);
        }
    } catch (error) {
        // bỏ qua nếu trình duyệt không hỗ trợ âm thanh
    }
}

function showNotification(title, body) {
    if (!notificationToggle.checked) return;
    if ("Notification" in window && Notification.permission === "granted") {
        try {
            new Notification(title, { body });
        } catch (error) {
            // bỏ qua nếu trình duyệt chặn
        }
    }
}

function finishSession() {
    stop();
    playBeep();
    const cardEl = document.querySelector(".card");
    if (cardEl) {
        cardEl.classList.remove("alert");
        void cardEl.offsetWidth;
        cardEl.classList.add("alert");
        setTimeout(() => cardEl.classList.remove("alert"), 2500);
    }
    if (currentMode === "focus") {
        completedSessions += 1;
        saveSessions(completedSessions);
        recordSessionHistory();
        updateStatsUI();
        renderHistory();
        const next = completedSessions % 4 === 0 ? "long" : "short";
        setMode(next);
        const msg = `Hết giờ tập trung! Đến lúc ${MODES[next].label.toLowerCase()}.`;
        statusEl.textContent = msg;
        showNotification("Pomodoro Timer", msg);
    } else {
        setMode("focus");
        const msg = "Hết giờ nghỉ! Quay lại tập trung nào.";
        statusEl.textContent = msg;
        showNotification("Pomodoro Timer", msg);
    }
    if (autostartToggle && autostartToggle.checked) {
        setTimeout(() => {
            if (timerId === null) start();
        }, 800);
    }
}

const TASK_KEY = "pomodoro-current-task";
if (taskInput) {
    try {
        taskInput.value = localStorage.getItem(TASK_KEY) || "";
    } catch (e) {}
    taskInput.addEventListener("input", () => {
        try {
            localStorage.setItem(TASK_KEY, taskInput.value.trim());
        } catch (e) {}
        render();
    });
}
if (taskClearBtn) {
    taskClearBtn.addEventListener("click", () => {
        if (taskInput) {
            taskInput.value = "";
            try {
                localStorage.removeItem(TASK_KEY);
            } catch (e) {}
            render();
        }
    });
}

function updateStatsUI() {
    if (countEl) countEl.textContent = completedSessions;
    if (totalMinutesEl) totalMinutesEl.textContent = completedSessions * MODES.focus.minutes;
}

if (clearHistoryBtn) {
    clearHistoryBtn.addEventListener("click", () => {
        if (confirm("Bạn có chắc chắn muốn xóa toàn bộ lịch sử?")) {
            try {
                localStorage.removeItem(HISTORY_KEY);
            } catch (e) {}
            renderHistory();
        }
    });
}

if (resetTodayBtn) {
    resetTodayBtn.addEventListener("click", () => {
        if (completedSessions === 0) return;
        if (confirm("Đặt lại số phiên hoàn thành hôm nay về 0?")) {
            completedSessions = 0;
            saveSessions(0);
            updateStatsUI();
        }
    });
}

render();
updateStatsUI();
renderHistory();

document.getElementById("start").addEventListener("click", start);
document.getElementById("pause").addEventListener("click", stop);
document.getElementById("reset").addEventListener("click", () => setMode(currentMode));

modeButtons.forEach((btn) => {
    btn.addEventListener("click", () => setMode(btn.dataset.mode));
});

Object.keys(MODES).forEach((mode) => {
    minuteInputs[mode].addEventListener("change", () => {
        MODES[mode].minutes = clampMinutes(minuteInputs[mode].value, MODES[mode].max);
        minuteInputs[mode].value = MODES[mode].minutes;
        saveSettings();
        if (mode === currentMode && timerId === null) setMode(currentMode);
    });
});

soundToggle.addEventListener("change", saveSettings);
soundTypeSelect.addEventListener("change", saveSettings);
testSoundBtn.addEventListener("click", () => playBeep(true));
notificationToggle.addEventListener("change", async () => {
    if (notificationToggle.checked) {
        if ("Notification" in window && Notification.permission !== "granted") {
            const permission = await Notification.requestPermission();
            if (permission !== "granted") {
                notificationToggle.checked = false;
            }
        }
    }
    saveSettings();
});

function toggleTimer() {
    if (timerId === null) {
        start();
    } else {
        stop();
    }
}

document.addEventListener("keydown", (event) => {
    if (event.ctrlKey || event.metaKey || event.altKey) return;
    const tag = event.target.tagName;
    if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
    if (event.code === "Space" && tag !== "BUTTON") {
        event.preventDefault();
        toggleTimer();
    } else if (event.key === "p" || event.key === "P") {
        toggleTimer();
    } else if (event.key === "r" || event.key === "R") {
        setMode(currentMode);
    } else if (event.key === "1") {
        setMode("focus");
    } else if (event.key === "2") {
        setMode("short");
    } else if (event.key === "3") {
        setMode("long");
    } else if (event.key === "m" || event.key === "M") {
        soundToggle.checked = !soundToggle.checked;
        saveSettings();
        statusEl.textContent = soundToggle.checked ? "Đã bật âm báo." : "Đã tắt âm báo.";
    }
});

window.addEventListener("beforeunload", (event) => {
    if (timerId !== null) {
        event.preventDefault();
        event.returnValue = "";
    }
});

const THEME_KEY = "pomodoro-theme";
const savedTheme = localStorage.getItem(THEME_KEY);
if (savedTheme === "dark") {
    document.body.classList.add("dark");
} else if (savedTheme === "light") {
    document.body.classList.remove("dark");
}

themeToggle.addEventListener("click", () => {
    const isDark = document.body.classList.toggle("dark");
    try {
        localStorage.setItem(THEME_KEY, isDark ? "dark" : "light");
    } catch (e) {
        // bỏ qua nếu trình duyệt chặn localStorage
    }
});
