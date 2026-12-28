const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const axios = require('axios');

// ═══════════════════════════════════════════════
// 🗂️ المسارات
// ═══════════════════════════════════════════════
const DB_DIR = path.join(__dirname, '..', '..', 'Heba_DB');
const HOUSES_DB = path.join(DB_DIR, 'houses.json');
const CACHE_DIR = path.join(DB_DIR, 'houses_cache');
fs.mkdirSync(CACHE_DIR, { recursive: true });

// ═══════════════════════════════════════════════
// 📊 المستويات (7 مستويات)
// ═══════════════════════════════════════════════
const LEVELS = {
    1: { name: "كوخ خشبي صغير", englishName: "tiny wooden hut", size: "tiny", price: 0, value: 0, prompt: "a very small simple wooden hut with one door and one small window, minimal and basic" },
    2: { name: "منزل خشبي مع نوافذ", englishName: "wooden house with windows", size: "small", price: 500, value: 500, prompt: "a small cozy wooden cabin with a pitched roof, several windows with shutters, a wooden door, small porch" },
    3: { name: "منزل حجري مع حديقة", englishName: "stone house with garden", size: "medium", price: 1500, value: 2000, prompt: "a medium stone house built from cobblestone and wooden beams, a small garden of flowers, wooden fence, a stone path leading to the wooden door, a small chimney with smoke" },
    4: { name: "فيلا من طابقين", englishName: "two-story villa", size: "large", price: 3000, value: 5000, prompt: "a large two-story villa with balanced architecture, multiple windows on both floors, a balcony, a tiled roof, front yard with paved path and bushes" },
    5: { name: "قصر صغير مع سور", englishName: "small palace with wall", size: "very large", price: 6000, value: 11000, prompt: "a small elegant palace with decorative stone walls and a perimeter wall surrounding it, a grand wooden gate entrance, small decorative towers on corners, a spacious courtyard with lanterns and a small fountain" },
    6: { name: "قصر ملكي مع أبراج وحدائق", englishName: "royal palace with towers and gardens", size: "huge", price: 12000, value: 23000, prompt: "a majestic royal palace with multiple tall towers topped with roofs, grand staircases, large ornate windows, a lush garden with flowers and decorative trees, a stone wall enclosure with a magnificent gate, royal banners on the walls" },
    7: { name: "قصر أسطوري ضخم", englishName: "mythical grand palace", size: "massive", price: 25000, value: 48000, prompt: "a monumental mythical grand palace with many towers of different heights, intricate stone and marble architecture, golden and emerald decorative details, vast surrounding gardens with rare trees and flowers, a large stone bridge leading to the entrance, glowing lanterns, a small lake with reflections, magical fantasy vibe" }
};

const STYLES = {
    medieval: { name: "قرون وسطى", prompt: "medieval European castle style", price: 0 },
    royal:    { name: "ملكي فاخر", prompt: "royal ornate palace style with golden accents", price: 800 },
    modern:   { name: "عصري", prompt: "modern contemporary clean architectural style", price: 600 },
    fantasy:  { name: "خيالي", prompt: "magical fantasy style with glowing elements and mystical touches", price: 1200 }
};

const WALL_TYPES = {
    wood:   { name: "خشب", prompt: "wooden plank walls", price: 0 },
    stone:  { name: "حجر", prompt: "cobblestone walls", price: 300 },
    brick:  { name: "طوب", prompt: "red brick walls", price: 400 },
    marble: { name: "رخام", prompt: "polished marble walls", price: 1000 }
};

const COLORS = {
    brown:      { name: "بني", prompt: "warm brown", price: 0 },
    dark_brown: { name: "بني داكن", prompt: "dark brown", price: 100 },
    red:        { name: "أحمر", prompt: "deep red", price: 200 },
    blue:       { name: "أزرق", prompt: "royal blue", price: 200 },
    green:      { name: "أخضر", prompt: "emerald green", price: 200 },
    yellow:     { name: "أصفر ذهبي", prompt: "golden yellow", price: 250 },
    white:      { name: "أبيض", prompt: "pure white", price: 150 },
    black:      { name: "أسود", prompt: "obsidian black", price: 300 },
    purple:     { name: "بنفسجي", prompt: "royal purple", price: 350 },
    orange:     { name: "برتقالي", prompt: "bright orange", price: 200 }
};

