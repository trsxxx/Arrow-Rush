/* ===== Arrow Rush — Client ===== */

// ── SVG arrow paths (proper directional arrows) ──
const ARROW_SVG = {
    up:    '<path d="M12 4l-8 9h5v7h6v-7h5z"/>',
    down:  '<path d="M12 20l8-9h-5V4h-6v7H4z"/>',
    left:  '<path d="M4 12l9 8v-5h7v-6h-7V4z"/>',
    right: '<path d="M20 12l-9-8v5H4v6h7v5z"/>'
};

const DIRS = ['up','down','left','right'];
const KEY_MAP = {
    ArrowUp:'up',ArrowDown:'down',ArrowLeft:'left',ArrowRight:'right',
    w:'up',s:'down',a:'left',d:'right',
    W:'up',S:'down',A:'left',D:'right'
};

const ARROWS_COUNT = 7;
const BASE_TIME = 6.0;
const MIN_TIME = 1.2;
const TIME_DECAY = 0.15;

const SKINS = [
    {id:'default',  name:'Стандарт',  price:0,    css:''},
    {id:'neon',     name:'Неон',      price:150,  css:'skin-neon'},
    {id:'fire',     name:'Огонь',     price:400,  css:'skin-fire'},
    {id:'ice',      name:'Лёд',       price:400,  css:'skin-ice'},
    {id:'matrix',   name:'Матрица',   price:600,  css:'skin-matrix'},
    {id:'galaxy',   name:'Галактика', price:800,  css:'skin-galaxy'},
    {id:'gold',     name:'Золото',    price:1200, css:'skin-gold'},
    {id:'blood',    name:'Кровь',     price:1500, css:'skin-blood'},
    {id:'rainbow',  name:'Радуга',    price:2500, css:'skin-rainbow'},
    {id:'phantom',  name:'Фантом',   price:1800, css:'skin-phantom'},
];

// ── Items config (client-side mirror) ──
const ITEMS_CONFIG = {
    freeze: { name: 'Заморозка', icon: '⏸️' },
    skip: { name: 'Пропуск', icon: '⏭️' },
    double_coins: { name: 'x2 Монеты', icon: '💰' },
    extra_life: { name: 'Доп. жизнь', icon: '❤️' },
    time_warp: { name: '+3 сек', icon: '⏰' },
};

// ── State ──
let token = localStorage.getItem('ar_token');
let user = null;
let game = null;
let endless = null;

// ── API helper ──
async function api(path, method='GET', body=null) {
    const opts = {method, headers:{}};
    if (token) opts.headers['Authorization'] = 'Bearer ' + token;
    if (body) { opts.headers['Content-Type'] = 'application/json'; opts.body = JSON.stringify(body); }
    const r = await fetch('/api' + path, opts);
    const data = await r.json();
    if (!r.ok) throw new Error(data.error || 'Ошибка');
    return data;
}

// ── Inject SVG gradients for skins ──
function injectGradients() {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.style.position='absolute';svg.style.width='0';svg.style.height='0';
    svg.innerHTML = `
        <defs>
            <linearGradient id="grad-fire" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#f97316"/><stop offset="50%" stop-color="#ef4444"/><stop offset="100%" stop-color="#f97316"/>
            </linearGradient>
            <linearGradient id="grad-ice" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#67e8f9"/><stop offset="50%" stop-color="#06b6d4"/><stop offset="100%" stop-color="#a5f3fc"/>
            </linearGradient>
            <linearGradient id="grad-galaxy" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#c084fc"/><stop offset="33%" stop-color="#818cf8"/><stop offset="66%" stop-color="#e879f9"/><stop offset="100%" stop-color="#c084fc"/>
            </linearGradient>
            <linearGradient id="grad-gold" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#fbbf24"/><stop offset="50%" stop-color="#f59e0b"/><stop offset="100%" stop-color="#d97706"/>
            </linearGradient>
            <linearGradient id="grad-blood" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stop-color="#7f1d1d"/><stop offset="50%" stop-color="#dc2626"/><stop offset="100%" stop-color="#f87171"/>
            </linearGradient>
            <linearGradient id="grad-rainbow" x1="0%" y1="0%" x2="100%" y2="0%">
                <stop offset="0%" stop-color="#ef4444"/><stop offset="16%" stop-color="#f97316"/>
                <stop offset="33%" stop-color="#eab308"/><stop offset="50%" stop-color="#22c55e"/>
                <stop offset="66%" stop-color="#3b82f6"/><stop offset="83%" stop-color="#8b5cf6"/>
                <stop offset="100%" stop-color="#ec4899"/>
            </linearGradient>
        </defs>`;
    document.body.prepend(svg);
}

// ── Navigation ──
function showPage(id) {
    document.querySelectorAll('.page').forEach(p => p.classList.add('hide'));
    document.getElementById('page-' + id).classList.remove('hide');
}

