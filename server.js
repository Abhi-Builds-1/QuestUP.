const express = require("express");
const session = require("express-session");
const bcrypt = require("bcryptjs");
const fs = require("fs");
const path = require("path");

const app = express();
const PORT = process.env.PORT || 3000;

app.use(express.json());

app.use(session({
    secret: process.env.SESSION_SECRET || "questup-development-secret",
    resave: false,
    saveUninitialized: false,
    cookie: {
        httpOnly: true,
        sameSite: "lax",
        secure: process.env.NODE_ENV === "production",
        maxAge: 24 * 60 * 60 * 1000
    }
}));

app.use(express.static(path.join(__dirname, "public")));

const DATA_DIR = path.join(__dirname, "data");
const DB_FILE = path.join(DATA_DIR, "questup.json");

if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
}

if (!fs.existsSync(DB_FILE)) {
    fs.writeFileSync(DB_FILE, JSON.stringify({ users: [] }, null, 2));
}

function readDB() {
    return JSON.parse(fs.readFileSync(DB_FILE, "utf8"));
}

function writeDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

function today() {
    return new Date().toISOString().slice(0, 10);
}

function publicUser(user) {
    return {
        id: user.id,
        username: user.username,
        xp: user.xp,
        coins: user.coins,
        level: user.level,
        streak: user.streak,
        lastCompleted: user.lastCompleted,
        quests: user.quests,
        badges: user.badges,
        createdAt: user.createdAt
    };
}

function requireLogin(req, res, next) {
    if (!req.session.userId) {
        return res.status(401).json({
            message: "Please log in first."
        });
    }

    next();
}

function updateLevel(user) {
    user.level = Math.floor(user.xp / 100) + 1;
}

function updateStreak(user) {
    const currentDate = today();

    if (user.lastCompleted === currentDate) {
        return;
    }

    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);

    const yesterdayString = yesterday.toISOString().slice(0, 10);

    if (user.lastCompleted === yesterdayString) {
        user.streak += 1;
    } else {
        user.streak = 1;
    }

    user.lastCompleted = currentDate;
}

function updateBadges(user) {
    const completed = user.quests.filter(q => q.completed).length;

    const possibleBadges = [
        {
            id: "first",
            name: "First Step",
            description: "Complete your first quest."
        },
        {
            id: "five",
            name: "Quest Hunter",
            description: "Complete five quests."
        },
        {
            id: "ten",
            name: "Rising Hero",
            description: "Complete ten quests."
        }
    ];

    possibleBadges.forEach(badge => {
        if (
            completed >= (
                badge.id === "first" ? 1 :
                badge.id === "five" ? 5 : 10
            )
        ) {
            if (!user.badges.includes(badge.id)) {
                user.badges.push(badge.id);
            }
        }
    });
}

// REGISTER

app.post("/api/register", async (req, res) => {
    try {
        const { username, email, password } = req.body;

        if (!username || !email || !password) {
            return res.status(400).json({
                message: "All fields are required."
            });
        }

        if (password.length < 8) {
            return res.status(400).json({
                message: "Password must contain at least 8 characters."
            });
        }

        const db = readDB();

        const exists = db.users.find(
            u => u.email === email.toLowerCase()
        );

        if (exists) {
            return res.status(400).json({
                message: "Email already registered."
            });
        }

        const hashedPassword = await bcrypt.hash(password, 10);

        const user = {
            id: Date.now().toString(),
            username: username.trim(),
            email: email.toLowerCase(),
            password: hashedPassword,
            xp: 0,
            coins: 0,
            level: 1,
            streak: 0,
            lastCompleted: null,
            quests: [],
            badges: [],
            createdAt: new Date().toISOString()
        };

        db.users.push(user);
        writeDB(db);

        req.session.userId = user.id;

        res.json({
            message: "Registration successful!",
            user: publicUser(user)
        });

    } catch (error) {
        res.status(500).json({
            message: "Registration failed."
        });
    }
});

// LOGIN

