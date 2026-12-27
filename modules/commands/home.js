// 🏠 منزل: كل عضو له بيت يبدأ صغيراً ويكبر بالنقاط التي يجمعها من الدردشة، حتى يصير قصراً.
// بيت المطوّر دائماً أفخم بيت في البوت ولا يحتاج نقاطاً.
// صورة البيت مرسومة برمجياً (رسم تخطيطي ملوّن)، وليست لقطة ماينكرافت حقيقية.
const fs = require('fs');
const os = require('os');
const path = require('path');

module.exports.config = {
    name: 'منزل', aliases: ['بيت', 'house'],
    description: 'بيت شخصي يكبر بالنقاط حتى يصير قصراً، وللمطوّر أفخم بيت',
    usage: 'منزل | منزل لون <اسم> | منزل علم <اسم> | منزل ترتيب',
    category: 'fun', cooldown: 3, adminOnly: false
};

// ═══════════════════════════════════════════════
// 📦 التخزين
// ═══════════════════════════════════════════════
const DB = path.join(process.cwd(), 'Heba_DB', 'houses.json');
let db = { users: {} };
try { const j = JSON.parse(fs.readFileSync(DB, 'utf8')); if (j && j.users) db = j; } catch (e) { /* جديد */ }
let dirty = false;
const save = () => { if (!dirty) return; dirty = false; try { fs.mkdirSync(path.dirname(DB), { recursive: true }); fs.writeFileSync(DB, JSON.stringify(db)); } catch (e) { /* تجاهل */ } };
setInterval(save, 20000).unref?.();

function rec(uid) {
    if (!db.users[uid]) db.users[uid] = { points: 0, color: 'بني', flag: 'احمر' };
    return db.users[uid];
}

// ═══════════════════════════════════════════════
// 🏗️ المستويات
// ═══════════════════════════════════════════════
const LEVELS = [
    { min: 0, title: 'كوخ قش صغير', en: 'Tiny straw hut' },
    { min: 50, title: 'بيت طيني', en: 'Mud house' },
    { min: 150, title: 'بيت حجري', en: 'Stone house' },
    { min: 350, title: 'بيت بطابقين', en: 'Two-floor house' },
    { min: 700, title: 'فيلا بحديقة', en: 'Villa with garden' },
    { min: 1200, title: 'فيلا بمسبح', en: 'Villa with pool' },
    { min: 2000, title: 'قصر صغير', en: 'Small palace' },
    { min: 3200, title: 'قصر كبير', en: 'Big palace' },
    { min: 5000, title: 'قصر عظيم', en: 'Grand palace' }
];
const MAX_LVL = LEVELS.length - 1;
function levelOf(points) {
    let lv = 0;
    for (let i = 0; i < LEVELS.length; i++) if (points >= LEVELS[i].min) lv = i; else break;
    return lv;
}

const COLORS = { بني: '#8b5e34', رمادي: '#9aa0a6', ابيض: '#e8e4da', ازرق: '#5b7fa6', وردي: '#d98ea8', ذهبي: '#c9a227', احمر: '#a6453b', اخضر: '#5c8a52' };
const COLOR_ORDER = ['بني', 'رمادي', 'ابيض', 'ازرق', 'وردي', 'ذهبي', 'احمر', 'اخضر'];
const unlockedColors = (lv) => COLOR_ORDER.slice(0, Math.min(2 + lv, COLOR_ORDER.length));

function featuresOf(lv, isDev) {
    if (isDev) return { towers: 4, windows: 5, floors: 3, chimney: true, garden: true, pool: true, fence: 'fancy', flag: true, lanterns: true, fountain: true, carpet: true, scale: 1.25 };
    return {
        towers: lv >= 7 ? 2 : lv >= 6 ? 1 : 0,
        windows: 1 + Math.min(lv, 4),
        floors: lv >= 3 ? 2 : 1,
        chimney: lv >= 1,
        garden: lv >= 4,
        pool: lv >= 5,
        fence: lv >= 5 ? 'fancy' : lv >= 2 ? 'simple' : null,
        flag: lv >= 6,
        lanterns: lv >= 7,
        fountain: lv >= 8,
        carpet: lv >= 8,
        scale: 0.78 + lv * 0.055
    };
}

// ═══════════════════════════════════════════════
// 🔤 الخط العربي (نفس طريقة جزاء.js: محاولة تحميل Tajawal، وإلا نص إنجليزي بديل)
// ═══════════════════════════════════════════════
let getCanvasMod = null;
function getCanvas() { if (!getCanvasMod) getCanvasMod = require('@napi-rs/canvas'); return getCanvasMod; }