function navigate(page) {
    switch(page) {
        case 'menu': showPage('menu'); updateMenu(); break;
        case 'profile': showPage('profile'); updateProfile(); break;
        case 'shop': showPage('shop'); updateShop(); break;
        case 'stats': showPage('stats'); updateStats(); break;
        case 'leaderboard': showPage('leaderboard'); loadLeaderboard(); break;
        case 'upgrades': showPage('upgrades'); loadUpgrades(); break;
        case 'items': showPage('items'); loadItems(); break;
        case 'achievements': showPage('achievements'); loadAchievements(); break;
        case 'endless': showPage('endless'); break;
    }
}

// ── Auth ──
function toggleAuth(e) {
    e.preventDefault();
    document.getElementById('form-login').classList.toggle('hide');
    document.getElementById('form-reg').classList.toggle('hide');
    document.getElementById('auth-err').classList.add('hide');
}

function showErr(msg) {
    const el = document.getElementById('auth-err');
    el.textContent = msg; el.classList.remove('hide');
}

async function doLogin(e) {
    e.preventDefault();
    const username = document.getElementById('l-user').value.trim();
    const password = document.getElementById('l-pass').value;
    try {
        const d = await api('/login','POST',{username,password});
        token = d.token; user = d.user;
        localStorage.setItem('ar_token', token);
        navigate('menu');
    } catch(err) { showErr(err.message); }
    return false;
}

async function doRegister(e) {
    e.preventDefault();
    const username = document.getElementById('r-user').value.trim();
    const password = document.getElementById('r-pass').value;
    const pass2 = document.getElementById('r-pass2').value;
    if (password !== pass2) return showErr('Пароли не совпадают');
    try {
        const d = await api('/register','POST',{username,password});
        token = d.token; user = d.user;
        localStorage.setItem('ar_token', token);
        navigate('menu');
        toast('Аккаунт создан!');
    } catch(err) { showErr(err.message); }
    return false;
}

function doLogout() {
    token = null; user = null;
    localStorage.removeItem('ar_token');
    showPage('auth');
}

async function tryAutoLogin() {
    if (!token) return showPage('auth');
    try {
        const d = await api('/me');
        user = d.user;
        navigate('menu');
    } catch {
        localStorage.removeItem('ar_token');
        showPage('auth');
    }
}

// ── Level ──
function getTier(lvl) {
    if(lvl<5)return 0;if(lvl<10)return 1;if(lvl<20)return 2;if(lvl<30)return 3;
    if(lvl<40)return 4;if(lvl<55)return 5;if(lvl<70)return 6;if(lvl<80)return 7;
    if(lvl<90)return 8;if(lvl<100)return 9;return 10;
}

function lvlArrows(lvl) {
    const chars = ['▸','▹','►','▻','⯈','➤','⮞','❯','»','⟫','⟫'];
    const t = getTier(lvl);
    const n = Math.min(lvl, 20);
    let h = '';
    for (let i=0;i<n;i++) h += `<span class="la lc${t}">${chars[t]}</span>`;
    if (lvl > 20) h += `<span class="la lc${t}">+${lvl-20}</span>`;
    return h;
}

// ── Avatar helper ──
function setAv(prefix, u) {
    const l = document.getElementById(prefix+'-l');
    const i = document.getElementById(prefix+'-i');
    if (u.avatar) { l.classList.add('hide'); i.classList.remove('hide'); i.src = u.avatar; }
    else { l.classList.remove('hide'); i.classList.add('hide'); l.textContent = u.username[0].toUpperCase(); }
}

// ── Menu UI ──
function updateMenu() {
    if (!user) return;
    document.getElementById('nav-name').textContent = user.username;
    document.getElementById('nav-coins').querySelector('span').textContent = user.coins;
    setAv('nav-av', user);

    // Level pill
    const pill = document.getElementById('nav-lvl-pill');
    pill.textContent = 'LVL ' + user.level;
    pill.className = 'lvl-pill lb' + getTier(user.level);

    // XP bar
    const pct = user.level >= 100 ? 100 : (user.nextLevelXP > 0 ? user.currentXP / user.nextLevelXP * 100 : 0);
    document.getElementById('m-xp-fill').style.width = pct + '%';
    document.getElementById('m-lvl').textContent = user.level;
    document.getElementById('m-xp-text').textContent = user.level >= 100 ? 'MAX' : `${user.currentXP} / ${user.nextLevelXP} XP`;
    document.getElementById('m-lvl-arrows').innerHTML = lvlArrows(user.level);

    // Profile panel stats
    document.getElementById('pp-games').textContent = user.totalGames;
    document.getElementById('pp-best').textContent = user.bestRound;

    // Dashboard skin preview
    const skin = SKINS.find(s => s.id === user.equippedSkin) || SKINS[0];
    document.getElementById('dash-skin-name').textContent = skin.name;
    document.getElementById('dash-skin-arrows').innerHTML = DIRS.map(d =>
        `<div class="arr ${skin.css}"><svg viewBox="0 0 24 24">${ARROW_SVG[d]}</svg></div>`
    ).join('');

    // Dashboard items preview
    updateDashItems();
    updateEndlessButton();
    checkDaily();
}

