const express = require('express');
const Database = require('better-sqlite3');
const bcrypt = require('bcryptjs');
const multer = require('multer');
const { v4: uuidv4 } = require('uuid');
const path = require('path');
const fs = require('fs');

const app = express();
const PORT = 3000;

// ── Middleware ──
app.use(express.json());
app.use(express.static('public'));
app.use('/uploads', express.static('uploads'));

// ── Uploads ──
const uploadDir = path.join(__dirname, 'uploads');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const storage = multer.diskStorage({
    destination: (req, file, cb) => cb(null, 'uploads/'),
    filename: (req, file, cb) => {
        const ext = path.extname(file.originalname);
        cb(null, uuidv4() + ext);
    }
});
const upload = multer({
    storage,
    limits: { fileSize: 2 * 1024 * 1024 },
    fileFilter: (req, file, cb) => {
        const allowed = /\.(jpg|jpeg|png|gif|webp)$/i;
        cb(null, allowed.test(path.extname(file.originalname)));
    }
});

// ── Database ──
const db = new Database(path.join(__dirname, 'arrowrush.db'));
db.pragma('journal_mode = WAL');

db.exec(`
    CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT UNIQUE NOT NULL,
        password TEXT NOT NULL,
        avatar TEXT DEFAULT NULL,
        coins INTEGER DEFAULT 0,
        total_xp INTEGER DEFAULT 0,
        total_games INTEGER DEFAULT 0,
        best_round INTEGER DEFAULT 0,
        best_score INTEGER DEFAULT 0,
        owned_skins TEXT DEFAULT '["default"]',
        equipped_skin TEXT DEFAULT 'default',
        token TEXT UNIQUE,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    );

    CREATE TABLE IF NOT EXISTS game_history (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        user_id INTEGER NOT NULL,
        rounds INTEGER DEFAULT 0,
        score INTEGER DEFAULT 0,
        xp_earned INTEGER DEFAULT 0,
        coins_earned INTEGER DEFAULT 0,
        played_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS upgrades (
        user_id INTEGER NOT NULL,
        upgrade_id TEXT NOT NULL,
        level INTEGER DEFAULT 0,
        PRIMARY KEY (user_id, upgrade_id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS user_items (
        user_id INTEGER NOT NULL,
        item_id TEXT NOT NULL,
        quantity INTEGER DEFAULT 0,
        PRIMARY KEY (user_id, item_id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );

    CREATE TABLE IF NOT EXISTS achievements (
        user_id INTEGER NOT NULL,
        achievement_id TEXT NOT NULL,
        unlocked_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        PRIMARY KEY (user_id, achievement_id),
        FOREIGN KEY (user_id) REFERENCES users(id)
    );
`);

// Add last_daily column if missing
try { db.exec('ALTER TABLE users ADD COLUMN last_daily TEXT DEFAULT NULL'); } catch(e) {}

// ── Upgrades Config ──
const UPGRADES = {
    shield: {
        name: 'Щит',
        desc: 'Шанс не сбросить прогресс при ошибке',
        icon: 'shield',
        maxLevel: 25,
        perLevel: 2,          // +2% per level
        unit: '%',
        baseCost: 30
    },
    time_boost: {
        name: 'Время+',
        desc: 'Дополнительное время на каждый раунд',
        icon: 'clock',
        maxLevel: 20,
        perLevel: 0.1,        // +0.1s per level
        unit: 'с',
        baseCost: 40
    },
    coin_magnet: {
        name: 'Магнит монет',
        desc: 'Бонус к заработку монет за игру',
        icon: 'coins',
        maxLevel: 20,
        perLevel: 5,          // +5% per level
        unit: '%',
        baseCost: 50
    },
    xp_boost: {
        name: 'Бустер опыта',
        desc: 'Бонус к получаемому опыту',
        icon: 'star',
        maxLevel: 20,
        perLevel: 4,          // +4% per level
        unit: '%',
        baseCost: 45
    },
    soft_fail: {
        name: 'Мягкий провал',
        desc: 'При ошибке откат на 3 стрелки назад вместо начала',
        icon: 'rewind',
        maxLevel: 25,
        perLevel: 3,          // +3% chance per level
        unit: '%',
        baseCost: 35
    },
    combo_master: {
        name: 'Комбо мастер',
        desc: 'Увеличенный бонус за комбо серии',
        icon: 'fire',
        maxLevel: 20,
        perLevel: 5,          // +5% per level
        unit: '%',
        baseCost: 40
    }
};