let FONT = 'sans-serif', fontOk = false, fontPromise = null;
function ensureFont() {
    if (fontPromise) return fontPromise;
    fontPromise = (async () => {
        let GlobalFonts; try { ({ GlobalFonts } = getCanvas()); } catch (e) { return; }
        if (!GlobalFonts) return;
        const cacheDir = path.join(os.tmpdir(), 'kira-fonts');
        const local = [process.env.WELCOME_FONT, path.join(__dirname, '..', '..', 'assets', 'welcome-font.ttf'),
        path.join(__dirname, '..', '..', 'Heba_DB', 'welcome-font.ttf'), path.join(cacheDir, 'welcome-bold.ttf')].filter(Boolean);
        const reg = p => { try { return !!GlobalFonts.registerFromPath(p, 'PenAr'); } catch (e) { return false; } };
        for (const p of local) if (fs.existsSync(p) && reg(p)) { fontOk = true; break; }
        if (!fontOk) {
            try {
                const axios = require('axios');
                fs.mkdirSync(cacheDir, { recursive: true });
                const dest = path.join(cacheDir, 'welcome-bold.ttf');
                for (const url of ['https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tajawal/Tajawal-Bold.ttf', 'https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-Bold.ttf']) {
                    try {
                        const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 });
                        fs.writeFileSync(dest, Buffer.from(r.data));
                        if (reg(dest)) { fontOk = true; break; }
                    } catch (e) { /* جرّب التالي */ }
                }
            } catch (e) { /* تجاهل */ }
        }
        if (fontOk) FONT = '"PenAr", sans-serif';
    })();
    return fontPromise;
}

// ═══════════════════════════════════════════════
// 🎨 الرسم
// ═══════════════════════════════════════════════
function lighten(hex, amt) {
    const n = parseInt(hex.slice(1), 16);
    const r = Math.min(255, (n >> 16) + amt), g = Math.min(255, (n >> 8 & 0xff) + amt), b = Math.min(255, (n & 0xff) + amt);
    return `rgb(${r},${g},${b})`;
}
function darken(hex, amt) { return lighten(hex, -amt); }

function drawTower(c, x, baseY, w, h, color, flagColor, lit) {
    c.fillStyle = darken(color, 15);
    c.fillRect(x, baseY - h, w, h);
    c.beginPath(); c.moveTo(x - 4, baseY - h); c.lineTo(x + w / 2, baseY - h - 26); c.lineTo(x + w + 4, baseY - h); c.closePath();
    c.fillStyle = '#5a3a2a'; c.fill();
    if (flagColor) {
        c.strokeStyle = '#3a2a1a'; c.lineWidth = 2;
        c.beginPath(); c.moveTo(x + w / 2, baseY - h - 26); c.lineTo(x + w / 2, baseY - h - 50); c.stroke();
        c.fillStyle = COLORS[flagColor] || '#a6453b';
        c.beginPath(); c.moveTo(x + w / 2, baseY - h - 50); c.lineTo(x + w / 2 + 16, baseY - h - 44); c.lineTo(x + w / 2, baseY - h - 38); c.closePath(); c.fill();
    }
    if (lit) { c.fillStyle = 'rgba(255,220,120,0.9)'; c.beginPath(); c.arc(x + w / 2, baseY - h + 16, 4, 0, 7); c.fill(); }
}

function drawLantern(c, x, y, lit) {
    c.fillStyle = '#4a3a2a'; c.fillRect(x - 2, y, 4, 22);
    c.fillStyle = lit ? 'rgba(255,215,120,0.95)' : '#8a8070';
    c.beginPath(); c.arc(x, y - 4, 6, 0, 7); c.fill();
    if (lit) { c.fillStyle = 'rgba(255,215,120,0.25)'; c.beginPath(); c.arc(x, y - 4, 14, 0, 7); c.fill(); }
}

