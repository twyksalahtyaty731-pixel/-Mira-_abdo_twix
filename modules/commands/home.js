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

// إصدار الكاش — يتغير عند تعديل البرومبت أو منطق التوليد
const CACHE_VERSION = 'EXTERIOR_V4';

// ═══════════════════════════════════════════════
// 🎨 Negative Prompt (محصّن ضد النصوص والداخلية)
// ═══════════════════════════════════════════════
const NEGATIVE_PROMPT = "interior view, indoor scene, inside the house, indoor rooms, indoor furniture, room ceiling, inside perspective, walls with text, carved name, engraved name, signature, letters, words, numbers, logo, watermark, signage, billboard, banner with text, alphabet, arabic text, english text, handwriting, graffiti, wall writing, door name plate, username, player name, developer name, bot name, cartoon illustration, flat lighting, low resolution, blurry textures, oversaturated colors, unrealistic proportions, messy architecture, distorted blocks, duplicated structures, excessive decorations, UI, anime, plastic textures, unrealistic colors, split screen, collage, multiple views, floor plan, blueprint, isometric";

// ═══════════════════════════════════════════════
// 📊 المستويات (7 مستويات)
// ═══════════════════════════════════════════════
const LEVELS = {
    1: { name: "كوخ خشبي صغير", englishName: "tiny wooden hut", size: "tiny", price: 0, value: 0,
         prompt: "a very small simple wooden hut with one door and one small window, humble and basic, minimal architecture, single story" },
    2: { name: "منزل خشبي مع نوافذ", englishName: "wooden house with windows", size: "small", price: 500, value: 500,
         prompt: "a small cozy wooden cabin with a pitched roof, several windows with wooden shutters, a wooden door, a small front porch, single story" },
    3: { name: "منزل حجري مع حديقة", englishName: "stone house with garden", size: "medium", price: 1500, value: 2000,
         prompt: "a medium stone house built from cobblestone and wooden beams, a small flower garden in front, wooden fence, a stone path leading to a wooden door, a chimney with gentle smoke, single story" },
    4: { name: "فيلا من طابقين", englishName: "two-story villa", size: "large", price: 3000, value: 5000,
         prompt: "a large two-story villa with balanced architecture, multiple windows on both floors, a front balcony, tiled roof, front yard with paved path and decorative bushes" },
    5: { name: "قصر صغير مع سور", englishName: "small palace with perimeter wall", size: "very large", price: 6000, value: 11000,
         prompt: "a small elegant palace with decorative stone walls, a surrounding perimeter wall, a grand wooden gate entrance, small decorative towers at the corners, a spacious courtyard with lanterns and a small stone fountain, two stories" },
    6: { name: "قصر ملكي مع أبراج وحدائق", englishName: "royal palace with towers and gardens", size: "huge", price: 12000, value: 23000,
         prompt: "a majestic royal palace with multiple tall towers topped with roofs, grand staircases, large ornate windows, a lush garden with flowers and decorative trees, a stone wall enclosure with a magnificent gate, decorative banners WITHOUT TEXT on the walls, multi-story architecture" },
    7: { name: "قصر أسطوري ضخم", englishName: "mythical grand palace", size: "massive", price: 25000, value: 48000,
         prompt: "a monumental mythical grand palace with many towers of different heights, intricate stone and marble architecture, golden and emerald decorative details, vast surrounding gardens with rare trees and flowers, a large stone bridge leading to the entrance, glowing lanterns, a small lake with reflections, magical fantasy atmosphere, multi-story grandeur" }
};

const STYLES = {
    medieval: { name: "قرون وسطى", prompt: "medieval European castle style", price: 0 },
    royal:    { name: "ملكي فاخر", prompt: "royal ornate palace style with golden accents", price: 800 },
    modern:   { name: "عصري", prompt: "modern contemporary clean architectural style", price: 600 },
    fantasy:  { name: "خيالي", prompt: "magical fantasy style with glowing elements and mystical touches", price: 1200 }
};