// ── Items Config ──
const ITEMS = {
    freeze: { name: 'Заморозка', desc: 'Останавливает таймер на 2 секунды', icon: '⏸️', price: 25 },
    skip: { name: 'Пропуск', desc: 'Пропускает текущую стрелку', icon: '⏭️', price: 30 },
    double_coins: { name: 'x2 Монеты', desc: 'Удваивает монеты за игру', icon: '💰', price: 40 },
    extra_life: { name: 'Доп. жизнь', desc: 'Одна бесплатная ошибка за раунд', icon: '❤️', price: 35 },
    time_warp: { name: '+3 секунды', desc: 'Добавляет 3 секунды к таймеру', icon: '⏰', price: 20 },
};

// ── Achievements Config ──
const ACHIEVEMENTS = {
    first_game: { name: 'Первый шаг', desc: 'Сыграй первую игру', icon: '🎮', reward: 10 },
    round_5: { name: 'Разогрев', desc: 'Дойди до 5 раунда', icon: '🔥', reward: 25 },
    round_10: { name: 'Профи', desc: 'Дойди до 10 раунда', icon: '🏆', reward: 50 },
    round_20: { name: 'Легенда', desc: 'Дойди до 20 раунда', icon: '👑', reward: 100 },
    games_10: { name: 'Постоянный', desc: 'Сыграй 10 игр', icon: '🎯', reward: 30 },
    games_50: { name: 'Ветеран', desc: 'Сыграй 50 игр', icon: '⭐', reward: 75 },
    level_10: { name: 'Десятка', desc: 'Достигни 10 уровня', icon: '📈', reward: 40 },
    level_50: { name: 'Полтинник', desc: 'Достигни 50 уровня', icon: '💎', reward: 150 },
    coins_1000: { name: 'Богач', desc: 'Накопи 1000 монет', icon: '💰', reward: 50 },
    combo_7: { name: 'Перфекционист', desc: 'Набери 7x комбо', icon: '✨', reward: 35 },
};

function upgradeCost(upgradeId, currentLevel) {
    const u = UPGRADES[upgradeId];
    return Math.floor(u.baseCost * Math.pow(1.35, currentLevel));
}

// ── Helpers ──
function authMiddleware(req, res, next) {
    const token = req.headers['authorization']?.replace('Bearer ', '');
    if (!token) return res.status(401).json({ error: 'Не авторизован' });

    const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
    if (!user) return res.status(401).json({ error: 'Невалидный токен' });

    req.user = user;
    next();
}

function xpForLevel(level) {
    if (level <= 0) return 0;
    return Math.floor(80 * Math.pow(1.12, level - 1) + 20 * level);
}

function computeLevel(totalXP) {
    let level = 0;
    let xpUsed = 0;
    while (level < 100) {
        const req = xpForLevel(level + 1);
        if (xpUsed + req > totalXP) break;
        xpUsed += req;
        level++;
    }
    return {
        level,
        currentXP: totalXP - xpUsed,
        nextLevelXP: level >= 100 ? 0 : xpForLevel(level + 1)
    };
}

function getUserUpgrades(userId) {
    const rows = db.prepare('SELECT upgrade_id, level FROM upgrades WHERE user_id = ?').all(userId);
    const result = {};
    for (const id of Object.keys(UPGRADES)) {
        const row = rows.find(r => r.upgrade_id === id);
        result[id] = row ? row.level : 0;
    }
    return result;
}

function getUserItems(userId) {
    const rows = db.prepare('SELECT item_id, quantity FROM user_items WHERE user_id = ? AND quantity > 0').all(userId);
    const result = {};
    for (const r of rows) result[r.item_id] = r.quantity;
    return result;
}