// ── Profile ──
function updateProfile() {
    if (!user) return;
    setAv('p-av', user);
    document.getElementById('p-name').textContent = user.username;
    const pill = document.getElementById('p-lvl-pill');
    pill.textContent = 'LVL ' + user.level;
    pill.className = 'lvl-pill lb' + getTier(user.level);

    const pct = user.level >= 100 ? 100 : (user.nextLevelXP > 0 ? user.currentXP / user.nextLevelXP * 100 : 0);
    document.getElementById('p-xp-fill').style.width = pct + '%';
    document.getElementById('p-xp-text').textContent = user.level >= 100 ? 'MAX' : `${user.currentXP} / ${user.nextLevelXP} XP`;
    document.getElementById('p-games').textContent = user.totalGames;
    document.getElementById('p-best').textContent = user.bestRound;
    document.getElementById('p-xp').textContent = user.totalXP;
    document.getElementById('p-coins').textContent = user.coins;

    const skin = SKINS.find(s => s.id === user.equippedSkin) || SKINS[0];
    document.getElementById('p-skin-demo').innerHTML = DIRS.map(d =>
        `<div class="arr ${skin.css}"><svg viewBox="0 0 24 24">${ARROW_SVG[d]}</svg></div>`
    ).join('');
}

async function uploadAvatar(e) {
    const file = e.target.files[0];
    if (!file) return;
    if (file.size > 2*1024*1024) return toast('Макс. 2MB', true);
    const fd = new FormData();
    fd.append('avatar', file);
    try {
        const r = await fetch('/api/avatar', {method:'POST', headers:{'Authorization':'Bearer '+token}, body:fd});
        const d = await r.json();
        if (!r.ok) throw new Error(d.error);
        user.avatar = d.avatar;
        updateProfile(); updateMenu();
        toast('Аватар обновлён!');
    } catch(err) { toast(err.message, true); }
}

// ── Shop ──
function makeArrowHTML(dir, skinCss) {
    return `<div class="arr ${skinCss}"><svg viewBox="0 0 24 24">${ARROW_SVG[dir]}</svg></div>`;
}

function updateShop() {
    document.getElementById('shop-coins').querySelector('span').textContent = user.coins;
    document.getElementById('shop-grid').innerHTML = SKINS.map(skin => {
        const owned = user.ownedSkins.includes(skin.id);
        const equipped = user.equippedSkin === skin.id;
        let btn;
        if (equipped) btn = `<button class="btn-buy equipped" disabled>Активен</button>`;
        else if (owned) btn = `<button class="btn-buy owned" onclick="equipSkin('${skin.id}')">Надеть</button>`;
        else if (user.coins >= skin.price) btn = `<button class="btn-buy can-buy" onclick="buySkin('${skin.id}')">Купить</button>`;
        else btn = `<button class="btn-buy locked" disabled>Купить</button>`;

        return `<div class="shop-item">
            <div class="shop-preview">${DIRS.map(d=>makeArrowHTML(d,skin.css)).join('')}</div>
            <div class="shop-name">${skin.name}</div>
            <div class="shop-price">${skin.price===0?'Бесплатно':skin.price+' монет'}</div>
            ${btn}
        </div>`;
    }).join('');
}

async function buySkin(id) {
    try {
        const d = await api('/shop/buy','POST',{skinId:id});
        user = d.user; updateShop(); updateMenu();
        toast('Скин куплен!');
    } catch(err) { toast(err.message, true); }
}

async function equipSkin(id) {
    try {
        const d = await api('/shop/equip','POST',{skinId:id});
        user = d.user; updateShop();
        toast('Скин активирован!');
    } catch(err) { toast(err.message, true); }
}

// ── Stats ──
async function updateStats() {
    document.getElementById('s-best-round').textContent = user.bestRound;
    document.getElementById('s-best-score').textContent = user.bestScore;
    document.getElementById('s-games').textContent = user.totalGames;
    document.getElementById('s-xp').textContent = user.totalXP;

    try {
        const d = await api('/game/history');
        const el = document.getElementById('s-history');
        if (!d.history.length) { el.innerHTML = '<p class="hist-empty">Пока нет игр</p>'; return; }
        el.innerHTML = d.history.map(h =>
            `<div class="hist-row"><span class="hl">Раунд ${h.rounds} · ${h.score} очков</span><span class="hx">+${h.xp_earned} XP</span></div>`
        ).join('');
    } catch {}
}