app.post("/api/login", async (req, res) => {
    const { email, password } = req.body;

    const db = readDB();

    const user = db.users.find(
        u => u.email === (email || "").toLowerCase()
    );

    if (!user) {
        return res.status(401).json({
            message: "Invalid email or password."
        });
    }

    const valid = await bcrypt.compare(password, user.password);

    if (!valid) {
        return res.status(401).json({
            message: "Invalid email or password."
        });
    }

    req.session.userId = user.id;

    res.json({
        message: "Welcome back!",
        user: publicUser(user)
    });
});

// LOGOUT

app.post("/api/logout", (req, res) => {
    req.session.destroy(() => {
        res.json({ message: "Logged out successfully." });
    });
});

// GET USER PROFILE

app.get("/api/me", requireLogin, (req, res) => {
    const db = readDB();

    const user = db.users.find(
        u => u.id === req.session.userId
    );

    if (!user) {
        return res.status(404).json({
            message: "User not found."
        });
    }

    res.json(publicUser(user));
});

// CREATE QUEST

app.post("/api/quests", requireLogin, (req, res) => {
    const { title, category, description } = req.body;

    if (!title || !category) {
        return res.status(400).json({
            message: "Quest title and category are required."
        });
    }

    const db = readDB();

    const user = db.users.find(
        u => u.id === req.session.userId
    );

    if (!user) {
        return res.status(404).json({
            message: "User not found."
        });
    }

    const todaysQuests = user.quests.filter(
        q => q.date === today()
    );

    if (todaysQuests.length >= 5) {
        return res.status(400).json({
            message: "You can create a maximum of 5 daily quests."
        });
    }

    const quest = {
        id: Date.now().toString(),
        title: title.trim(),
        category,
        description: description || "",
        xp: 20,
        coins: 10,
        completed: false,
        date: today()
    };

    user.quests.push(quest);

    writeDB(db);

    res.json({
        message: "Quest created!",
        quest
    });
});

// COMPLETE QUEST

app.post("/api/quests/:id/complete", requireLogin, (req, res) => {
    const db = readDB();

    const user = db.users.find(
        u => u.id === req.session.userId
    );

    if (!user) {
        return res.status(404).json({
            message: "User not found."
        });
    }

    const quest = user.quests.find(
        q => q.id === req.params.id
    );

    if (!quest) {
        return res.status(404).json({
            message: "Quest not found."
        });
    }

    if (quest.completed) {
        return res.status(400).json({
            message: "Quest already completed."
        });
    }

    if (quest.date !== today()) {
        return res.status(400).json({
            message: "This quest is no longer active."
        });
    }

    quest.completed = true;

    user.xp += quest.xp;
    user.coins += quest.coins;

    updateLevel(user);
    updateStreak(user);
    updateBadges(user);

    writeDB(db);

    res.json({
        message: "Quest completed!",
        user: publicUser(user)
    });
});

// DELETE QUEST

app.delete("/api/quests/:id", requireLogin, (req, res) => {
    const db = readDB();

    const user = db.users.find(
        u => u.id === req.session.userId
    );

    if (!user) {
        return res.status(404).json({
            message: "User not found."
        });
    }

    const quest = user.quests.find(
        q => q.id === req.params.id
    );

    if (!quest || quest.completed) {
        return res.status(400).json({
            message: "Quest cannot be deleted."
        });
    }

    user.quests = user.quests.filter(
        q => q.id !== req.params.id
    );

    writeDB(db);

    res.json({ message: "Quest deleted." });
});

// LEADERBOARD

app.get("/api/leaderboard", requireLogin, (req, res) => {
    const db = readDB();

    const users = db.users
        .map(publicUser)
        .sort((a, b) => b.xp - a.xp)
        .slice(0, 10)
        .map((u, index) => ({
            rank: index + 1,
            username: u.username,
            xp: u.xp,
            level: u.level
        }));

    res.json(users);
});

// START SERVER

app.listen(PORT, () => {
    console.log(`QuestUp running at http://localhost:${PORT}`);
});