async function renderHouse({ title, level, color, flagColor, feat, name }) {
    await ensureFont();
    const { createCanvas } = getCanvas();
    const W = 760, H = 480;
    const canvas = createCanvas(W, H);
    const c = canvas.getContext('2d');

    // سماء
    const sky = c.createLinearGradient(0, 0, 0, H * 0.62);
    sky.addColorStop(0, '#fdd38a'); sky.addColorStop(0.55, '#f6a35c'); sky.addColorStop(1, '#e97a6a');
    c.fillStyle = sky; c.fillRect(0, 0, W, H);
    c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(100, 110, 46, 0, 7); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.55)';
    [[180, 70, 40], [420, 50, 55], [600, 100, 35]].forEach(([x, y, w]) => { c.beginPath(); c.ellipse(x, y, w, w * 0.4, 0, 0, 7); c.fill(); });

    // أرض
    const groundY = H * 0.62;
    const ground = c.createLinearGradient(0, groundY, 0, H);
    ground.addColorStop(0, '#6fae57'); ground.addColorStop(1, '#4f8a3f');
    c.fillStyle = ground; c.fillRect(0, groundY, W, H - groundY);

    const scale = feat.scale;
    const baseW = 210 * scale, baseH = 112 * scale;
    const cx = W / 2, baseY = groundY + 46;
    const left = cx - baseW / 2;

    // أبراج جانبية
    const towerH = Math.min(baseH + 50, 220);
    if (feat.towers >= 1) drawTower(c, left - 46, baseY, 40, towerH, color, feat.flag ? flagColor : null, feat.lanterns);
    if (feat.towers >= 2) drawTower(c, left + baseW + 6, baseY, 40, towerH, color, feat.flag ? flagColor : null, feat.lanterns);
    if (feat.towers >= 3) drawTower(c, left - 104, baseY, 32, towerH - 36, color, null, feat.lanterns);
    if (feat.towers >= 4) drawTower(c, left + baseW + 72, baseY, 32, towerH - 36, color, null, feat.lanterns);

    // سياج
    if (feat.fence) {
        const n = 14, gap = (baseW + 140) / n, fx0 = left - 70;
        for (let i = 0; i <= n; i++) {
            const x = fx0 + i * gap;
            c.fillStyle = feat.fence === 'fancy' ? '#d8d2c0' : '#7a5a3a';
            c.fillRect(x, baseY - (feat.fence === 'fancy' ? 26 : 18), 4, feat.fence === 'fancy' ? 26 : 18);
        }
    }

    // حديقة
    if (feat.garden) {
        [[left - 55, baseY - 4], [left + baseW + 40, baseY - 6]].forEach(([tx, ty]) => {
            c.fillStyle = '#6b4226'; c.fillRect(tx - 4, ty - 26, 8, 26);
            c.fillStyle = '#3f7a3c'; c.beginPath(); c.arc(tx, ty - 36, 20, 0, 7); c.fill();
        });
    }

    // مسبح
    if (feat.pool) {
        c.fillStyle = '#3aa0c9'; c.beginPath(); c.ellipse(cx + baseW * 0.62, baseY + 24, 58, 20, 0, 0, 7); c.fill();
        c.strokeStyle = '#bfe8f5'; c.lineWidth = 2; c.beginPath(); c.ellipse(cx + baseW * 0.62, baseY + 24, 58, 20, 0, 0, 7); c.stroke();
    }

    // نافورة وسجادة (أعلى مستوى)
    if (feat.carpet) { c.fillStyle = '#8a1f1f'; c.beginPath(); c.moveTo(cx - 22, baseY + 44); c.lineTo(cx + 22, baseY + 44); c.lineTo(cx + 10, H - 4); c.lineTo(cx - 10, H - 4); c.closePath(); c.fill(); }
    if (feat.fountain) {
        c.fillStyle = '#cfc9bd'; c.beginPath(); c.ellipse(cx, baseY + 70, 34, 13, 0, 0, 7); c.fill();
        c.fillStyle = '#3aa0c9'; c.beginPath(); c.ellipse(cx, baseY + 68, 26, 9, 0, 0, 7); c.fill();
        c.fillStyle = '#9ad6ea'; c.fillRect(cx - 2, baseY + 40, 4, 28);
    }

    // الطابق الثاني
    if (feat.floors >= 2) {
        c.fillStyle = color; c.fillRect(left + baseW * 0.12, baseY - baseH - baseH * 0.62, baseW * 0.76, baseH * 0.62);
        c.fillStyle = darken(color, 20); c.fillRect(left + baseW * 0.12, baseY - baseH - baseH * 0.62, baseW * 0.76, 6);
        // شرفة
        c.strokeStyle = darken(color, 30); c.lineWidth = 3;
        c.strokeRect(left + baseW * 0.2, baseY - baseH - 6, baseW * 0.6, 10);
    }

    // جسم البيت
    c.fillStyle = color; c.fillRect(left, baseY - baseH, baseW, baseH);
    c.fillStyle = darken(color, 25);
    for (let y = baseY - baseH; y < baseY; y += 14) { c.fillRect(left, y, baseW, 1.5); }

    // سقف
    c.fillStyle = '#6b3a2a';
    const roofTop = baseY - baseH - (feat.floors >= 2 ? baseH * 0.62 : 0) - 46;
    c.beginPath(); c.moveTo(left - 14, baseY - baseH - (feat.floors >= 2 ? baseH * 0.62 : 0));
    c.lineTo(cx, roofTop); c.lineTo(left + baseW + 14, baseY - baseH - (feat.floors >= 2 ? baseH * 0.62 : 0)); c.closePath(); c.fill();

    // مدخنة
    if (feat.chimney) {
        c.fillStyle = '#5a4030'; c.fillRect(left + baseW * 0.75, roofTop + 14, 14, 30);
        c.fillStyle = 'rgba(255,255,255,0.5)';
        for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(left + baseW * 0.75 + 7, roofTop + 4 - i * 14, 6 - i, 0, 7); c.fill(); }
    }

    // باب
    c.fillStyle = '#4a2f1f'; c.fillRect(cx - 16, baseY - 46, 32, 46);
    c.fillStyle = '#c9a227'; c.beginPath(); c.arc(cx + 10, baseY - 22, 2, 0, 7); c.fill();

    // نوافذ
    const winCount = feat.windows;
    const winW = 22, gapW = (baseW - 40) / Math.max(winCount, 1);
    for (let i = 0; i < winCount; i++) {
        const wx = left + 20 + i * gapW + gapW / 2 - winW / 2;
        if (Math.abs(wx + winW / 2 - cx) < 20) continue;
        c.fillStyle = '#fef6cf'; c.fillRect(wx, baseY - baseH * 0.6, winW, 22);
        c.strokeStyle = '#3a2a1a'; c.lineWidth = 2; c.strokeRect(wx, baseY - baseH * 0.6, winW, 22);
        c.beginPath(); c.moveTo(wx + winW / 2, baseY - baseH * 0.6); c.lineTo(wx + winW / 2, baseY - baseH * 0.6 + 22); c.stroke();
    }

    // فوانيس
    if (feat.lanterns) { drawLantern(c, left - 20, baseY, true); drawLantern(c, left + baseW + 20, baseY, true); }

    // نص علوي
    c.textAlign = 'center';
    c.fillStyle = 'rgba(20,14,8,0.55)'; c.fillRect(0, 0, W, 54);
    c.fillStyle = '#fef6e0'; c.font = `bold 24px ${FONT}`;
    c.fillText(fontOk ? `🏠 ${title.ar}` : `House: ${title.en}`, W / 2, 34);

    c.fillStyle = 'rgba(20,14,8,0.5)'; c.fillRect(0, H - 34, W, 34);
    c.fillStyle = '#fef6e0'; c.font = `18px ${FONT}`;
    c.fillText(fontOk ? `بيت ${name || ''}` : `${name || ''}'s house`, W / 2, H - 11);

    return canvas.toBuffer('image/png');
}