// ── Leaderboard ──
async function loadLeaderboard() {
    try {
        const d = await api('/leaderboard');
        document.getElementById('lb-list').innerHTML = d.leaderboard.map((u,i) => {
            const posClass = i===0?'gold':i===1?'silver':i===2?'bronze':'';
            return `<div class="lb-row">
                <span class="lb-pos ${posClass}">${i+1}</span>
                <div class="av av-sm" style="width:30px;height:30px;font-size:12px">
                    ${u.avatar ? `<img src="${u.avatar}">` : `<span>${u.username[0].toUpperCase()}</span>`}
                </div>
                <div class="lb-info"><div class="lb-name">${u.username}</div><div class="lb-lvl">LVL ${u.level}</div></div>
                <div class="lb-xp">${u.total_xp} XP</div>
            </div>`;
        }).join('') || '<p class="hist-empty">Пока нет игроков</p>';
    } catch {}
}

// ── Game ──
function startGame() {
    // Copy user items for this game session
    const sessionItems = {};
    if (user && user.items) {
        for (const [k, v] of Object.entries(user.items)) {
            sessionItems[k] = v;
        }
    }
    game = {
        round: 1, score: 0, arrows: [], idx: 0,
        timeLeft: BASE_TIME, maxTime: BASE_TIME,
        interval: null, playing: false, combo: 0,
        maxCombo: 0,
        items: sessionItems,
        usedItems: {},
        doubleCoins: false,
        extraLife: false,
        frozen: false
    };
    showPage('game');
    renderGameItems();
    newRound();
}

function getUpgLevel(id) {
    return (user && user.upgrades && user.upgrades[id]) || 0;
}

function newRound() {
    game.arrows = [];
    game.idx = 0;
    game.combo = 0;
    for (let i=0;i<ARROWS_COUNT;i++) game.arrows.push(DIRS[Math.floor(Math.random()*4)]);
    // time_boost: +0.1s per level
    const timeBonus = getUpgLevel('time_boost') * 0.1;
    game.maxTime = Math.max(MIN_TIME, BASE_TIME + timeBonus - (game.round-1)*TIME_DECAY);
    game.timeLeft = game.maxTime;
    game.playing = true;

    document.getElementById('g-round').textContent = game.round;
    document.getElementById('g-score').textContent = game.score;
    document.getElementById('g-msg').textContent = 'Нажми стрелку!';
    document.getElementById('g-combo').textContent = '';
    document.getElementById('g-bar').style.width = '0%';

    renderGameArrows();
    startTimer();
}

function renderGameArrows() {
    const skin = SKINS.find(s=>s.id===user.equippedSkin)||SKINS[0];
    document.getElementById('g-arrows').innerHTML = game.arrows.map((d,i) => {
        let cls = i < game.idx ? 'ok' : i === game.idx ? 'now' : 'wait';
        return `<div class="arr ${cls} ${skin.css}" id="ga-${i}"><svg viewBox="0 0 24 24">${ARROW_SVG[d]}</svg></div>`;
    }).join('');
}

function startTimer() {
    clearInterval(game.interval);
    updateTimer();
    game.interval = setInterval(() => {
        game.timeLeft -= 0.05;
        if (game.timeLeft <= 0) { game.timeLeft = 0; clearInterval(game.interval); game.playing = false; endGame(); return; }
        updateTimer();
    }, 50);
}

function updateTimer() {
    const pct = game.timeLeft / game.maxTime;
    const circ = 2 * Math.PI * 52;
    const offset = circ * (1 - pct);
    document.getElementById('g-timer').textContent = game.timeLeft.toFixed(1);
    const ring = document.getElementById('g-ring');
    ring.style.strokeDashoffset = offset;

    const box = document.querySelector('.hud-timer-box');
    if (pct < 0.3) { ring.style.stroke = '#f43f5e'; box.classList.add('timer-danger'); }
    else if (pct < 0.6) { ring.style.stroke = '#fb923c'; box.classList.remove('timer-danger'); }
    else { ring.style.stroke = '#7c5cfc'; box.classList.remove('timer-danger'); }
}

