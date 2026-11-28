let currentUser = null;
let timerInterval = null;
let timeLeft = 25 * 60;
let timerRunning = false;

const $ = id => document.getElementById(id);


// API HELPER

async function api(url, method = "GET", data = null) {

    const options = {
        method,
        headers: {
            "Content-Type": "application/json"
        },
        credentials: "same-origin"
    };

    if (data) {
        options.body = JSON.stringify(data);
    }

    const response = await fetch("/api" + url, options);

    const result = await response.json();

    if (!response.ok) {
        throw new Error(result.message || "Something went wrong.");
    }

    return result;
}


// AUTHENTICATION

function showRegister() {
    $("loginForm").classList.add("hidden");
    $("registerForm").classList.remove("hidden");
    $("authMessage").textContent = "";
}

function showLogin() {
    $("registerForm").classList.add("hidden");
    $("loginForm").classList.remove("hidden");
    $("authMessage").textContent = "";
}

async function register() {

    try {

        const username = $("regUsername").value.trim();
        const email = $("regEmail").value.trim();
        const password = $("regPassword").value;

        const result = await api("/register", "POST", {
            username,
            email,
            password
        });

        currentUser = result.user;

        showApp();

    } catch (error) {

        $("authMessage").textContent = error.message;

    }
}


async function login() {

    try {

        const email = $("loginEmail").value.trim();
        const password = $("loginPassword").value;

        const result = await api("/login", "POST", {
            email,
            password
        });

        currentUser = result.user;

        showApp();

    } catch (error) {

        $("authMessage").textContent = error.message;

    }
}


async function logout() {

    try {

        await api("/logout", "POST");

        currentUser = null;

        clearInterval(timerInterval);
        timerRunning = false;

        $("appScreen").classList.add("hidden");
        $("authScreen").classList.remove("hidden");

        showLogin();

    } catch (error) {

        alert(error.message);

    }

}


// APPLICATION

async function showApp() {

    $("authScreen").classList.add("hidden");
    $("appScreen").classList.remove("hidden");

    await loadUser();

    navigate("dashboard");

}


async function loadUser() {

    currentUser = await api("/me");

    renderDashboard();

}


// DASHBOARD

function renderDashboard() {

    if (!currentUser) return;

    const user = currentUser;

    const completed = user.quests.filter(
        q => q.completed
    ).length;

    const todaysQuests = user.quests.filter(
        q => q.date === new Date().toISOString().slice(0, 10)
    );

    $("greeting").textContent =
        `Good morning, ${user.username} ✨`;

    $("totalXP").textContent = user.xp;
    $("totalCoins").textContent = user.coins;
    $("completedCount").textContent = completed;

    $("streak").textContent = user.streak + " days";

    $("topStreak").textContent = user.streak;
    $("topCoins").textContent = user.coins;

    $("levelName").textContent =
        user.level === 1 ? "Novice Explorer" : "Rising Adventurer";

    $("levelText").textContent =
        "Level " + user.level;

    $("characterName").textContent = user.username;
    $("characterLevel").textContent = "Level " + user.level;
    $("characterXP").textContent = user.xp + " XP";
    $("characterCoins").textContent = "🪙 " + user.coins + " Coins";

    const progress = user.xp % 100;

    $("xpProgress").style.width = progress + "%";

    $("xpText").textContent =
        `${progress} / 100 XP to next level`;

    renderQuestList("dashboardQuests", todaysQuests.slice(0, 3));

}


// NAVIGATION

function navigate(page, button = null) {

    document.querySelectorAll(".page").forEach(section => {
        section.classList.add("hidden");
    });

    $(page).classList.remove("hidden");

    document.querySelectorAll(".nav-btn").forEach(btn => {
        btn.classList.remove("active");
    });

    if (button) {
        button.classList.add("active");
    } else {

        const navButtons = document.querySelectorAll(".nav-btn");

        const index = {
            dashboard: 0,
            quests: 1,
            character: 2,
            achievements: 3,
            leaderboard: 4
        }[page];

        if (index !== undefined) {
            navButtons[index].classList.add("active");
        }

    }

    if (page === "quests") {
        loadQuests();
    }

    if (page === "achievements") {
        renderBadges();
    }

    if (page === "leaderboard") {
        loadLeaderboard();
    }

}


// QUESTS

function renderQuestList(containerId, quests) {

    const container = $(containerId);

    container.innerHTML = "";

    if (!quests.length) {

        container.innerHTML =
            `<div class="panel">
                No quests yet. Create your first quest!
             </div>`;

        return;

    }

    quests.forEach(quest => {

        const card = document.createElement("div");

        card.className =
            "quest-card " + (quest.completed ? "completed" : "");

        const title = document.createElement("h3");
        title.textContent = quest.title;

        const category = document.createElement("p");
        category.textContent = "📌 " + quest.category;

        const description = document.createElement("p");
        description.textContent = quest.description || "Your next adventure awaits.";

        const rewards = document.createElement("p");
        rewards.textContent = `⚡ ${quest.xp} XP  |  🪙 ${quest.coins} Coins`;

        card.append(title, category, description, rewards);

        if (quest.completed) {

            const done = document.createElement("p");
            done.textContent = "✅ Completed";
            card.append(done);

        } else {

            const completeButton = document.createElement("button");

            completeButton.textContent = "Complete Quest";

            completeButton.onclick = () => completeQuest(quest.id);

            const deleteButton = document.createElement("button");

            deleteButton.textContent = "Delete";
            deleteButton.className = "secondary";

            deleteButton.style.marginLeft = "8px";

            deleteButton.onclick = () => deleteQuest(quest.id);

            card.append(completeButton, deleteButton);

        }

        container.append(card);

    });

}