function getUserAchievements(userId) {
    const rows = db.prepare('SELECT achievement_id FROM achievements WHERE user_id = ?').all(userId);
    return rows.map(r => r.achievement_id);
}

function checkAndUnlockAchievements(userId) {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(userId);
    const lvl = computeLevel(user.total_xp);
    const existing = getUserAchievements(userId);
    const newlyUnlocked = [];

    const checks = {
        first_game: user.total_games >= 1,
        round_5: user.best_round >= 5,
        round_10: user.best_round >= 10,
        round_20: user.best_round >= 20,
        games_10: user.total_games >= 10,
        games_50: user.total_games >= 50,
        level_10: lvl.level >= 10,
        level_50: lvl.level >= 50,
        coins_1000: user.coins >= 1000,
    };

    for (const [id, condition] of Object.entries(checks)) {
        if (condition && !existing.includes(id)) {
            db.prepare('INSERT OR IGNORE INTO achievements (user_id, achievement_id) VALUES (?, ?)').run(userId, id);
            db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(ACHIEVEMENTS[id].reward, userId);
            newlyUnlocked.push(id);
        }
    }
    return newlyUnlocked;
}

function userResponse(user) {
    const lvl = computeLevel(user.total_xp);
    const upgrades = getUserUpgrades(user.id);
    return {
        id: user.id,
        username: user.username,
        avatar: user.avatar,
        coins: user.coins,
        totalXP: user.total_xp,
        totalGames: user.total_games,
        bestRound: user.best_round,
        bestScore: user.best_score,
        ownedSkins: JSON.parse(user.owned_skins),
        equippedSkin: user.equipped_skin,
        level: lvl.level,
        currentXP: lvl.currentXP,
        nextLevelXP: lvl.nextLevelXP,
        upgrades,
        items: getUserItems(user.id),
        achievements: getUserAchievements(user.id)
    };
}

// ── Auth Routes ──
app.post('/api/register', (req, res) => {
    const { username, password } = req.body;
    if (!username || username.length < 2 || username.length > 20) {
        return res.status(400).json({ error: 'Ник от 2 до 20 символов' });
    }
    if (!password || password.length < 3) {
        return res.status(400).json({ error: 'Пароль минимум 3 символа' });
    }

    const exists = db.prepare('SELECT id FROM users WHERE username = ?').get(username);
    if (exists) return res.status(409).json({ error: 'Ник уже занят' });

    const hash = bcrypt.hashSync(password, 10);
    const token = uuidv4();

    const stmt = db.prepare(
        'INSERT INTO users (username, password, token) VALUES (?, ?, ?)'
    );
    stmt.run(username, hash, token);

    const user = db.prepare('SELECT * FROM users WHERE token = ?').get(token);
    res.json({ token, user: userResponse(user) });
});