function pressArrow(dir) {
    if (!game || !game.playing) return;
    const expected = game.arrows[game.idx];

    if (dir === expected) {
        document.getElementById('ga-'+game.idx).className = document.getElementById('ga-'+game.idx).className.replace('now','ok');
        game.idx++;
        game.combo++;
        if (game.combo > game.maxCombo) game.maxCombo = game.combo;
        const comboMultiplier = 1 + (getUpgLevel('combo_master') * 5 / 100);
        const comboBonus = Math.floor(game.combo * 3 * comboMultiplier);
        game.score += 10 + game.round * 2 + comboBonus;
        document.getElementById('g-score').textContent = game.score;
        document.getElementById('g-bar').style.width = (game.idx/ARROWS_COUNT*100)+'%';
        if (game.combo >= 3) document.getElementById('g-combo').textContent = game.combo + 'x COMBO';

        if (game.idx >= ARROWS_COUNT) {
            clearInterval(game.interval);
            game.playing = false;
            const bonus = Math.floor(game.timeLeft * 15);
            game.score += bonus;
            document.getElementById('g-msg').textContent = `Раунд пройден! +${bonus} бонус`;
            document.getElementById('g-score').textContent = game.score;
            game.round++;
            setTimeout(newRound, 700);
        } else {
            renderGameArrows();
        }
    } else {
        // Wrong — check extra_life item first
        if (game.extraLife) {
            game.extraLife = false;
            document.getElementById('g-msg').textContent = '❤️ Доп. жизнь спасла!';
            renderGameItems();
            return;
        }

        // Check shield upgrade
        const shieldChance = getUpgLevel('shield') * 2; // +2% per level
        if (shieldChance > 0 && Math.random() * 100 < shieldChance) {
            // Shield activated! Ignore the mistake
            document.getElementById('g-msg').textContent = '🛡️ Щит сработал!';
            return;
        }

        const el = document.getElementById('ga-'+game.idx);
        el.className = el.className.replace('now','bad');
        game.combo = 0;
        document.getElementById('g-combo').textContent = '';

        // Check soft_fail: chance to go back only 3 instead of restart
        const softChance = getUpgLevel('soft_fail') * 3; // +3% per level
        const useSoftFail = softChance > 0 && Math.random() * 100 < softChance;

        if (useSoftFail && game.idx > 0) {
            const goBack = Math.max(0, game.idx - 3);
            document.getElementById('g-msg').textContent = `↩️ Мягкий провал! -3 стрелки`;
            setTimeout(() => {
                game.idx = goBack;
                document.getElementById('g-bar').style.width = (game.idx/ARROWS_COUNT*100)+'%';
                if (game.playing) {
                    document.getElementById('g-msg').textContent = 'Продолжай!';
                    renderGameArrows();
                }
            }, 400);
        } else {
            document.getElementById('g-msg').textContent = 'Ошибка! Заново!';
            setTimeout(() => {
                game.idx = 0;
                document.getElementById('g-bar').style.width = '0%';
                if (game.playing) {
                    document.getElementById('g-msg').textContent = 'Нажми стрелку!';
                    renderGameArrows();
                }
            }, 400);
        }
    }
}

async function endGame() {
    const rounds = game.round - 1;
    const score = game.score;
    clearInterval(game.interval);

    try {
        const d = await api('/game/finish','POST',{rounds, score, doubleCoins: game.doubleCoins, maxCombo: game.maxCombo});
        const oldLvl = user.level;
        user = d.user;

        showPage('gameover');
        document.getElementById('go-rounds').textContent = rounds;
        document.getElementById('go-score').textContent = score;
        document.getElementById('go-xp').textContent = '+' + d.xpEarned + ' XP';
        document.getElementById('go-coins').textContent = '+' + d.coinsEarned;

        if (user.level > oldLvl) {
            document.getElementById('go-levelup').classList.remove('hide');
            document.getElementById('go-newlvl').textContent = user.level;
        } else {
            document.getElementById('go-levelup').classList.add('hide');
        }

        document.getElementById('go-title').textContent =
            rounds >= 10 ? 'Невероятно!' : rounds >= 5 ? 'Отлично!' : 'Игра окончена';

        // Show achievement notifications
        if (d.newAchievements && d.newAchievements.length > 0) {
            setTimeout(() => {
                for (const achId of d.newAchievements) {
                    toast('Достижение разблокировано!');
                }
            }, 800);
        }
    } catch(err) { toast(err.message, true); navigate('menu'); }
}

// ── Upgrades ──
const UPG_ICONS = {
    shield: '🛡️', clock: '⏱️', coins: '🧲', star: '⭐', rewind: '↩️', fire: '🔥'
};

async function loadUpgrades() {
    document.getElementById('upg-coins').querySelector('span').textContent = user.coins;
    try {
        const d = await api('/upgrades');
        document.getElementById('upg-list').innerHTML = d.upgrades.map(u => {
            const pct = u.currentLevel / u.maxLevel * 100;
            const isMax = u.currentLevel >= u.maxLevel;
            const canBuy = !isMax && d.coins >= u.cost;

            let btnClass, btnText;
            if (isMax) { btnClass = 'maxed'; btnText = 'МАКС'; }
            else if (canBuy) { btnClass = 'can-buy'; btnText = `Улучшить<span class="btn-upg-cost">${u.cost} монет</span>`; }
            else { btnClass = 'locked'; btnText = `${u.cost} монет`; }

            const gradColors = {
                shield: '#6366f1', clock: '#0891b2', coins: '#d97706',
                star: '#7c3aed', rewind: '#059669', fire: '#e11d48'
            };

            return `<div class="upg-card">
                <div class="upg-icon upg-icon-${u.icon}">${UPG_ICONS[u.icon]}</div>
                <div class="upg-info">
                    <div class="upg-name">${u.name}</div>
                    <div class="upg-desc">${u.desc}</div>
                    <div class="upg-stats">
                        <span class="upg-lvl">LVL ${u.currentLevel}/${u.maxLevel}</span>
                        <span class="upg-bonus">+${u.currentBonus}${u.unit}</span>
                        ${u.nextBonus !== null ? `<span class="upg-next">→ +${u.nextBonus}${u.unit}</span>` : ''}
                    </div>
                    <div class="upg-bar"><div class="upg-bar-fill" style="width:${pct}%;background:${gradColors[u.icon]}"></div></div>
                </div>
                <div class="upg-action">
                    <button class="btn-upg ${btnClass}" ${canBuy ? `onclick="buyUpgrade('${u.id}')"` : isMax ? 'disabled' : 'disabled'}>${btnText}</button>
                </div>
            </div>`;
        }).join('');
    } catch(err) { toast(err.message, true); }
}