// ═══════════════════════════════════════════════
// 📨 الإرسال
// ═══════════════════════════════════════════════
const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj(new Error(label + ' timeout')), ms))]);
const send = (api, msg, tid, replyTo) => withTimeout(new Promise((res, rej) => {
    try { api.sendMessage(msg, tid, (err, info) => err ? rej(err) : res(info), replyTo); } catch (e) { rej(e); }
}), 45000, 'send');

async function sendCard(api, event, { uid, isDev, name }) {
    const u = rec(uid);
    const lv = isDev ? MAX_LVL + 1 : levelOf(u.points);
    const title = isDev ? { ar: 'قصر المطوّر', en: "Developer's palace" } : { ar: LEVELS[lv].title, en: LEVELS[lv].en };
    const feat = featuresOf(isDev ? MAX_LVL + 1 : lv, isDev);
    const color = COLORS[u.color] || COLORS['بني'];
    const flagColor = u.flag || 'احمر';

    const out = path.join(os.tmpdir(), `house_${uid}_${Date.now()}.png`);
    try {
        const buf = await withTimeout(renderHouse({ title, level: lv, color, flagColor, feat, name }), 20000, 'render');
        fs.writeFileSync(out, buf);
        const next = isDev ? null : LEVELS[lv + 1];
        const foot = isDev
            ? '👑 بيت المطوّر: أعلى مستوى دائماً.'
            : next ? `📊 نقاطك: ${u.points} — تحتاج ${next.min - u.points} نقطة أخرى لتصل إلى «${next.title}».`
                : `📊 نقاطك: ${u.points} — وصلت لأعلى مستوى! 👑`;
        const footMsg = fontOk ? foot : (isDev ? "Developer's house: always max level." : next ? `Points: ${u.points} — need ${next.min - u.points} more for "${next.en}".` : `Points: ${u.points} — max level reached!`);
        const rs = fs.createReadStream(out); rs.on('error', () => {});
        await send(api, { body: footMsg, attachment: rs }, event.threadID, event.messageID);
    } catch (e) {
        console.log('[منزل] ❌ فشل إرسال الصورة:', e.message);
        await send(api, fontOk ? `🏠 بيتك: ${title.ar} (${u.points} نقطة)` : `House: ${title.en} (${u.points} pts)`, event.threadID, event.messageID).catch(() => {});
    } finally {
        fs.unlink(out, () => {});
    }
}