app.post('/api/login', (req, res) => {
    const { username, password } = req.body;
    if (!username || !password) {
        return res.status(400).json({ error: 'Заполни все поля' });
    }

    const user = db.prepare('SELECT * FROM users WHERE username = ?').get(username);
    if (!user || !bcrypt.compareSync(password, user.password)) {
        return res.status(401).json({ error: 'Неверный ник или пароль' });
    }

    const token = uuidv4();
    db.prepare('UPDATE users SET token = ? WHERE id = ?').run(token, user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    res.json({ token, user: userResponse(updated) });
});

// ── User Routes ──
app.get('/api/me', authMiddleware, (req, res) => {
    res.json({ user: userResponse(req.user) });
});

app.post('/api/avatar', authMiddleware, upload.single('avatar'), (req, res) => {
    if (!req.file) return res.status(400).json({ error: 'Файл не загружен' });

    // Delete old avatar
    if (req.user.avatar) {
        const oldPath = path.join(__dirname, req.user.avatar);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    const avatarPath = '/uploads/' + req.file.filename;
    db.prepare('UPDATE users SET avatar = ? WHERE id = ?').run(avatarPath, req.user.id);

    res.json({ avatar: avatarPath });
});

// ── Game Routes ──
app.post('/api/game/finish', authMiddleware, (req, res) => {
    const { rounds, score, doubleCoins, maxCombo } = req.body;
    if (typeof rounds !== 'number' || typeof score !== 'number') {
        return res.status(400).json({ error: 'Некорректные данные' });
    }

    // Cap values to prevent cheating
    const safeRounds = Math.min(Math.max(0, Math.floor(rounds)), 200);
    const safeScore = Math.min(Math.max(0, Math.floor(score)), 100000);

    // Get upgrade bonuses
    const ups = getUserUpgrades(req.user.id);
    const xpMultiplier = 1 + (ups.xp_boost * UPGRADES.xp_boost.perLevel / 100);
    let coinMultiplier = 1 + (ups.coin_magnet * UPGRADES.coin_magnet.perLevel / 100);

    // Double coins item
    if (doubleCoins) coinMultiplier *= 2;

    const baseXP = safeRounds * 5 + Math.pow(safeRounds, 1.3) * 2 + safeScore * 0.02;
    const xpEarned = Math.floor(baseXP * xpMultiplier);

    const baseCoins = safeRounds * 2 + safeScore * 0.01 + Math.random() * 3;
    const coinsEarned = Math.floor(baseCoins * coinMultiplier);

    const user = req.user;
    const newXP = user.total_xp + xpEarned;
    const newCoins = user.coins + coinsEarned;
    const newBestRound = Math.max(user.best_round, safeRounds);
    const newBestScore = Math.max(user.best_score, safeScore);

    db.prepare(`
        UPDATE users SET
            total_xp = ?, coins = ?, total_games = total_games + 1,
            best_round = ?, best_score = ?
        WHERE id = ?
    `).run(newXP, newCoins, newBestRound, newBestScore, user.id);

    db.prepare(`
        INSERT INTO game_history (user_id, rounds, score, xp_earned, coins_earned)
        VALUES (?, ?, ?, ?, ?)
    `).run(user.id, safeRounds, safeScore, xpEarned, coinsEarned);

    // Check combo achievement
    const safeCombo = typeof maxCombo === 'number' ? Math.min(maxCombo, 100) : 0;
    if (safeCombo >= 7) {
        const has = db.prepare('SELECT 1 FROM achievements WHERE user_id = ? AND achievement_id = ?').get(user.id, 'combo_7');
        if (!has) {
            db.prepare('INSERT OR IGNORE INTO achievements (user_id, achievement_id) VALUES (?, ?)').run(user.id, 'combo_7');
            db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(ACHIEVEMENTS.combo_7.reward, user.id);
        }
    }

    // Check other achievements
    const newAch = checkAndUnlockAchievements(user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    res.json({
        xpEarned,
        coinsEarned,
        newAchievements: newAch,
        user: userResponse(updated)
    });
});

app.post('/api/game/finish-endless', authMiddleware, (req, res) => {
    const { arrows, score, maxCombo } = req.body;
    if (typeof arrows !== 'number' || typeof score !== 'number') {
        return res.status(400).json({ error: 'Некорректные данные' });
    }

    const safeArrows = Math.min(Math.max(0, Math.floor(arrows)), 9999);
    const safeScore = Math.min(Math.max(0, Math.floor(score)), 999999);

    const ups = getUserUpgrades(req.user.id);
    const xpMultiplier = 1 + (ups.xp_boost * UPGRADES.xp_boost.perLevel / 100);
    const coinMultiplier = 1 + (ups.coin_magnet * UPGRADES.coin_magnet.perLevel / 100);

    // Lower rewards than normal mode (0.6x multiplier)
    const baseXP = (safeArrows * 3 + safeScore * 0.015) * 0.6;
    const xpEarned = Math.floor(baseXP * xpMultiplier);

    const baseCoins = (safeArrows * 1.2 + safeScore * 0.008) * 0.6;
    const coinsEarned = Math.floor(baseCoins * coinMultiplier);

    const user = req.user;
    db.prepare(`
        UPDATE users SET
            total_xp = total_xp + ?, coins = coins + ?, total_games = total_games + 1
        WHERE id = ?
    `).run(xpEarned, coinsEarned, user.id);

    db.prepare(`
        INSERT INTO game_history (user_id, rounds, score, xp_earned, coins_earned)
        VALUES (?, ?, ?, ?, ?)
    `).run(user.id, safeArrows, safeScore, xpEarned, coinsEarned);

    // Check combo achievement
    const safeCombo = typeof maxCombo === 'number' ? Math.min(maxCombo, 100) : 0;
    if (safeCombo >= 7) {
        const has = db.prepare('SELECT 1 FROM achievements WHERE user_id = ? AND achievement_id = ?').get(user.id, 'combo_7');
        if (!has) {
            db.prepare('INSERT OR IGNORE INTO achievements (user_id, achievement_id) VALUES (?, ?)').run(user.id, 'combo_7');
            db.prepare('UPDATE users SET coins = coins + ? WHERE id = ?').run(ACHIEVEMENTS.combo_7.reward, user.id);
        }
    }

    const newAch = checkAndUnlockAchievements(user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
    res.json({ xpEarned, coinsEarned, newAchievements: newAch, user: userResponse(updated) });
});

app.get('/api/game/history', authMiddleware, (req, res) => {
    const history = db.prepare(
        'SELECT rounds, score, xp_earned, coins_earned, played_at FROM game_history WHERE user_id = ? ORDER BY played_at DESC LIMIT 20'
    ).all(req.user.id);
    res.json({ history });
});

// ── Shop Routes ──
app.post('/api/shop/buy', authMiddleware, (req, res) => {
    const { skinId } = req.body;
    const SKINS = {
        default: 0, neon: 150, fire: 400, ice: 400, matrix: 600,
        galaxy: 800, gold: 1200, blood: 1500, rainbow: 2500
    };

    if (!(skinId in SKINS)) return res.status(400).json({ error: 'Скин не найден' });

    const owned = JSON.parse(req.user.owned_skins);
    if (owned.includes(skinId)) return res.status(400).json({ error: 'Уже куплен' });

    const price = SKINS[skinId];
    if (req.user.coins < price) return res.status(400).json({ error: 'Недостаточно монет' });

    owned.push(skinId);
    const newCoins = req.user.coins - price;

    db.prepare('UPDATE users SET coins = ?, owned_skins = ?, equipped_skin = ? WHERE id = ?')
        .run(newCoins, JSON.stringify(owned), skinId, req.user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: userResponse(updated) });
});

app.post('/api/shop/equip', authMiddleware, (req, res) => {
    const { skinId } = req.body;
    const owned = JSON.parse(req.user.owned_skins);
    if (!owned.includes(skinId)) return res.status(400).json({ error: 'Скин не куплен' });

    db.prepare('UPDATE users SET equipped_skin = ? WHERE id = ?').run(skinId, req.user.id);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: userResponse(updated) });
});

// ── Upgrades Routes ──
app.get('/api/upgrades', authMiddleware, (req, res) => {
    const userUpgrades = getUserUpgrades(req.user.id);
    const result = Object.entries(UPGRADES).map(([id, u]) => ({
        id,
        ...u,
        currentLevel: userUpgrades[id],
        cost: userUpgrades[id] >= u.maxLevel ? null : upgradeCost(id, userUpgrades[id]),
        currentBonus: userUpgrades[id] * u.perLevel,
        nextBonus: userUpgrades[id] < u.maxLevel ? (userUpgrades[id] + 1) * u.perLevel : null
    }));
    res.json({ upgrades: result, coins: req.user.coins });
});

app.post('/api/upgrades/buy', authMiddleware, (req, res) => {
    const { upgradeId } = req.body;
    if (!(upgradeId in UPGRADES)) return res.status(400).json({ error: 'Улучшение не найдено' });

    const userUpgrades = getUserUpgrades(req.user.id);
    const currentLevel = userUpgrades[upgradeId];
    const config = UPGRADES[upgradeId];

    if (currentLevel >= config.maxLevel) return res.status(400).json({ error: 'Максимальный уровень' });

    const cost = upgradeCost(upgradeId, currentLevel);
    if (req.user.coins < cost) return res.status(400).json({ error: 'Недостаточно монет' });

    // Deduct coins
    db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(cost, req.user.id);

    // Upsert upgrade level
    db.prepare(`
        INSERT INTO upgrades (user_id, upgrade_id, level) VALUES (?, ?, 1)
        ON CONFLICT(user_id, upgrade_id) DO UPDATE SET level = level + 1
    `).run(req.user.id, upgradeId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: userResponse(updated) });
});