async function loadQuests() {

    await loadUser();

    const today = new Date().toISOString().slice(0, 10);

    const todaysQuests = currentUser.quests.filter(
        q => q.date === today
    );

    renderQuestList("allQuests", todaysQuests);

}


function openQuestForm() {

    $("questForm").classList.toggle("hidden");

}


async function createQuest() {

    try {

        const title = $("questTitle").value.trim();
        const category = $("questCategory").value;
        const description = $("questDescription").value.trim();

        await api("/quests", "POST", {
            title,
            category,
            description
        });

        $("questTitle").value = "";
        $("questDescription").value = "";

        $("questForm").classList.add("hidden");

        await loadUser();

        loadQuests();

        alert("Your quest has been created!");

    } catch (error) {

        alert(error.message);

    }

}


async function completeQuest(id) {

    try {

        const result = await api(
            `/quests/${id}/complete`,
            "POST"
        );

        currentUser = result.user;

        renderDashboard();

        loadQuests();

        alert("🎉 Quest completed! You earned XP and coins.");

    } catch (error) {

        alert(error.message);

    }

}


async function deleteQuest(id) {

    if (!confirm("Delete this quest?")) return;

    try {

        await api(`/quests/${id}`, "DELETE");

        await loadUser();

        loadQuests();

    } catch (error) {

        alert(error.message);

    }

}


// ACHIEVEMENTS

function renderBadges() {

    const container = $("badges");

    container.innerHTML = "";

    const badges = [
        {
            id: "first",
            icon: "🌟",
            name: "First Step",
            description: "Complete your first quest."
        },
        {
            id: "five",
            icon: "⚔️",
            name: "Quest Hunter",
            description: "Complete five quests."
        },
        {
            id: "ten",
            icon: "👑",
            name: "Rising Hero",
            description: "Complete ten quests."
        }
    ];

    badges.forEach(badge => {

        const unlocked = currentUser.badges.includes(badge.id);

        const card = document.createElement("div");

        card.className =
            "panel badge-card " + (!unlocked ? "locked" : "");

        const icon = document.createElement("div");
        icon.className = "badge-icon";
        icon.textContent = badge.icon;

        const title = document.createElement("h3");
        title.textContent = badge.name;

        const description = document.createElement("p");
        description.textContent = badge.description;

        const status = document.createElement("p");
        status.textContent = unlocked ? "Unlocked ✓" : "Locked 🔒";

        card.append(icon, title, description, status);

        container.append(card);

    });

}


// LEADERBOARD

async function loadLeaderboard() {

    try {

        const users = await api("/leaderboard");

        const container = $("leaderboardList");

        container.innerHTML = "";

        users.forEach(user => {

            const row = document.createElement("div");

            row.className = "leader-row";

            const rank = document.createElement("strong");
            rank.textContent = "#" + user.rank;

            const name = document.createElement("span");
            name.textContent = user.username;

            const score = document.createElement("span");
            score.textContent =
                `Level ${user.level} · ${user.xp} XP`;

            row.append(rank, name, score);

            container.append(row);

        });

    } catch (error) {

        alert(error.message);

    }

}


// FOCUS TIMER

function updateTimerDisplay() {

    const minutes = Math.floor(timeLeft / 60);
    const seconds = timeLeft % 60;

    $("timer").textContent =
        `${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;

}


function startTimer() {

    if (timerRunning) {

        clearInterval(timerInterval);

        timerRunning = false;

        $("timerButton").textContent = "Resume Focus";

        return;

    }

    timerRunning = true;

    $("timerButton").textContent = "Pause";

    timerInterval = setInterval(() => {

        if (timeLeft > 0) {

            timeLeft--;

            updateTimerDisplay();

        } else {

            clearInterval(timerInterval);

            timerRunning = false;

            $("timerButton").textContent = "Start Focus";

            alert("🎉 Focus session completed! Take a short break.");

        }

    }, 1000);

}


function resetTimer() {

    clearInterval(timerInterval);

    timerRunning = false;

    timeLeft = 25 * 60;

    $("timerButton").textContent = "Start Focus";

    updateTimerDisplay();

}


// APPLICATION INITIALIZATION

async function initializeApp() {

    try {

        currentUser = await api("/me");

        showApp();

    } catch {

        $("appScreen").classList.add("hidden");
        $("authScreen").classList.remove("hidden");

    }

}

initializeApp();