async function buyUpgrade(id) {
    try {
        const d = await api('/upgrades/buy','POST',{upgradeId:id});
        user = d.user;
        loadUpgrades();
        updateMenu();
        toast('Улучшение прокачано!');
    } catch(err) { toast(err.message, true); }
}

// ── Keyboard ──
document.addEventListener('keydown', e => {
    // Don't capture keys when typing in inputs
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

    const dir = KEY_MAP[e.key];
    if (dir) {
        e.preventDefault();
        if (endless && endless.playing) pressArrowEndless(dir);
        else pressArrow(dir);
    }
    if (e.key === 'Escape') {
        if (game && game.playing) { clearInterval(game.interval); game.playing = false; navigate('menu'); }
        if (endless && endless.playing) { clearInterval(endless.interval); endless.playing = false; navigate('menu'); }
    }
});

// ── Touch (swipe) ──
let tx=0, ty=0;
document.addEventListener('touchstart', e => { tx=e.touches[0].clientX; ty=e.touches[0].clientY; }, {passive:true});
document.addEventListener('touchend', e => {
    const dx=e.changedTouches[0].clientX-tx, dy=e.changedTouches[0].clientY-ty;
    if (Math.max(Math.abs(dx),Math.abs(dy))<30) return;
    const swipeDir = Math.abs(dx)>Math.abs(dy) ? (dx>0?'right':'left') : (dy>0?'down':'up');
    if (endless && endless.playing) pressArrowEndless(swipeDir);
    else pressArrow(swipeDir);
}, {passive:true});

// ── Toast ──
function toast(msg, err=false) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.className = 'toast show' + (err?' err':'');
    setTimeout(()=>{ el.className='toast hide'; }, 2200);
}

// ── Dashboard Items Preview ──
function updateDashItems() {
    const el = document.getElementById('dash-items');
    if (!user || !user.items || Object.keys(user.items).length === 0) {
        el.innerHTML = '<span style="font-size:12px;color:var(--t3)">Нет предметов</span>';
        return;
    }
    el.innerHTML = Object.entries(user.items).map(([id, qty]) => {
        const cfg = ITEMS_CONFIG[id];
        if (!cfg || qty <= 0) return '';
        return `<div class="dash-item-pill"><span class="dip-icon">${cfg.icon}</span><span class="dip-qty">x${qty}</span></div>`;
    }).join('');
}

// ── Daily Reward ──
async function checkDaily() {
    const banner = document.getElementById('daily-banner');
    banner.classList.add('hide');
    try {
        const d = await api('/daily/check');
        if (!d.claimed) banner.classList.remove('hide');
    } catch {}
}

async function claimDaily() {
    try {
        const d = await api('/daily','POST');
        if (d.already) {
            toast('Награда уже получена сегодня!', true);
            document.getElementById('daily-banner').classList.add('hide');
            return;
        }
        user = d.user;
        toast('Получено ' + d.coins + ' монет!');
        document.getElementById('daily-banner').classList.add('hide');
        updateMenu();
    } catch(err) { toast(err.message, true); }
}

// ── Items Shop ──
async function loadItems() {
    document.getElementById('items-coins').querySelector('span').textContent = user.coins;
    try {
        const d = await api('/items');
        document.getElementById('items-grid').innerHTML = d.items.map(item => {
            const canBuy = d.coins >= item.price;
            return `<div class="item-card">
                <div class="item-icon">${item.icon}</div>
                <div class="item-name">${item.name}</div>
                <div class="item-desc">${item.desc}</div>
                <div class="item-price">${item.price} монет</div>
                <div class="item-qty">Имеется: ${item.quantity}</div>
                <div class="item-buy-row">
                    <button class="btn-sm${canBuy?'':' locked'}" onclick="buyItem('${item.id}',1)" ${canBuy?'':'disabled'}>x1</button>
                    <button class="btn-sm${d.coins >= item.price*3?'':' locked'}" onclick="buyItem('${item.id}',3)" ${d.coins >= item.price*3?'':'disabled'}>x3</button>
                    <button class="btn-sm${d.coins >= item.price*5?'':' locked'}" onclick="buyItem('${item.id}',5)" ${d.coins >= item.price*5?'':'disabled'}>x5</button>
                </div>
            </div>`;
        }).join('');
    } catch(err) { toast(err.message, true); }
}