const WALL_TYPES = {
    wood:   { name: "خشب", prompt: "weathered wooden plank walls", price: 0 },
    stone:  { name: "حجر", prompt: "rough cobblestone walls", price: 300 },
    brick:  { name: "طوب", prompt: "aged red brick walls", price: 400 },
    marble: { name: "رخام", prompt: "polished white marble walls with golden veins", price: 1000 }
};

const COLORS = {
    brown:      { name: "بني", prompt: "warm brown", price: 0 },
    dark_brown: { name: "بني داكن", prompt: "dark walnut brown", price: 100 },
    red:        { name: "أحمر", prompt: "deep crimson red", price: 200 },
    blue:       { name: "أزرق", prompt: "royal sapphire blue", price: 200 },
    green:      { name: "أخضر", prompt: "emerald forest green", price: 200 },
    yellow:     { name: "أصفر ذهبي", prompt: "golden yellow", price: 250 },
    white:      { name: "أبيض", prompt: "pure ivory white", price: 150 },
    black:      { name: "أسود", prompt: "obsidian black", price: 300 },
    purple:     { name: "بنفسجي", prompt: "royal amethyst purple", price: 350 },
    orange:     { name: "برتقالي", prompt: "warm amber orange", price: 200 }
};

const DECORATIONS = {
    garden:    { name: "حديقة وأشجار", prompt: "lush green garden with tall trees and colorful flowers", price: 300 },
    pool:      { name: "مسبح", prompt: "a crystal-clear swimming pool with a stone border and shimmering water reflections", price: 500 },
    fountain:  { name: "نافورة", prompt: "an ornate stone water fountain with flowing water and mist", price: 400 },
    wall:      { name: "سور وبوابة ملكية", prompt: "a grand stone perimeter wall with a royal iron gate", price: 700 },
    waterfall: { name: "شلالات", prompt: "beautiful cascading waterfalls flowing down natural rock formations into a small pond", price: 1000 },
    towers:    { name: "أبراج إضافية", prompt: "tall additional defensive towers with battlements and decorative flags WITHOUT TEXT", price: 800 },
    lights:    { name: "إضاءة وفوانيس", prompt: "warm glowing lanterns and string lights illuminating the pathways", price: 250 },
    flags:     { name: "أعلام وزينة", prompt: "royal decorative flags and banners WITHOUT ANY TEXT, purely ornamental patterns and emblems", price: 200 },
    statues:   { name: "تماثيل", prompt: "elegant carved stone statues flanking the entrance", price: 600 },
    stables:   { name: "إسطبل خيول", prompt: "a medieval stable with fine horses outside the house", price: 550 },
    bridge:    { name: "جسر حجري", prompt: "a stone arch bridge with realistic masonry leading to the house", price: 450 },
    dock:      { name: "رصيف مائي", prompt: "a wooden dock beside a reflective lake with a small boat", price: 350 }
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
// 🆔 تحديد حساب المطور الحقيقي (فقط واحد)
// ═══════════════════════════════════════════════
function getDevId() {
    // الأولوية لمتغير DEV_ID إن وُجد
    const envDev = process.env.DEV_ID;
    if (envDev && String(envDev).trim()) return String(envDev).trim();

    // ثم أول معرف في ADMINBOT
    try {
        const admins = global.config?.ADMINBOT || [];
        if (admins.length > 0) return String(admins[0]);
    } catch (e) {}

    return null;
}

function isDevAccount(uid) {
    const devId = getDevId();
    if (!devId) return false;
    return String(uid) === String(devId);
}

// ═══════════════════════════════════════════════
// 🎨 بناء البرومبت — منزل عادي (خارجي فقط)
// ═══════════════════════════════════════════════
function buildPrompt(house) {
    const level = LEVELS[house.level] || LEVELS[1];
    const style = STYLES[house.style] || STYLES.medieval;
    const wallType = WALL_TYPES[house.wallType] || WALL_TYPES.wood;
    const wallColor = COLORS[house.wallColor] || COLORS.brown;
    const roofColor = COLORS[house.roofColor] || COLORS.dark_brown;

    const decorations = (house.decorations || [])
        .map(d => DECORATIONS[d]?.prompt)
        .filter(Boolean)
        .join(", ");

    return `EXTERIOR VIEW ONLY. Professional photorealistic Minecraft architectural photography of the complete house. Camera positioned outside and above the building, elevated three-quarter aerial perspective, full front facade, visible roof, entrance, garden and surrounding landscape. The entire building must be visible from ground to rooftop. Realistic Minecraft RTX shaders, ray tracing, photorealistic PBR block textures, cinematic natural sunlight, realistic shadows, reflections, detailed architecture, premium professional 4K quality, 16:9 widescreen.

House specification: Level ${house.level} (${level.englishName}), house size ${level.size}, architectural style ${style.prompt}, wall materials ${wallType.prompt}, roof color ${roofColor.prompt}, main colors ${wallColor.prompt}, outdoor decorations ${decorations || "none"}. ${level.prompt}.

Preserve the player's selected colors, materials, architectural style and purchased decorations. Do NOT change colors, materials or design unless explicitly specified in the data above. The building must strictly match the player's current level — low-level houses remain small and humble, while high-level houses can be magnificent royal estates.

No interior rooms, no indoor furniture, no indoor ceiling, no inside perspectives, no text, no names, no letters, no numbers, no inscriptions, no engraved names, no logos, no watermark.`;
}

// ═══════════════════════════════════════════════
// 🎨 بناء البرومبت — منزل المطور (مملكة خارجية)
// ═══════════════════════════════════════════════
function buildDevPrompt() {
    return `EXTERIOR VIEW ONLY. Professional photorealistic Minecraft architectural photography of the complete royal kingdom. Camera positioned outside and above the entire kingdom, elevated three-quarter aerial perspective, full palace facade, visible towers, domes, entrance, bridges, lake, waterfalls, gardens and surrounding landscape. The entire kingdom must be visible from ground to the highest spire. Realistic Minecraft RTX shaders, ray tracing, photorealistic PBR block textures, cinematic golden hour sunlight, realistic shadows, water reflections, detailed architecture, premium professional 4K quality, 16:9 widescreen.

A colossal legendary royal kingdom — the developer's exceptional estate. At the center stands a monumental multi-story royal palace with tall gothic towers crowned with emerald green domes and golden spires. Massive cascading waterfalls flow down rocky cliffs into a crystal-clear internal lake that reflects the entire palace like a mirror. Ornate stone arch bridges with detailed masonry connect the palace's different sections. A vast surrounding garden filled with rare trees, colorful flowers, manicured hedges, decorative statues, and glowing lanterns. A magnificent fantasy airship with golden sails floats majestically in the sky above the kingdom. A grand stone stairway leads to the main entrance, flanked by royal guards and jewel-encrusted columns.

Dramatic golden sunset lighting casting warm amber tones over the entire landscape. Volumetric light rays pierce through golden clouds. Royal blue and gold decorative banners WITHOUT ANY TEXT flutter in the wind. Intricate stained glass windows glow with magical light. Polished white marble walls with gold veining. Emerald accents on every spire. The sky is a breathtaking blend of warm oranges, pinks and purples, with distant mountains visible on the horizon.

Preserve the palace architecture: emerald domes, golden spires, white marble walls, royal blue and gold color palette.

No interior rooms, no indoor furniture, no indoor ceiling, no inside perspectives, no text, no names, no letters, no numbers, no inscriptions, no engraved names, no logos, no watermark. All banners and flags must be purely decorative with ornamental patterns and NO writing.`;
}

// ═══════════════════════════════════════════════
// 🖼️ توليد الصورة — Pollinations
// ═══════════════════════════════════════════════
async function generatePollinations(prompt, seed) {
    const width = parseInt(process.env.HOUSE_IMAGE_WIDTH) || 1280;
    const height = parseInt(process.env.HOUSE_IMAGE_HEIGHT) || 720;
    const model = process.env.HOUSE_MODEL || 'flux';

    // Pollinations لا يدعم Negative Prompt منفصلاً — نضيفه بنهاية النص
    const fullPrompt = `${prompt}\n\nSTRICTLY AVOID: ${NEGATIVE_PROMPT}`;

    const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(fullPrompt)}?width=${width}&height=${height}&model=${model}&nologo=true&enhance=true&seed=${seed}&private=true`;

    console.log(`[منزل] توليد بـ Pollinations (model: ${model}, ${width}x${height})...`);
    const res = await axios.get(url, {
        responseType: 'arraybuffer',
        timeout: 150000,
        maxContentLength: 20 * 1024 * 1024,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    });
    return Buffer.from(res.data);
}

// ═══════════════════════════════════════════════
// 🖼️ توليد الصورة — Together AI (يدعم Negative Prompt منفصلاً)
// ═══════════════════════════════════════════════
async function generateTogether(prompt, seed) {
    if (!process.env.HOUSE_API_KEY) throw new Error('HOUSE_API_KEY مفقود');

    const res = await axios.post('https://api.together.xyz/v1/images/generations', {
        model: "black-forest-labs/FLUX.1-schnell-Free",
        prompt: prompt,
        negative_prompt: NEGATIVE_PROMPT,
        width: parseInt(process.env.HOUSE_IMAGE_WIDTH) || 1280,
        height: parseInt(process.env.HOUSE_IMAGE_HEIGHT) || 720,
        steps: 4,
        n: 1,
        seed: seed
    }, {
        headers: {
            'Authorization': `Bearer ${process.env.HOUSE_API_KEY}`,
            'Content-Type': 'application/json'
        },
        timeout: 90000
    });

    const imageUrl = res.data?.data?.[0]?.url;
    if (!imageUrl) throw new Error('Together لم يُرجع رابط صورة');

    const imgRes = await axios.get(imageUrl, { responseType: 'arraybuffer', timeout: 30000 });
    return Buffer.from(imgRes.data);
}

// ═══════════════════════════════════════════════
// 🖼️ توليد الصورة — نقطة الدخول الموحدة
// ═══════════════════════════════════════════════
async function generateImage(prompt, seed) {
    const provider = (process.env.HOUSE_API_PROVIDER || 'pollinations').toLowerCase();

    if (provider === 'together' && process.env.HOUSE_API_KEY) {
        try { return await generateTogether(prompt, seed); }
        catch (e) { console.log('[منزل] Together فشل، تحويل لـ Pollinations:', e.message); }
    }
    return await generatePollinations(prompt, seed);
}

// ═══════════════════════════════════════════════
// 🖼️ محاولة توليد بصورة مرجعية (اختياري — إن دعمتها الواجهة)
// ═══════════════════════════════════════════════
// حالياً لا تدعم Pollinations ولا Together FLUX.1-schnell-Free
// التوليد بالصورة المرجعية (img2img). إن أضفت مزوداً يدعمها لاحقاً،
// أضف اسمه في الشرط أدناه. حتى ذلك الحين تُعيد الدالة null دائماً
// مما يجعل الكود يستخدم النص فقط (توليد من البرومبت).
async function tryGenerateWithReference(prompt, seed, referenceUrl) {
    if (!referenceUrl) return null;

    const provider = (process.env.HOUSE_API_PROVIDER || 'pollinations').toLowerCase();

    // أمثلة على مزودين يدعمون img2img (غير مُفعّلة حالياً)
    // if (provider === 'together-img2img' && process.env.HOUSE_API_KEY) {
    //     // 1. تحميل الصورة المرجعية كـ buffer
    //     // 2. POST لـ Together مع image + prompt
    //     // 3. إرجاع buffer الصورة الجديدة
    // }

    // لا يوجد مزود مدعوم حالياً → لا تستخدم الصورة المرجعية
    return null;
}

// ═══════════════════════════════════════════════
// 🗂️ الكاش
// ═══════════════════════════════════════════════
function hashOf(str) {
    return crypto.createHash('md5').update(str).digest('hex').substring(0, 16);
}

function getCached(cacheId, hash) {
    const file = path.join(CACHE_DIR, `${cacheId}_${hash}.jpg`);
    if (fs.existsSync(file)) {
        const buf = fs.readFileSync(file);
        if (buf.length > 1000) return buf;
    }
    return null;
}

function saveCached(cacheId, hash, buffer) {
    // احذف الملفات القديمة لهذا المستخدم حتى لا تتراكم
    try {
        const files = fs.readdirSync(CACHE_DIR).filter(f => f.startsWith(`${cacheId}_`));
        files.forEach(f => { try { fs.unlinkSync(path.join(CACHE_DIR, f)); } catch (e) {} });
    } catch (e) {}
    fs.writeFileSync(path.join(CACHE_DIR, `${cacheId}_${hash}.jpg`), buffer);
}

// ═══════════════════════════════════════════════
// 🏠 توليد/جلب صورة المنزل (نقطة الدخول الرئيسية)
// ═══════════════════════════════════════════════
async function getHouseImage(uid, house, isDev = false) {
    // 1) بناء البرومبت
    const prompt = isDev ? buildDevPrompt() : buildPrompt(house);

    // 2) بيانات التوليد (تُستخدم في مفتاح الكاش)
    const model = process.env.HOUSE_MODEL || 'flux';
    const width = parseInt(process.env.HOUSE_IMAGE_WIDTH) || 1280;
    const height = parseInt(process.env.HOUSE_IMAGE_HEIGHT) || 720;
    const provider = (process.env.HOUSE_API_PROVIDER || 'pollinations').toLowerCase();

    // 3) مفتاح الكاش: يعتمد على البرومبت + النموذج + الأبعاد + المزود + إصدار الكاش
    //    أي تغيير في أي منها → توليد صورة جديدة
    const cacheKey = hashOf(`${prompt}::${model}::${width}x${height}::${provider}::${CACHE_VERSION}`);
    const cacheId = isDev ? 'DEV' : uid;

    // 4) محاولة الكاش
    const cached = getCached(cacheId, cacheKey);
    if (cached) {
        console.log(`[منزل] كاش hit لـ ${cacheId}`);
        return { buffer: cached, cached: true };
    }

    // 5) بذرة عشوائية ثابتة لكل منزل (نفس البرومبت = نفس البذرة = نتائج متسقة)
    const seed = parseInt(hashOf(cacheId + ":" + prompt), 16) % 2147483647;

    // 6) محاولة توليد بصورة مرجعية (للمطور فقط، إن دُعمت الواجهة)
    let buffer = null;
    if (isDev && process.env.DEV_HOUSE_IMAGE_URL) {
        buffer = await tryGenerateWithReference(prompt, seed, process.env.DEV_HOUSE_IMAGE_URL);
        if (!buffer) {
            console.log('[منزل] الواجهة لا تدعم الصورة المرجعية — التوليد من البرومبت فقط');
        }
    }

    // 7) التوليد من النص (الطريقة الافتراضية)
    if (!buffer) {
        console.log(`[منزل] توليد ${isDev ? 'مملكة المطور' : `منزل ${uid} (level ${house.level})`}...`);
        buffer = await generateImage(prompt, seed);
    }

    if (!buffer || buffer.length < 1000) throw new Error('الصورة فارغة أو تالفة');

    // 8) حفظ في الكاش
    saveCached(cacheId, cacheKey, buffer);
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
    const { api, event, helpers, states } = ctx;
    const uid = String(targetUid || event.senderID);
    const isSelf = uid === String(event.senderID);
    const isDev = isDevAccount(uid); // 👈 فقط المطور الحقيقي

    const db = loadDB();
    const house = getUserHouse(db, uid, isDev);
    if (isDev) saveDB(db);

    const name = await getName(api, helpers, uid);
    const waitId = await sendWait(api, event, `🏰 جاري توليد صورة منزل ${name} بجودة عالية...`);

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
            const devId = getDevId();
            if (!devId) return helpers.reply(api, event, '⚠️ لم يتم العثور على حساب المطور. أضف DEV_ID أو ADMINBOT.');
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
            if (isDevAccount(uid)) return helpers.reply(api, event, '👑 منزلك في أعلى مستوى بالفعل!');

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
        return showHouse(ctx, event.senderID);

    } catch (e) {
        console.error('[منزل] خطأ:', e);
        return helpers.reply(api, event, `❌ خطأ داخلي: ${e.message}`);
    }
};