// ═══════════════════════════════════════════════
// 💬 نقاط من الدردشة (رسالة واحدة كل 15 ثانية لكل شخص)
// ═══════════════════════════════════════════════
const lastGain = new Map();
module.exports.onMessage = async ({ event }) => {
    try {
        if (!event || !event.body || !String(event.body).trim()) return false;
        const uid = String(event.senderID);
        const now = Date.now();
        if (now - (lastGain.get(uid) || 0) < 15000) return false;
        lastGain.set(uid, now);
        const u = rec(uid);
        u.points += 1;
        dirty = true;
    } catch (e) { /* تجاهل */ }
    return false; // لا تستهلك الرسالة، فقط مراقبة بالخلفية
};

// ═══════════════════════════════════════════════
// 🕹️ الأمر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const uid = String(event.senderID);
    const isDev = !!(cfg && cfg.isAdmin && cfg.isAdmin(uid));
    const reply = (t) => helpers && helpers.reply ? helpers.reply(api, event, t) : send(api, t, event.threadID, event.messageID).catch(() => {});
    const sub = (args[0] || '').trim();
    const name = helpers && helpers.getName ? await helpers.getName(api, uid).catch(() => '') : '';

    if (/^(لون|color)$/i.test(sub)) {
        const want = (args[1] || '').trim();
        const u = rec(uid);
        const lv = levelOf(u.points);
        const unlocked = unlockedColors(isDev ? MAX_LVL + 1 : lv);
        if (!want) return reply(`🎨 الألوان المتاحة لك الآن: ${unlocked.join('، ')}\nمثال: منزل لون ${unlocked[0]}`);
        if (!COLORS[want]) return reply(`❌ لون غير معروف. المتاح: ${COLOR_ORDER.join('، ')}`);
        if (!isDev && !unlocked.includes(want)) return reply(`🔒 هذا اللون يفتح بمستوى أعلى. ألوانك الحالية: ${unlocked.join('، ')}`);
        u.color = want; dirty = true; save();
        return reply(`✅ تم تغيير لون بيتك إلى ${want}. اكتب «منزل» لتشوفه.`);
    }

    if (/^(علم|flag)$/i.test(sub)) {
        const u = rec(uid);
        const lv = levelOf(u.points);
        if (!isDev && lv < 6) return reply('🔒 العلم يحتاج وصولك لمستوى «قصر صغير» (2000 نقطة) ليظهر على برج بيتك.');
        const want = (args[1] || '').trim();
        if (!want) return reply(`🚩 الألوان المتاحة للعلم: ${COLOR_ORDER.join('، ')}`);
        if (!COLORS[want]) return reply(`❌ لون غير معروف. المتاح: ${COLOR_ORDER.join('، ')}`);
        u.flag = want; dirty = true; save();
        return reply(`✅ تم تغيير لون العلم إلى ${want}.`);
    }

    if (/^(ترتيب|top|اعلى)$/i.test(sub)) {
        const list = Object.entries(db.users).sort((a, b) => b[1].points - a[1].points).slice(0, 10);
        if (!list.length) return reply('لا يوجد بيوت بعد.');
        const lines = await Promise.all(list.map(async ([id, u], i) => {
            const n = helpers && helpers.getName ? await helpers.getName(api, id).catch(() => id) : id;
            return `${i + 1}. ${n} — ${LEVELS[levelOf(u.points)].title} (${u.points} نقطة)`;
        }));
        return reply(`🏆 أفضل البيوت:\n${lines.join('\n')}`);
    }

    if (/^(مساعدة|help)$/i.test(sub)) {
        return reply('🏠 منزل: يكبر بيتك تلقائياً كل ما تكتب (نقطة كل 15 ثانية).\nمنزل — يعرض بيتك\nمنزل لون <اسم>\nمنزل علم <اسم>\nمنزل ترتيب');
    }

    return sendCard(api, event, { uid, isDev, name });
};

module.exports._test = { levelOf, featuresOf, unlockedColors, LEVELS, COLORS, renderHouse, rec, db };