async function buyItem(id, qty) {
    try {
        const d = await api('/items/buy','POST',{itemId:id, quantity:qty});
        user = d.user;
        loadItems();
        toast('Предмет куплен!');
    } catch(err) { toast(err.message, true); }
}

// ── Game Items Bar ──
function renderGameItems() {
    if (!game) return;
    const bar = document.getElementById('g-items-bar');
    const entries = Object.entries(game.items).filter(([_, q]) => q > 0);
    if (entries.length === 0) { bar.innerHTML = ''; return; }
    bar.innerHTML = entries.map(([id, qty]) => {
        const cfg = ITEMS_CONFIG[id];
        if (!cfg) return '';
        const used = game.usedItems[id];
        return `<div class="item-slot${used?' used':''}" onclick="useGameItem('${id}')">
            <span class="is-icon">${cfg.icon}</span>
            <span class="is-qty">x${qty}</span>
            <span class="is-name">${cfg.name}</span>
        </div>`;
    }).join('');
}

async function useGameItem(id) {
    if (!game || !game.playing) return;
    if (!game.items[id] || game.items[id] <= 0) return;

    // Some items can only be used once per game
    if (id === 'double_coins' && game.doubleCoins) return;

    // Decrement locally
    game.items[id]--;

    // Notify server
    try { api('/items/use','POST',{itemId:id}); } catch(e) {}

    // Update user items locally
    if (user.items[id]) user.items[id]--;

    switch(id) {
        case 'freeze':
            if (game.frozen) return;
            game.frozen = true;
            clearInterval(game.interval);
            document.getElementById('g-msg').textContent = '⏸️ Таймер остановлен!';
            setTimeout(() => {
                game.frozen = false;
                if (game.playing) {
                    document.getElementById('g-msg').textContent = 'Продолжай!';
                    startTimer();
                }
            }, 2000);
            break;
        case 'skip':
            if (game.idx < game.arrows.length) {
                document.getElementById('ga-'+game.idx).className = document.getElementById('ga-'+game.idx).className.replace('now','ok');
                game.idx++;
                game.score += 5;
                document.getElementById('g-score').textContent = game.score;
                document.getElementById('g-bar').style.width = (game.idx/ARROWS_COUNT*100)+'%';
                if (game.idx >= ARROWS_COUNT) {
                    clearInterval(game.interval);
                    game.playing = false;
                    const bonus = Math.floor(game.timeLeft * 15);
                    game.score += bonus;
                    document.getElementById('g-msg').textContent = `Раунд пройден! +${bonus} бонус`;
                    document.getElementById('g-score').textContent = game.score;
                    game.round++;
                    setTimeout(newRound, 700);
                } else {
                    renderGameArrows();
                }
            }
            break;
        case 'double_coins':
            game.doubleCoins = true;
            document.getElementById('g-msg').textContent = '💰 x2 монеты активированы!';
            break;
        case 'extra_life':
            game.extraLife = true;
            document.getElementById('g-msg').textContent = '❤️ Доп. жизнь активирована!';
            break;
        case 'time_warp':
            game.timeLeft = Math.min(game.timeLeft + 3, game.maxTime + 3);
            updateTimer();
            document.getElementById('g-msg').textContent = '⏰ +3 секунды!';
            break;
    }
    renderGameItems();
}

// ── Achievements ──
async function loadAchievements() {
    try {
        const d = await api('/achievements');
        document.getElementById('ach-grid').innerHTML = d.achievements.map(ach => {
            const cls = ach.unlocked ? 'unlocked' : 'locked';
            return `<div class="ach-card ${cls}">
                <div class="ach-icon">${ach.icon}</div>
                <div class="ach-info">
                    <div class="ach-name">${ach.name}</div>
                    <div class="ach-desc">${ach.desc}</div>
                    <div class="ach-reward">+${ach.reward} монет</div>
                </div>
                ${ach.unlocked ? '<span class="ach-check">&#10003;</span>' : ''}
            </div>`;
        }).join('');
    } catch(err) { toast(err.message, true); }
}

// ── Endless Mode ──
function startEndless() {
    if (!user || user.level < 10) { toast('Доступно с 10 уровня!', true); return; }
    endless = {
        arrows: 0, score: 0, combo: 0, maxCombo: 0,
        timeLeft: 5.0, maxTime: 5.0,
        currentDir: null, playing: false, interval: null
    };
    showPage('endless');
    document.getElementById('e-arrows').textContent = '0';
    document.getElementById('e-score').textContent = '0';
    document.getElementById('e-combo').textContent = '';
    document.getElementById('e-msg').textContent = 'Нажми стрелку!';
    endless.playing = true;
    endlessNextArrow();
    startEndlessTimer();
}