const DECORATIONS = {
    garden:    { name: "حديقة وأشجار", prompt: "lush green garden with trees and colorful flowers", price: 300 },
    pool:      { name: "مسبح", prompt: "a crystal clear swimming pool with stone border", price: 500 },
    fountain:  { name: "نافورة", prompt: "an ornate stone water fountain", price: 400 },
    wall:      { name: "سور وبوابة ملكية", prompt: "a stone perimeter wall with a royal gate", price: 700 },
    waterfall: { name: "شلالات", prompt: "beautiful waterfalls cascading down rocks", price: 1000 },
    towers:    { name: "أبراج إضافية", prompt: "tall additional defensive towers", price: 800 },
    lights:    { name: "إضاءة وفوانيس", prompt: "warm glowing lanterns and string lights around the property", price: 250 },
    flags:     { name: "أعلام وزينة", prompt: "royal flags and decorative banners hanging on the walls", price: 200 },
    statues:   { name: "تماثيل", prompt: "elegant stone statues flanking the entrance", price: 600 },
    stables:   { name: "إسطبل خيول", prompt: "a medieval stable with horses outside the house", price: 550 },
    bridge:    { name: "جسر حجري", prompt: "a stone arch bridge leading to the house", price: 450 },
    dock:      { name: "رصيف مائي", prompt: "a wooden dock beside a small lake with a boat", price: 350 }
};

// ═══════════════════════════════════════════════
// 💾 قاعدة البيانات
// ═══════════════════════════════════════════════
function loadDB() {
    try { return JSON.parse(fs.readFileSync(HOUSES_DB, 'utf8')); }
    catch (e) { return {}; }
}

function saveDB(db) {
    fs.mkdirSync(DB_DIR, { recursive: true });
    fs.writeFileSync(HOUSES_DB, JSON.stringify(db, null, 2));
}

function getUserHouse(db, uid, isDev = false) {
    if (!db[uid]) {
        db[uid] = {
            level: 1,
            decorations: [],
            style: "medieval",
            wallType: "wood",
            wallColor: "brown",
            roofColor: "dark_brown",
            createdAt: Date.now()
        };
    }
    if (isDev) {
        db[uid].level = 7;
        db[uid].decorations = Object.keys(DECORATIONS);
        db[uid].style = "fantasy";
        db[uid].wallType = "marble";
        db[uid].wallColor = "white";
        db[uid].roofColor = "green";
        db[uid].isDev = true;
    }
    return db[uid];
}

// ═══════════════════════════════════════════════
// 🎨 بناء البرومبت
// ═══════════════════════════════════════════════
function buildPrompt(house) {
    const level = LEVELS[house.level] || LEVELS[1];
    const style = STYLES[house.style] || STYLES.medieval;
    const wallType = WALL_TYPES[house.wallType] || WALL_TYPES.wood;
    const wallColor = COLORS[house.wallColor] || COLORS.brown;
    const roofColor = COLORS[house.roofColor] || COLORS.dark_brown;
    const decorations = (house.decorations || []).map(d => DECORATIONS[d]?.prompt).filter(Boolean).join(", ");

    return `Create a highly detailed Minecraft cinematic architectural render of a player-owned house. The current house level is ${house.level} (${level.englishName}). House size: ${level.size}. Architectural style: ${style.prompt}. Wall material: ${wallType.prompt}. Wall color: ${wallColor.prompt}. Roof color: ${roofColor.prompt}. Purchased outdoor decorations: ${decorations || "none"}. ${level.prompt}. The building must accurately represent the player's current level and purchased upgrades. Low-level houses must remain small and simple, while high-level houses can become luxurious castles and royal estates. Show the entire building from an elevated three-quarter perspective, with realistic Minecraft block textures, beautiful landscaping, cinematic lighting, volumetric sunlight, realistic shadows, detailed architecture, and a high-quality 16:9 composition. No text, no watermark, no interface elements.`;
}