// ── Items Routes ──
app.get('/api/items', authMiddleware, (req, res) => {
    const userItems = getUserItems(req.user.id);
    const result = Object.entries(ITEMS).map(([id, item]) => ({
        id,
        ...item,
        quantity: userItems[id] || 0
    }));
    res.json({ items: result, coins: req.user.coins });
});

app.post('/api/items/buy', authMiddleware, (req, res) => {
    const { itemId, quantity } = req.body;
    const qty = Math.max(1, Math.min(quantity || 1, 10));
    if (!(itemId in ITEMS)) return res.status(400).json({ error: 'Предмет не найден' });

    const totalCost = ITEMS[itemId].price * qty;
    if (req.user.coins < totalCost) return res.status(400).json({ error: 'Недостаточно монет' });

    db.prepare('UPDATE users SET coins = coins - ? WHERE id = ?').run(totalCost, req.user.id);
    db.prepare(`
        INSERT INTO user_items (user_id, item_id, quantity) VALUES (?, ?, ?)
        ON CONFLICT(user_id, item_id) DO UPDATE SET quantity = quantity + ?
    `).run(req.user.id, itemId, qty, qty);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: userResponse(updated) });
});

app.post('/api/items/use', authMiddleware, (req, res) => {
    const { itemId } = req.body;
    if (!(itemId in ITEMS)) return res.status(400).json({ error: 'Предмет не найден' });

    const row = db.prepare('SELECT quantity FROM user_items WHERE user_id = ? AND item_id = ?').get(req.user.id, itemId);
    if (!row || row.quantity <= 0) return res.status(400).json({ error: 'Нет предмета' });

    db.prepare('UPDATE user_items SET quantity = quantity - 1 WHERE user_id = ? AND item_id = ?').run(req.user.id, itemId);

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ user: userResponse(updated) });
});