function endlessNextArrow() {
    endless.currentDir = DIRS[Math.floor(Math.random() * 4)];
    const skin = SKINS.find(s => s.id === user.equippedSkin) || SKINS[0];
    document.getElementById('e-arrow').innerHTML =
        `<div class="arr endless-arr now ${skin.css}"><svg viewBox="0 0 24 24">${ARROW_SVG[endless.currentDir]}</svg></div>`;
}

function startEndlessTimer() {
    clearInterval(endless.interval);
    updateEndlessTimer();
    endless.interval = setInterval(() => {
        endless.timeLeft -= 0.05;
        if (endless.timeLeft <= 0) {
            endless.timeLeft = 0;
            clearInterval(endless.interval);
            endless.playing = false;
            endEndless();
            return;
        }
        updateEndlessTimer();
    }, 50);
}

function updateEndlessTimer() {
    const pct = endless.timeLeft / endless.maxTime;
    const circ = 2 * Math.PI * 52;
    const offset = circ * (1 - pct);
    document.getElementById('e-timer').textContent = endless.timeLeft.toFixed(1);
    const ring = document.getElementById('e-ring');
    ring.style.strokeDashoffset = offset;
    if (pct < 0.3) ring.style.stroke = '#f43f5e';
    else if (pct < 0.6) ring.style.stroke = '#fb923c';
    else ring.style.stroke = '#7c5cfc';
}

function pressArrowEndless(dir) {
    if (!endless || !endless.playing) return;
    if (dir === endless.currentDir) {
        endless.arrows++;
        endless.combo++;
        if (endless.combo > endless.maxCombo) endless.maxCombo = endless.combo;
        const comboMult = 1 + Math.floor(endless.combo / 5) * 0.5;
        endless.score += Math.floor(10 * comboMult);
        endless.timeLeft = Math.min(endless.timeLeft + 0.3, endless.maxTime);
        document.getElementById('e-arrows').textContent = endless.arrows;
        document.getElementById('e-score').textContent = endless.score;
        if (endless.combo >= 3) document.getElementById('e-combo').textContent = endless.combo + 'x COMBO';
        document.getElementById('e-msg').textContent = '';
        // Flash green
        const el = document.querySelector('.endless-arr');
        if (el) { el.classList.add('ok'); setTimeout(() => el.classList.remove('ok'), 150); }
        endlessNextArrow();
    } else {
        endless.timeLeft = Math.max(0, endless.timeLeft - 1);
        endless.combo = 0;
        document.getElementById('e-combo').textContent = '';
        document.getElementById('e-msg').textContent = 'Ошибка! -1 сек';
        updateEndlessTimer();
        // Flash red
        const el = document.querySelector('.endless-arr');
        if (el) { el.classList.add('bad'); setTimeout(() => el.classList.remove('bad'), 300); }
        if (endless.timeLeft <= 0) {
            clearInterval(endless.interval);
            endless.playing = false;
            endEndless();
        }
    }
}

async function endEndless() {
    clearInterval(endless.interval);
    try {
        const d = await api('/game/finish-endless', 'POST', {
            arrows: endless.arrows, score: endless.score, maxCombo: endless.maxCombo
        });
        const oldLvl = user.level;
        user = d.user;
        showPage('gameover');
        document.getElementById('go-rounds').textContent = endless.arrows + ' стрелок';
        document.getElementById('go-score').textContent = endless.score;
        document.getElementById('go-xp').textContent = '+' + d.xpEarned + ' XP';
        document.getElementById('go-coins').textContent = '+' + d.coinsEarned;
        document.getElementById('go-title').textContent =
            endless.arrows >= 50 ? 'Невероятно!' : endless.arrows >= 20 ? 'Отлично!' : 'Игра окончена';
        if (user.level > oldLvl) {
            document.getElementById('go-levelup').classList.remove('hide');
            document.getElementById('go-newlvl').textContent = user.level;
        } else {
            document.getElementById('go-levelup').classList.add('hide');
        }
    } catch (err) { toast(err.message, true); navigate('menu'); }
    endless = null;
}

function updateEndlessButton() {
    const btn = document.getElementById('btn-endless');
    const lock = document.getElementById('endless-lock');
    if (!user || user.level < 10) {
        btn.classList.add('endless-locked');
        lock.classList.remove('hide');
    } else {
        btn.classList.remove('endless-locked');
        lock.classList.add('hide');
    }
}

// ── Init ──
document.addEventListener('DOMContentLoaded', () => {
    injectGradients();
    tryAutoLogin();
});