function buildDevPrompt() {
    return `Create an ultra-detailed cinematic Minecraft render of a massive royal kingdom. At the center: a colossal multi-story royal palace with tall towers topped with emerald green domes. Huge cascading waterfalls flow down rocky cliffs into an internal lake that reflects the palace. Ornate stone bridges connect different sections. The entire kingdom is surrounded by a vast garden full of rare trees and colorful flowers. A magical fantasy airship floats in the sky above. Golden sunset lighting with warm tones. Extremely luxurious architectural details: golden ornaments, polished marble and carved stone, royal banners, lanterns. Beautiful composition from an elevated three-quarter perspective. 16:9, no text, no watermark, no interface.`;
}

// ═══════════════════════════════════════════════
// 🖼️ توليد الصورة
// ═══════════════════════════════════════════════
async function generatePollinations(prompt, seed) {
    const width = parseInt(process.env.HOUSE_IMAGE_WIDTH) || 1280;
    const height = parseInt(process.env.HOUSE_IMAGE_HEIGHT) || 720;
    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(prompt)}?width=${width}&height=${height}&model=flux&nologo=true&enhance=true&seed=${seed}&private=true`;

    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 120000,
        maxContentLength: 15 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    return Buffer.from(res.data);
}

async function generateTogether(prompt, seed) {
    if (!process.env.HOUSE_API_KEY) throw new Error('HOUSE_API_KEY مفقود');
    const res = await axios.post('https://api.together.xyz/v1/images/generations', {
        model: "black-forest-labs/FLUX.1-schnell-Free",
        prompt: prompt,
        width: parseInt(process.env.HOUSE_IMAGE_WIDTH) || 1280,
        height: parseInt(process.env.HOUSE_IMAGE_HEIGHT) || 720,
        steps: 4, n: 1, seed: seed
    }, {
        headers: { 'Authorization': `Bearer ${process.env.HOUSE_API_KEY}`, 'Content-Type': 'application/json' },
        timeout: 60000
    });
    const imageUrl = res.data?.data?.[0]?.url;
    if (!imageUrl) throw new Error('Together لم يُرجع رابط صورة');
    const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 30000 });
    return Buffer.from(imgRes.data);
}

async function generateImage(prompt, seed) {
    const provider = (process.env.HOUSE_API_PROVIDER || 'pollinations').toLowerCase();
    if (provider === 'together' && process.env.HOUSE_API_KEY) {
        try { return await generateTogether(prompt, seed); }
        catch (e) { console.log('[منزل] Together فشل، تحويل لـ Pollinations:', e.message); }
    }
    return await generatePollinations(prompt, seed);
}

// ═══════════════════════════════════════════════
// 🗂️ الكاش
// ═══════════════════════════════════════════════
function hashOf(str) {
    return crypto.createHash('md5').update(str).digest('hex').substring(0, 16);
}

function getCached(uid, hash) {
    const file = path.join(CACHE_DIR, `${uid}_${hash}.jpg`);
    if (fs.existsSync(file)) {
        const buf = fs.readFileSync(file);
        if (buf.length > 1000) return buf;
    }
    return null;
}

function saveCached(uid, hash, buffer) {
    try {
        const files = fs.readdirSync(CACHE_DIR).filter(f => f.startsWith(`${uid}_`));
        files.forEach(f => { try { fs.unlinkSync(path.join(CACHE_DIR, f)); } catch (e) {} });
    } catch (e) {}
    fs.writeFileSync(path.join(CACHE_DIR, `${uid}_${hash}.jpg`), buffer);
}

// ═══════════════════════════════════════════════
// 🏠 توليد/جلب صورة المنزل
// ═══════════════════════════════════════════════
async function getHouseImage(uid, house, isDev = false) {
    // 1) منزل المطور: صورة مرجعية إن وُجدت
    if (isDev && process.env.DEV_HOUSE_IMAGE_URL) {
        try {
            const hash = hashOf('DEV');
            const cached = getCached('DEV', hash);
            if (cached) return { buffer: cached, cached: true };

            const res = await axios.get(process.env.DEV_HOUSE_IMAGE_URL, { responseType: 'arraybuffer', timeout: 30000 });
            const buffer = Buffer.from(res.data);
            if (buffer.length > 1000) {
                saveCached('DEV', hash, buffer);
                return { buffer, cached: false };
            }
        } catch (e) { console.log('[منزل] فشل صورة المطور:', e.message); }
    }

    // 2) برومبت + كاش
    const prompt = isDev ? buildDevPrompt() : buildPrompt(house);
    const seed = parseInt(hashOf(uid + ":" + prompt), 16) % 2147483647;
    const hash = hashOf(prompt);

    const cached = getCached(isDev ? 'DEV' : uid, hash);
    if (cached) return { buffer: cached, cached: true };

    console.log(`[منزل] توليد صورة لـ ${uid} (level ${house.level})...`);
    const buffer = await generateImage(prompt, seed);
    if (!buffer || buffer.length < 1000) throw new Error('الصورة فارغة');
    saveCached(isDev ? 'DEV' : uid, hash, buffer);
    return { buffer, cached: false };
}

// ═══════════════════════════════════════════════
// 💰 النقاط
// ═══════════════════════════════════════════════
function getPoints(states, uid) {
    if (!states) return 0;
    try { return Number(states.getData(uid)?.points) || 0; }
    catch (e) { return 0; }
}

function spendPoints(states, uid, amount) {
    if (!states || amount <= 0) return false;
    for (const m of ['spendPoints', 'removePoints', 'deductPoints']) {
        if (typeof states[m] === 'function') {
            try { return states[m](uid, amount) !== false; } catch (e) {}
        }
    }
    try {
        const d = states.getData(uid);
        if (!d) return false;
        if ((Number(d.points) || 0) < amount) return false;
        d.points = (Number(d.points) || 0) - amount;
        for (const m of ['setData', 'updateData', 'saveData', 'set']) {
            if (typeof states[m] === 'function') { states[m](uid, d); break; }
        }
        for (const m of ['save', 'saveAll', 'flush']) {
            if (typeof states[m] === 'function') { states[m](); break; }
        }
        return true;
    } catch (e) { return false; }
}

function addPoints(states, uid, amount) {
    if (!states || amount <= 0) return false;
    for (const m of ['addPoints', 'addBalance', 'addMoney']) {
        if (typeof states[m] === 'function') {
            try { states[m](uid, amount); return true; } catch (e) {}
        }
    }
    try {
        const d = states.getData(uid);
        d.points = (Number(d.points) || 0) + amount;
        for (const m of ['setData', 'updateData', 'saveData', 'set']) {
            if (typeof states[m] === 'function') { states[m](uid, d); break; }
        }
        for (const m of ['save', 'saveAll', 'flush']) {
            if (typeof states[m] === 'function') { states[m](); break; }
        }
        return true;
    } catch (e) { return false; }
}

// ═══════════════════════════════════════════════
// 🧮 مساعدات
// ═══════════════════════════════════════════════
const fmt = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');

function getHouseValue(house) {
    let total = LEVELS[house.level]?.value || 0;
    if (house.style && STYLES[house.style]) total += STYLES[house.style].price;
    if (house.wallType && WALL_TYPES[house.wallType]) total += WALL_TYPES[house.wallType].price;
    for (const d of house.decorations || []) {
        if (DECORATIONS[d]) total += DECORATIONS[d].price;
    }
    if (house.wallColor && COLORS[house.wallColor]) total += COLORS[house.wallColor].price;
    if (house.roofColor && COLORS[house.roofColor]) total += COLORS[house.roofColor].price;
    return total;
}

function getDecorationList(house) {
    if (!house.decorations || !house.decorations.length) return "لا يوجد";
    return house.decorations.map(d => DECORATIONS[d]?.name || d).join("، ");
}

// ═══════════════════════════════════════════════
// 🎮 عمليات المنزل
// ═══════════════════════════════════════════════
function upgradeHouse(db, uid, states) {
    const house = getUserHouse(db, uid);
    if (house.level >= 7) return { ok: false, msg: "🏰 منزلك في أقصى مستوى!" };

    const nextLevel = house.level + 1;
    const nextPrice = LEVELS[nextLevel].price;
    const balance = getPoints(states, uid);

    if (balance < nextPrice) {
        return { ok: false, msg: `❌ نقاطك غير كافية!\n💰 تحتاج: ${fmt(nextPrice - balance)}\n💳 رصيدك: ${fmt(balance)}\n🏰 السعر: ${fmt(nextPrice)}` };
    }

    if (!spendPoints(states, uid, nextPrice)) return { ok: false, msg: "❌ فشل الخصم." };

    const oldLevel = house.level;
    house.level = nextLevel;
    try { saveDB(db); }
    catch (e) {
        house.level = oldLevel;
        addPoints(states, uid, nextPrice);
        return { ok: false, msg: "❌ فشل الحفظ، استرددت نقاطك." };
    }

    return { ok: true, msg: `🎉 **تم تطوير منزلك!**\n\n🏰 المستوى: ${nextLevel}/7\n🏠 النوع: ${LEVELS[nextLevel].name}\n💰 التكلفة: -${fmt(nextPrice)}\n\n✨ اكتب «.منزلي»!` };
}

function buyDecoration(db, uid, states, key) {
    const house = getUserHouse(db, uid);
    const deco = DECORATIONS[key];
    if (!deco) return { ok: false, msg: "❌ إضافة غير معروفة." };
    if (house.decorations.includes(key)) return { ok: false, msg: "✅ تمتلكها بالفعل!" };

    const balance = getPoints(states, uid);
    if (balance < deco.price) return { ok: false, msg: `❌ تحتاج ${fmt(deco.price - balance)} نقطة` };
    if (!spendPoints(states, uid, deco.price)) return { ok: false, msg: "❌ فشل الخصم." };

    house.decorations.push(key);
    try { saveDB(db); }
    catch (e) {
        house.decorations.pop();
        addPoints(states, uid, deco.price);
        return { ok: false, msg: "❌ فشل الحفظ." };
    }

    return { ok: true, msg: `✅ أُضيفت «${deco.name}»!\n💰 -${fmt(deco.price)}\n✨ اكتب «.منزلي»!` };
}

function changeStyle(db, uid, states, key) {
    const house = getUserHouse(db, uid);
    const style = STYLES[key];
    if (!style) return { ok: false, msg: "❌ تصميم غير معروف." };
    if (house.style === key) return { ok: false, msg: "✅ هذا تصميمك الحالي." };

    const balance = getPoints(states, uid);
    if (balance < style.price) return { ok: false, msg: `❌ تحتاج ${fmt(style.price)} نقطة` };
    if (!spendPoints(states, uid, style.price)) return { ok: false, msg: "❌ فشل الخصم." };

    const old = house.style;
    house.style = key;
    try { saveDB(db); }
    catch (e) { house.style = old; addPoints(states, uid, style.price); return { ok: false, msg: "❌ فشل الحفظ." }; }

    return { ok: true, msg: `✅ التصميم: «${style.name}»\n💰 -${fmt(style.price)}` };
}

function changeWallType(db, uid, states, key) {
    const house = getUserHouse(db, uid);
    const wall = WALL_TYPES[key];
    if (!wall) return { ok: false, msg: "❌ نوع غير معروف." };
    if (house.wallType === key) return { ok: false, msg: "✅ هذا نوعك الحالي." };

    const balance = getPoints(states, uid);
    if (balance < wall.price) return { ok: false, msg: `❌ تحتاج ${fmt(wall.price)} نقطة` };
    if (!spendPoints(states, uid, wall.price)) return { ok: false, msg: "❌ فشل الخصم." };

    const old = house.wallType;
    house.wallType = key;
    try { saveDB(db); }
    catch (e) { house.wallType = old; addPoints(states, uid, wall.price); return { ok: false, msg: "❌ فشل الحفظ." }; }

    return { ok: true, msg: `✅ الجدران: «${wall.name}»\n💰 -${fmt(wall.price)}` };
}

function changeColor(db, uid, states, key, target) {
    const house = getUserHouse(db, uid);
    const color = COLORS[key];
    if (!color) return { ok: false, msg: "❌ لون غير معروف." };
    if (target === 'wall' && house.wallColor === key) return { ok: false, msg: "✅ لونك الحالي." };
    if (target === 'roof' && house.roofColor === key) return { ok: false, msg: "✅ لونك الحالي." };

    const balance = getPoints(states, uid);
    if (balance < color.price) return { ok: false, msg: `❌ تحتاج ${fmt(color.price)} نقطة` };
    if (!spendPoints(states, uid, color.price)) return { ok: false, msg: "❌ فشل الخصم." };

    const old = target === 'wall' ? house.wallColor : house.roofColor;
    if (target === 'wall') house.wallColor = key; else house.roofColor = key;
    try { saveDB(db); }
    catch (e) {
        if (target === 'wall') house.wallColor = old; else house.roofColor = old;
        addPoints(states, uid, color.price);
        return { ok: false, msg: "❌ فشل الحفظ." };
    }

    const label = target === 'wall' ? 'الجدران' : 'السقف';
    return { ok: true, msg: `✅ لون ${label}: «${color.name}»\n💰 -${fmt(color.price)}` };
}

// ═══════════════════════════════════════════════
// 🛠️ أدوات الإرسال
// ═══════════════════════════════════════════════
async function sendWait(api, event, text) {
    return new Promise(resolve => {
        try {
            api.sendMessage(text, event.threadID, (err, info) => resolve(info?.messageID || null), event.messageID);
        } catch (e) { resolve(null); }
    });
}

function deleteMsg(api, msgId) {
    if (!msgId) return;
    try { api.unsendMessage(String(msgId), () => {}); } catch (e) {}
}

async function sendImage(api, event, buffer, caption) {
    const file = path.join(os.tmpdir(), `house_${Date.now()}_${Math.floor(Math.random() * 999)}.jpg`);
    fs.writeFileSync(file, buffer);
    return new Promise(resolve => {
        try {
            api.sendMessage({ body: caption, attachment: fs.createReadStream(file) }, event.threadID, () => {
                fs.unlink(file, () => {});
                resolve();
            }, event.messageID);
        } catch (e) { fs.unlink(file, () => {}); resolve(); }
    });
}

async function getName(api, helpers, uid) {
    try { if (helpers?.getName) return await helpers.getName(api, uid); } catch (e) {}
    return 'لاعب';
}

// ═══════════════════════════════════════════════
// 🏠 كابشن المنزل
// ═══════════════════════════════════════════════
function buildCaption(name, house, isDev, states, uid, isSelf) {
    const level = LEVELS[house.level] || LEVELS[1];
    const totalValue = getHouseValue(house);
    const decoList = getDecorationList(house);

    const lines = [
        `🏠 منزل ${isSelf ? 'اللاعب' : ''}: ${name}`,
        ``,
        `المستوى: ${house.level}/7`,
        `نوع المنزل: ${level.name}`,
        `قيمة المنزل: ${fmt(totalValue)} نقطة`,
        `الإضافات المملوكة: ${decoList}`
    ];

    if (isSelf) {
        const nextPrice = house.level < 7 ? LEVELS[house.level + 1].price : null;
        const balance = getPoints(states, uid);
        lines.push(`سعر التطوير القادم: ${nextPrice !== null ? fmt(nextPrice) + ' نقطة' : '— (الحد الأقصى)'}`);
        lines.push(`نقاطك الحالية: ${fmt(balance)}`);
    }

    if (isDev) lines.unshift(`👑 **منزل المطور الخاص**`);

    return lines.join('\n');
}

// ═══════════════════════════════════════════════
// 🏰 عرض منزل
// ═══════════════════════════════════════════════
async function showHouse(ctx, targetUid) {
    const { api, event, helpers, states, cfg } = ctx;
    const uid = String(targetUid || event.senderID);
    const isSelf = uid === String(event.senderID);
    const isDev = !!(cfg?.isAdmin && cfg.isAdmin(uid));

    const db = loadDB();
    const house = getUserHouse(db, uid, isDev);
    if (isDev) saveDB(db);

    const name = await getName(api, helpers, uid);
    const waitId = await sendWait(api, event, `🏰 جاري توليد صورة منزل ${name}...`);

    try {
        const { buffer } = await getHouseImage(uid, house, isDev);
        deleteMsg(api, waitId);
        const caption = buildCaption(name, house, isDev, states, uid, isSelf);
        await sendImage(api, event, buffer, caption);
    } catch (e) {
        deleteMsg(api, waitId);
        console.error('[منزل] فشل:', e.message);
        helpers.reply(api, event, `❌ تعذّر توليد الصورة: ${e.message}`);
    }
}

// ═══════════════════════════════════════════════
// 🎮 الأوامر
// ═══════════════════════════════════════════════
module.exports.config = {
    name: 'منزل',
    aliases: [
        'منزلي', 'تطوير_منزلي', 'تعديل_منزلي',
        'اضافات_منزلي', 'منازل_المتصدرين', 'منزل_المطور',
        'house', 'myhouse'
    ],
    description: 'نظام المنازل الملكية',
    usage: 'منزلي | تطوير_منزلي | تعديل_منزلي | اضافات_منزلي | منازل_المتصدرين | منزل @شخص | منزل_المطور',
    category: 'games',
    cooldown: 15,
    adminOnly: false
};

module.exports.run = async (ctx) => {
    const { api, event, args, helpers, cfg } = ctx;
    const sub = (args[0] || '').toLowerCase();
    const cmdName = (event.body || '').replace(/^[.\/!]/, '').trim().split(/\s+/)[0]?.toLowerCase() || '';

    try {
        // ─── منزل المطور ───
        if (cmdName === 'منزل_المطور' || sub === 'المطور') {
            let devId = null;
            try { devId = String((global.config?.ADMINBOT || [])[0] || ''); } catch (e) {}
            if (!devId) return helpers.reply(api, event, '⚠️ لم يتم العثور على حساب المطور.');
            return showHouse(ctx, devId);
        }

        // ─── منازل المتصدرين ───
        if (cmdName === 'منازل_المتصدرين' || sub === 'متصدرين' || sub === 'ترتيب') {
            const db = loadDB();
            const entries = Object.entries(db).map(([uid, h]) => ({
                uid, value: getHouseValue(h), level: h.level || 1
            })).sort((a, b) => b.value - a.value).slice(0, 5);

            if (!entries.length) return helpers.reply(api, event, '🏰 لا توجد منازل بعد.');

            let msg = `🏆 **أفضل 5 منازل**\n\n`;
            for (let i = 0; i < entries.length; i++) {
                const e = entries[i];
                const name = await getName(api, helpers, e.uid);
                const medal = ['🥇', '🥈', '🥉', '4️⃣', '5️⃣'][i];
                msg += `${medal} ${name}\n   المستوى: ${e.level}/7 — ${fmt(e.value)} نقطة\n\n`;
            }
            return helpers.reply(api, event, msg);
        }

        // ─── تطوير_منزلي ───
        if (cmdName === 'تطوير_منزلي' || sub === 'تطوير') {
            const uid = String(event.senderID);
            const isDev = !!(cfg?.isAdmin && cfg.isAdmin(uid));
            if (isDev) return helpers.reply(api, event, '👑 منزلك في أعلى مستوى بالفعل!');

            const db = loadDB();
            const result = upgradeHouse(db, uid, ctx.states);
            return helpers.reply(api, event, result.msg);
        }

        // ─── تعديل_منزلي ───
        if (cmdName === 'تعديل_منزلي' || sub === 'تعديل') {
            const uid = String(event.senderID);
            const subsub = (args[1] || '').toLowerCase();
            const db = loadDB();
            const house = getUserHouse(db, uid);

            if (!subsub) {
                return helpers.reply(api, event,
                    `🏰 **تعديل منزلك**\n\n` +
                    `🎨 التصميم: ${STYLES[house.style]?.name}\n` +
                    `🧱 الجدران: ${WALL_TYPES[house.wallType]?.name}\n` +
                    `🎨 لون الجدران: ${COLORS[house.wallColor]?.name}\n` +
                    `🎨 لون السقف: ${COLORS[house.roofColor]?.name}\n\n` +
                    `**الخيارات:**\n` +
                    `• .تعديل_منزلي تصميم — تغيير النمط\n` +
                    `• .تعديل_منزلي جدران — تغيير الجدران\n` +
                    `• .تعديل_منزلي لون_جدران — لون الجدران\n` +
                    `• .تعديل_منزلي لون_سقف — لون السقف`
                );
            }

            if (subsub === 'تصميم') {
                const target = args[2]?.toLowerCase();
                if (!target) {
                    const list = Object.entries(STYLES).map(([k, v]) => `• ${k} — ${v.name}${v.price ? ` (${fmt(v.price)})` : ' (مجاني)'}`).join('\n');
                    return helpers.reply(api, event, `🎨 **الأنماط:**\n\n${list}\n\n.تعديل_منزلي تصميم <الاسم>`);
                }
                return helpers.reply(api, event, changeStyle(db, uid, ctx.states, target).msg);
            }

            if (subsub === 'جدران') {
                const target = args[2]?.toLowerCase();
                if (!target) {
                    const list = Object.entries(WALL_TYPES).map(([k, v]) => `• ${k} — ${v.name}${v.price ? ` (${fmt(v.price)})` : ' (مجاني)'}`).join('\n');
                    return helpers.reply(api, event, `🧱 **الجدران:**\n\n${list}\n\n.تعديل_منزلي جدران <النوع>`);
                }
                return helpers.reply(api, event, changeWallType(db, uid, ctx.states, target).msg);
            }

            if (subsub === 'لون_جدران' || subsub === 'لون_سقف') {
                const target = args[2]?.toLowerCase();
                if (!target) {
                    const list = Object.entries(COLORS).map(([k, v]) => `• ${k} — ${v.name}${v.price ? ` (${fmt(v.price)})` : ' (مجاني)'}`).join('\n');
                    return helpers.reply(api, event, `🎨 **الألوان:**\n\n${list}\n\n.تعديل_منزلي ${subsub} <اللون>`);
                }
                const t = subsub === 'لون_جدران' ? 'wall' : 'roof';
                return helpers.reply(api, event, changeColor(db, uid, ctx.states, target, t).msg);
            }

            return helpers.reply(api, event, '❌ أمر تعديل غير معروف.');
        }

        // ─── اضافات_منزلي ───
        if (cmdName === 'اضافات_منزلي' || sub === 'اضافات' || sub === 'إضافات') {
            const uid = String(event.senderID);
            const subsub = (args[1] || '').toLowerCase();
            const db = loadDB();
            const house = getUserHouse(db, uid);

            if (subsub === 'شراء') {
                const key = (args[2] || '').toLowerCase();
                if (!key) return helpers.reply(api, event, '⚠️ .اضافات_منزلي شراء <الاسم>');
                return helpers.reply(api, event, buyDecoration(db, uid, ctx.states, key).msg);
            }

            const owned = new Set(house.decorations || []);
            const lines = Object.entries(DECORATIONS).map(([k, v]) => {
                const status = owned.has(k) ? '✅' : '🛒';
                return `${status} ${k} — ${v.name} — ${fmt(v.price)}`;
            }).join('\n');

            return helpers.reply(api, event,
                `🌳 **الإضافات المتاحة**\n\n${lines}\n\n` +
                `🛒 .اضافات_منزلي شراء <الاسم>\n` +
                `✅=تملكها | 🛒=متاحة`
            );
        }

        // ─── منزل [@شخص | رد] ───
        if (cmdName === 'منزل' || cmdName === 'house') {
            let targetUid = null;
            try { if (helpers?.getTarget) targetUid = helpers.getTarget(event, args); } catch (e) {}
            if (!targetUid && event.messageReply?.senderID) targetUid = event.messageReply.senderID;
            if (!targetUid && event.mentions && Object.keys(event.mentions).length) targetUid = Object.keys(event.mentions)[0];
            if (!targetUid && args[1]) {
                const num = String(args[1]).replace(/\D/g, '');
                if (num.length >= 6) targetUid = num;
            }
            if (!targetUid) targetUid = event.senderID;
            return showHouse(ctx, targetUid);
        }

        // ─── منزلي ───
        if (cmdName === 'منزلي' || cmdName === 'myhouse' || sub === 'لي' || !sub) {
            return showHouse(ctx, event.senderID);
        }

        // fallback
        return showHouse(ctx, event.senderID);

    } catch (e) {
        console.error('[منزل] خطأ:', e);
        return helpers.reply(api, event, `❌ خطأ داخلي: ${e.message}`);
    }
};