// ── Daily Reward ──
app.get('/api/daily/check', authMiddleware, (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    res.json({ claimed: req.user.last_daily === today });
});

app.post('/api/daily', authMiddleware, (req, res) => {
    const today = new Date().toISOString().slice(0, 10);
    if (req.user.last_daily === today) {
        return res.json({ already: true });
    }
    const coins = Math.floor(Math.random() * 36) + 15; // 15-50
    db.prepare('UPDATE users SET coins = coins + ?, last_daily = ? WHERE id = ?').run(coins, today, req.user.id);
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
    res.json({ coins, user: userResponse(updated) });
});

// ── Achievements Routes ──
app.get('/api/achievements', authMiddleware, (req, res) => {
    const unlocked = getUserAchievements(req.user.id);
    const result = Object.entries(ACHIEVEMENTS).map(([id, ach]) => ({
        id,
        ...ach,
        unlocked: unlocked.includes(id)
    }));
    res.json({ achievements: result });
});

// ── Leaderboard ──
app.get('/api/leaderboard', (req, res) => {
    const top = db.prepare(
        'SELECT username, avatar, total_xp, best_round, best_score FROM users ORDER BY total_xp DESC LIMIT 20'
    ).all();

    const result = top.map(u => ({
        ...u,
        level: computeLevel(u.total_xp).level
    }));
    res.json({ leaderboard: result });
});

// ── Start ──
app.listen(PORT, () => {
    console.log(`\n  Arrow Rush запущен: http://localhost:${PORT}\n`);
});
