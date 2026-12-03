/**
 * ⚽ جزاء — ركلة جزاء متحركة بصورتك أنت (GIF): تسدد وإما تسجّل أو يتصدّى الحارس أو تخرج الكرة.
 *   .جزاء              تسديد (بعد الأمر اكتب 1 يسار / 2 وسط / 3 يمين، أو ردّ على رسالة البوت)
 *   .جزاء @فلان        نفس الشيء وصورة الحارس هي صورة فلان (أو بالرد على رسالته)
 * الرسوم تُصنع محلياً بـ @napi-rs/canvas ويُرمَّز الـ GIF بدون أي مكتبة إضافية.
 * الجائزة عند التسجيل: 30 (غيّرها بالمتغير PENALTY_REWARD).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const HEAD = '⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ GAMES ━━ ⌬';
module.exports.config = {
    name: 'جزاء', aliases: ['penalty', 'ركلة', 'بنالتي'],
    description: 'ركلة جزاء متحركة بصورتك: تسجّل أو تُصَدّ أو تضيع',
    usage: 'جزاء [@الحارس]', category: 'games', cooldown: 6, adminOnly: false,
    override: true      // يحلّ محلّ أي أمر «جزاء» قديم بنفس الاسم (يتطلب main.js المحدّث)
};

const W = 480, H = 300, FRAMES = 30;
const REWARD = () => Number(process.env.PENALTY_REWARD) || 30;
const SESSION_MS = 90 * 1000;
const MISS_CHANCE = 0.15;
const SIDES = ['L', 'C', 'R'];
const SIDE_NAME = { L: 'اليسار', C: 'الوسط', R: 'اليمين' };

let canvasLib = null;
const getCanvas = () => canvasLib || (canvasLib = require('@napi-rs/canvas'));

// ───────────── الخط (اختياري لكتابة هدف/تصدّي) ─────────────
let FONT = 'sans-serif', fontOk = false, fontPromise = null;
function ensureFont() {
    if (fontPromise) return fontPromise;
    fontPromise = (async () => {
        let GlobalFonts; try { ({ GlobalFonts } = getCanvas()); } catch (_) { return; }
        if (!GlobalFonts) return;
        const cacheDir = path.join(os.tmpdir(), 'kira-fonts');
        const local = [process.env.WELCOME_FONT, path.join(__dirname, '..', '..', 'assets', 'welcome-font.ttf'),
            path.join(__dirname, '..', '..', 'Heba_DB', 'welcome-font.ttf'), path.join(cacheDir, 'welcome-bold.ttf')].filter(Boolean);
        const reg = p => { try { return !!GlobalFonts.registerFromPath(p, 'PenAr'); } catch (_) { return false; } };
        for (const p of local) if (fs.existsSync(p) && reg(p)) { fontOk = true; break; }
        if (!fontOk) {
            let axios; try { axios = require('axios'); } catch (_) { return; }
            for (const url of ['https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tajawal/Tajawal-Bold.ttf', 'https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-Bold.ttf']) {
                try {
                    const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 15000 });
                    const b = Buffer.from(r.data); if (b.length < 20000) continue;
                    fs.mkdirSync(cacheDir, { recursive: true });
                    const dest = path.join(cacheDir, 'welcome-bold.ttf'); fs.writeFileSync(dest, b);
                    if (reg(dest)) { fontOk = true; break; }
                } catch (_) { /* التالي */ }
            }
        }
        if (fontOk) FONT = '"PenAr", sans-serif';
    })().catch(() => {});
    return fontPromise;
}

// ═══════════════ مرمّز GIF بدون مكتبات ═══════════════
function medianCut(pixels, n) {          // pixels: مصفوفة [r,g,b]
    let boxes = [pixels];
    while (boxes.length < n) {
        let bi = -1, bestRange = 0, bestCh = 0;
        boxes.forEach((b, i) => {
            if (b.length < 2) return;
            for (let c = 0; c < 3; c++) {
                let lo = 255, hi = 0; for (const p of b) { if (p[c] < lo) lo = p[c]; if (p[c] > hi) hi = p[c]; }
                if (hi - lo > bestRange) { bestRange = hi - lo; bi = i; bestCh = c; }
            }
        });
        if (bi < 0) break;
        const b = boxes[bi].sort((x, y) => x[bestCh] - y[bestCh]);
        const mid = b.length >> 1;
        boxes.splice(bi, 1, b.slice(0, mid), b.slice(mid));
    }
    return boxes.map(b => {
        if (!b.length) return [0, 0, 0];
        let r = 0, g = 0, bl = 0; for (const p of b) { r += p[0]; g += p[1]; bl += p[2]; }
        return [Math.round(r / b.length), Math.round(g / b.length), Math.round(bl / b.length)];
    });
}
function lzw(indices, minCode) {
    const clear = 1 << minCode, eoi = clear + 1;
    let codeSize = minCode + 1, next = eoi + 1;
    const dict = new Map(), out = [];
    let cur = 0, bits = 0;
    const emit = c => { cur |= c << bits; bits += codeSize; while (bits >= 8) { out.push(cur & 255); cur >>>= 8; bits -= 8; } };
    emit(clear);
    let prefix = indices[0];
    for (let i = 1; i < indices.length; i++) {
        const k = indices[i], key = prefix * 256 + k, f = dict.get(key);
        if (f !== undefined) { prefix = f; continue; }
        emit(prefix);
        if (next === 4096) { emit(clear); dict.clear(); codeSize = minCode + 1; next = eoi + 1; }
        else { if (next >= (1 << codeSize)) codeSize++; dict.set(key, next++); }
        prefix = k;
    }
    emit(prefix); emit(eoi);
    if (bits > 0) out.push(cur & 255);
    return Buffer.from(out);
}
// frames: [{ data: Uint8ClampedArray RGBA, delay: سنتي ثانية }]
function encodeGif(frames, w, h) {
    // لوحة ألوان عامة من عيّنة كل الإطارات
    const sample = [];
    for (const f of frames) { const step = Math.max(1, Math.floor((w * h) / 2500)); for (let i = 0; i < w * h; i += step) sample.push([f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]]); }
    const pal = medianCut(sample, 256); while (pal.length < 256) pal.push([0, 0, 0]);
    const cache = new Map();
    const nearest = (r, g, b) => {
        const key = ((r >> 3) << 10) | ((g >> 3) << 5) | (b >> 3);
        let v = cache.get(key); if (v !== undefined) return v;
        const rr = (r >> 3 << 3) + 4, gg = (g >> 3 << 3) + 4, bb = (b >> 3 << 3) + 4;
        let best = 0, bd = 1e9;
        for (let i = 0; i < 256; i++) { const d = (pal[i][0] - rr) ** 2 + (pal[i][1] - gg) ** 2 + (pal[i][2] - bb) ** 2; if (d < bd) { bd = d; best = i; } }
        cache.set(key, best); return best;
    };
    const parts = [];
    const lsd = Buffer.alloc(7); lsd.writeUInt16LE(w, 0); lsd.writeUInt16LE(h, 2); lsd[4] = 0xF7;
    parts.push(Buffer.from('GIF89a'), lsd, Buffer.from(pal.flat()));
    parts.push(Buffer.from([0x21, 0xFF, 0x0B, ...Buffer.from('NETSCAPE2.0'), 0x03, 0x01, 0x00, 0x00, 0x00]));
    for (const f of frames) {
        const idx = new Uint8Array(w * h);
        for (let i = 0; i < w * h; i++) idx[i] = nearest(f.data[i * 4], f.data[i * 4 + 1], f.data[i * 4 + 2]);
        const gce = Buffer.from([0x21, 0xF9, 0x04, 0x04, f.delay & 255, f.delay >> 8, 0, 0]);
        const idesc = Buffer.alloc(10); idesc[0] = 0x2C; idesc.writeUInt16LE(w, 5); idesc.writeUInt16LE(h, 7);
        const data = lzw(idx, 8), blocks = [Buffer.from([8])];
        for (let i = 0; i < data.length; i += 255) { const c = data.slice(i, i + 255); blocks.push(Buffer.from([c.length]), c); }
        blocks.push(Buffer.from([0]));
        parts.push(gce, idesc, ...blocks);
    }
    parts.push(Buffer.from([0x3B]));
    return Buffer.concat(parts);
}

// ═══════════════ الرسم ═══════════════
const SPOT = { x: 240, y: 208 };
const TARGET = { L: { x: 160, y: 104 }, C: { x: 240, y: 98 }, R: { x: 320, y: 104 } };
const WIDE = { L: { x: 72, y: 70 }, C: { x: 240, y: 40 }, R: { x: 408, y: 70 } };
const KEEPER_END = { L: { x: 170, y: 124, rot: -1.05 }, C: { x: 240, y: 112, rot: 0 }, R: { x: 310, y: 124, rot: 1.05 } };
const lerp = (a, b, t) => a + (b - a) * t;
const clamp01 = t => Math.max(0, Math.min(1, t));
const ease = t => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

function circleImg(ctx, img, x, y, r, ring, fallback) {
    ctx.save(); ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.closePath(); ctx.clip();
    if (img) ctx.drawImage(img, x - r, y - r, r * 2, r * 2);
    else { ctx.fillStyle = fallback || '#c9a27a'; ctx.fillRect(x - r, y - r, r * 2, r * 2); ctx.fillStyle = '#2b2118'; ctx.beginPath(); ctx.arc(x - r * .35, y - r * .15, r * .1, 0, 7); ctx.arc(x + r * .35, y - r * .15, r * .1, 0, 7); ctx.fill(); ctx.lineWidth = r * .08; ctx.strokeStyle = '#2b2118'; ctx.beginPath(); ctx.arc(x, y + r * .1, r * .4, 0.2, Math.PI - 0.2); ctx.stroke(); }
    ctx.restore();
    ctx.lineWidth = 3; ctx.strokeStyle = ring; ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.stroke();
}
function drawBall(ctx, x, y, s) {
    const r = 9 * s;
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(x, y + r * 1.1, r * .9, r * .35, 0, 0, 7); ctx.fill();
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.fill();
    ctx.fillStyle = '#222'; ctx.beginPath(); ctx.arc(x, y, r * .38, 0, 7); ctx.fill();
    for (let i = 0; i < 5; i++) { const a = i * 1.2566 + .3; ctx.beginPath(); ctx.arc(x + Math.cos(a) * r * .8, y + Math.sin(a) * r * .8, r * .2, 0, 7); ctx.fill(); }
    ctx.lineWidth = 1; ctx.strokeStyle = '#999'; ctx.beginPath(); ctx.arc(x, y, r, 0, 7); ctx.stroke();
}
function drawKeeper(ctx, kx, ky, rot, img, jump) {
    ctx.save(); ctx.translate(kx, ky); ctx.rotate(rot);
    ctx.strokeStyle = '#f59e0b'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    const up = jump ? -22 : 6;
    ctx.beginPath(); ctx.moveTo(-10, 6); ctx.lineTo(-34, up); ctx.moveTo(10, 6); ctx.lineTo(34, up); ctx.stroke();
    ctx.fillStyle = '#16a34a'; ctx.beginPath(); ctx.arc(-35, up, 7, 0, 7); ctx.arc(35, up, 7, 0, 7); ctx.fill();
    ctx.fillStyle = '#f97316'; ctx.fillRect(-13, 0, 26, 34);
    ctx.fillStyle = '#111'; ctx.fillRect(-13, 34, 26, 10);
    ctx.strokeStyle = '#111'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(-6, 44); ctx.lineTo(-9, 62); ctx.moveTo(6, 44); ctx.lineTo(9, 62); ctx.stroke();
    circleImg(ctx, img, 0, -10, 16, '#f97316', '#d2a679');
    ctx.restore();
}
function drawShooter(ctx, x, y, img, kick) {
    ctx.save();
    ctx.strokeStyle = '#1e3a8a'; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x - 6, y + 52); ctx.lineTo(x - 10, y + 72); ctx.moveTo(x + 6, y + 52); ctx.lineTo(x + (kick ? 34 : 10), y + (kick ? 56 : 72)); ctx.stroke();
    ctx.fillStyle = '#2563eb'; ctx.fillRect(x - 17, y + 18, 34, 36);
    ctx.fillStyle = '#fff'; ctx.fillRect(x - 17, y + 50, 34, 6);
    ctx.strokeStyle = '#2563eb'; ctx.lineWidth = 6; ctx.beginPath(); ctx.moveTo(x - 17, y + 24); ctx.lineTo(x - 30, y + (kick ? 12 : 40)); ctx.moveTo(x + 17, y + 24); ctx.lineTo(x + 30, y + (kick ? 40 : 12)); ctx.stroke();
    circleImg(ctx, img, x, y, 22, '#fbbf24', '#d9b08c');
    ctx.restore();
}
function drawBackground(ctx) {
    const sky = ctx.createLinearGradient(0, 0, 0, 110); sky.addColorStop(0, '#0b1230'); sky.addColorStop(1, '#1d2b64');
    ctx.fillStyle = sky; ctx.fillRect(0, 0, W, 112);
    for (let i = 0; i < 90; i++) { ctx.fillStyle = `hsl(${(i * 47) % 360},60%,${45 + (i % 4) * 8}%)`; ctx.fillRect((i * 37) % W, 6 + ((i * 13) % 40), 4, 4); }
    for (let i = 0; i < 6; i++) { ctx.fillStyle = i % 2 ? '#2f8f3a' : '#37a044'; ctx.fillRect(0, 112 + i * 31.5, W, 32); }
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    ctx.strokeRect(96, 150, 288, 62);                                  // منطقة الجزاء الصغيرة
    ctx.beginPath(); ctx.arc(240, 208, 4, 0, 7); ctx.fillStyle = '#fff'; ctx.fill();
}
function drawGoal(ctx) {
    ctx.fillStyle = 'rgba(0,0,0,.35)'; ctx.fillRect(118, 70, 244, 82);
    ctx.strokeStyle = 'rgba(255,255,255,.28)'; ctx.lineWidth = 1;
    for (let x = 120; x <= 360; x += 12) { ctx.beginPath(); ctx.moveTo(x, 72); ctx.lineTo(x, 150); ctx.stroke(); }
    for (let y = 72; y <= 150; y += 12) { ctx.beginPath(); ctx.moveTo(120, y); ctx.lineTo(360, y); ctx.stroke(); }
}
function drawGoalFrame(ctx) {
    ctx.strokeStyle = '#fff'; ctx.lineWidth = 6; ctx.lineCap = 'square';
    ctx.beginPath(); ctx.moveTo(120, 152); ctx.lineTo(120, 70); ctx.lineTo(360, 70); ctx.lineTo(360, 152); ctx.stroke();
}
function banner(ctx, kind, p) {
    const col = { goal: '#facc15', save: '#38bdf8', miss: '#f87171' }[kind];
    const word = fontOk ? { goal: 'هدف!', save: 'تصدّى الحارس!', miss: 'ضاعت!' }[kind] : { goal: 'GOAL!', save: 'SAVED!', miss: 'MISS!' }[kind];
    const s = lerp(0.3, 1, ease(clamp01(p)));
    ctx.save(); ctx.translate(240, 176); ctx.scale(s, s);
    ctx.fillStyle = 'rgba(0,0,0,.55)'; ctx.beginPath(); ctx.roundRect(-150, -34, 300, 68, 18); ctx.fill();
    ctx.lineWidth = 4; ctx.strokeStyle = col; ctx.stroke();
    ctx.font = `bold 42px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.lineWidth = 6; ctx.strokeStyle = '#000'; ctx.strokeText(word, 0, 2);
    ctx.fillStyle = col; ctx.fillText(word, 0, 2);
    ctx.restore();
}
function confetti(ctx, t) {
    const cols = ['#facc15', '#f87171', '#38bdf8', '#4ade80', '#fff', '#c084fc'];
    for (let i = 0; i < 46; i++) {
        const sx = (i * 97) % W, speed = 40 + (i * 31) % 70;
        const y = ((i * 53) % 90) + t * speed, x = sx + Math.sin(i + t * 6) * 14;
        ctx.fillStyle = cols[i % cols.length]; ctx.fillRect(x, y % H, 6, 9);
    }
}

// outcome: { shot:'L|C|R', keeper:'L|C|R', result:'goal|save|miss' }
function drawFrame(ctx, f, o, imgs) {
    const KICK = 6, FLY = 10, DIVE0 = 7;
    drawBackground(ctx); drawGoal(ctx);

    // الحارس
    const dt = clamp01((f - DIVE0) / 7), e = ease(dt), ke = KEEPER_END[o.keeper];
    const kx = lerp(240, ke.x, e), ky = lerp(116 + Math.sin(f * 1.1) * (f < DIVE0 ? 2 : 0), ke.y, e);
    drawKeeper(ctx, kx, ky, ke.rot * e, imgs.keeper, o.keeper === 'C' && f >= DIVE0);

    // الكرة
    const bt = clamp01((f - KICK) / FLY);
    let end = o.result === 'miss' ? WIDE[o.shot] : TARGET[o.shot];
    if (o.result === 'save') end = { x: lerp(TARGET[o.shot].x, ke.x, 0.85), y: lerp(TARGET[o.shot].y, ke.y, 0.5) };
    let bx = lerp(SPOT.x, end.x, ease(bt)), by = lerp(SPOT.y, end.y, ease(bt)) - Math.sin(Math.PI * bt) * 22;
    let bs = lerp(1, 0.62, bt);
    if (o.result === 'save' && f > KICK + FLY) { const d = f - (KICK + FLY); bx += d * (o.shot === 'L' ? -4 : o.shot === 'R' ? 4 : 2); by += d * d * 1.2; }
    if (o.result === 'goal' && f > KICK + FLY) { const d = f - (KICK + FLY); by += Math.min(d, 3) * 4; }
    if (o.result === 'miss' && f > KICK + FLY) { const d = f - (KICK + FLY); by -= d * 3; bx += (o.shot === 'L' ? -1 : o.shot === 'R' ? 1 : 0) * d * 6; bs *= Math.max(0.3, 1 - d * 0.1); }
    if (o.result === 'goal' || (o.result === 'save' && f <= KICK + FLY + 1)) { /* الكرة داخل الشبكة */ }
    const inFront = !(o.result === 'goal' && bt >= 1);
    if (!inFront) drawBall(ctx, bx, by, bs);
    drawGoalFrame(ctx);
    if (inFront) drawBall(ctx, bx, by, bs);

    // اللاعب
    const rt = clamp01(f / KICK);
    const sx = lerp(150, 200, ease(rt)), sy = lerp(238, 222, ease(rt));
    drawShooter(ctx, sx, sy, imgs.shooter, f >= KICK && f <= KICK + 3);

    // النتيجة
    const resF = KICK + FLY + 2;
    if (f >= resF) {
        if (o.result === 'goal') confetti(ctx, (f - resF) / 8);
        banner(ctx, o.result, (f - resF) / 3);
    }
}

async function renderGif(o, imgs) {
    const canvas = getCanvas();
    const cv = canvas.createCanvas(W, H), ctx = cv.getContext('2d');
    const frames = [];
    for (let f = 0; f < FRAMES; f++) {
        drawFrame(ctx, f, o, imgs);
        const d = ctx.getImageData(0, 0, W, H).data;
        frames.push({ data: d, delay: f === FRAMES - 1 ? 280 : (f < 6 ? 9 : 6) });
    }
    return encodeGif(frames, W, H);
}

// ═══════════════ منطق اللعبة ═══════════════
const pick = a => a[Math.floor(Math.random() * a.length)];
function play(shot) {
    const keeper = pick(SIDES);
    const miss = Math.random() < MISS_CHANCE;
    const result = miss ? 'miss' : (keeper === shot ? 'save' : 'goal');
    return { shot, keeper, result };
}
const sessions = new Map();     // `${tid}:${uid}` -> { at, keeperID }
setInterval(() => { const n = Date.now(); for (const [k, v] of sessions) if (n - v.at > SESSION_MS) sessions.delete(k); }, 60000).unref();

const avCache = new Map();
async function avatar(uid) {
    const c = avCache.get(uid); if (c && Date.now() - c.at < 10 * 60000) return c.img;
    try {
        const axios = require('axios'), canvas = getCanvas();
        const res = await axios.get(`https://graph.facebook.com/${uid}/picture?width=200&height=200&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`, { responseType: 'arraybuffer', timeout: 12000 });
        const img = await canvas.loadImage(Buffer.from(res.data));
        avCache.set(uid, { img, at: Date.now() }); if (avCache.size > 60) avCache.delete(avCache.keys().next().value);
        return img;
    } catch (e) { console.log('[جزاء] تعذّر جلب صورة', uid, e.message); return null; }
}
const send = (api, msg, tid, replyTo, ms = 45000) => new Promise(resolve => {
    let done = false; const t = setTimeout(() => { if (!done) { done = true; resolve({ err: new Error('timeout'), timeout: true }); } }, ms);
    const fin = (err, info) => { if (done) return; done = true; clearTimeout(t); resolve({ err: err || null, info }); };
    try { api.sendMessage(msg, tid, (err, info) => fin(err, info), replyTo); } catch (e) { fin(e); }
});
const nameOf = async (api, helpers, uid) => { try { const n = helpers && helpers.getName ? await helpers.getName(api, String(uid)) : ''; if (n) return String(n).slice(0, 30); } catch (_) { /* تجاهل */ } return 'لاعب'; };

const DIR_WORDS = { '1': 'L', 'يسار': 'L', 'اليسار': 'L', 'شمال': 'L', '2': 'C', 'وسط': 'C', 'الوسط': 'C', 'منتصف': 'C', 'نص': 'C', '3': 'R', 'يمين': 'R', 'اليمين': 'R' };

async function shoot(ctx, shot, keeperID) {
    const { api, event, helpers, states } = ctx;
    const tid = String(event.threadID), uid = String(event.senderID);
    const o = play(shot);
    const file = path.join(os.tmpdir(), `penalty_${uid}_${Date.now()}.gif`);
    const cleanup = () => { try { fs.unlinkSync(file); } catch (_) { /* تجاهل */ } };
    await ensureFont();
    const [shooterImg, keeperImg, name] = await Promise.all([avatar(uid), keeperID ? avatar(keeperID) : null, nameOf(api, helpers, uid)]);

    let reward = 0, line;
    if (o.result === 'goal') {
        reward = REWARD();
        try { const d = states.getData(uid); d.points = (d.points || 0) + reward; states.saveData(uid, d); } catch (e) { reward = 0; console.log('[جزاء] تعذّر إضافة الرصيد:', e.message); }
        line = `🥅 هدف! سدّد ${name} نحو ${SIDE_NAME[shot]} والحارس ذهب إلى ${SIDE_NAME[o.keeper]}!${reward ? `\n💰 الجائزة: +${reward}` : ''}`;
    } else if (o.result === 'save') line = `🧤 تصدّى الحارس! سدّد ${name} نحو ${SIDE_NAME[shot]} وكان الحارس هناك بالضبط.`;
    else line = `😬 ضاعت الكرة! سدّد ${name} نحو ${SIDE_NAME[shot]} لكنها خرجت خارج المرمى.`;
    const body = `${HEAD}\n\n${line}`;

    try {
        fs.writeFileSync(file, await renderGif(o, { shooter: shooterImg, keeper: keeperImg }));
        const idx = body.indexOf(name);
        const msg = { body, attachment: fs.createReadStream(file), mentions: idx >= 0 ? [{ tag: name, id: uid, fromIndex: idx }] : [] };
        const r = await send(api, msg, tid, event.messageID);
        if (r.err) { console.log('[جزاء] فشل إرسال الـ GIF:', r.err && (r.err.error || r.err.message || r.err)); await send(api, body, tid, event.messageID, 20000); }
    } catch (e) {
        console.log('[جزاء] خطأ في الرسم:', e && e.stack || e);
        await send(api, body, tid, event.messageID, 20000);
    } finally { cleanup(); }
}

module.exports.run = async (ctx) => {
    const { api, event, args = [], cfg } = ctx;
    const tid = String(event.threadID), uid = String(event.senderID);
    let keeperID = null;
    if (event.mentions && Object.keys(event.mentions).length) keeperID = Object.keys(event.mentions)[0];
    else if (event.type === 'message_reply' && event.messageReply && event.messageReply.senderID && String(event.messageReply.senderID) !== uid) keeperID = String(event.messageReply.senderID);

    // اتجاه مكتوب مباشرة: .جزاء يمين
    const direct = DIR_WORDS[String(args[0] || '').trim()];
    if (direct) return shoot(ctx, direct, keeperID);

    sessions.set(`${tid}:${uid}`, { at: Date.now(), keeperID });
    const p = cfg && cfg.getPrefix ? cfg.getPrefix() : '.';
    return send(api, `${HEAD}\n\n⚽ أنت أمام الكرة! اختر زاوية التسديد:\n1 ≻ اليسار\n2 ≻ الوسط\n3 ≻ اليمين\n\n✍️ اكتب الرقم (أو يسار / وسط / يمين) خلال ${SESSION_MS / 1000} ثانية${keeperID ? '\n🧤 الحارس: الشخص الذي ذكرته' : ''}\n(أو مباشرة: ${p}جزاء يمين)`, tid, event.messageID, 20000);
};

// إجابة اللاعب بدون بادئة (فقط لصاحب الجلسة)
module.exports.onMessage = async (ctx) => {
    const { event } = ctx;
    const text = String((event && event.body) || '').trim();
    if (!text || text.length > 12) return false;
    const dir = DIR_WORDS[text];
    if (!dir) return false;
    const key = `${event.threadID}:${event.senderID}`;
    const s = sessions.get(key);
    if (!s || Date.now() - s.at > SESSION_MS) return false;
    sessions.delete(key);
    await shoot(ctx, dir, s.keeperID);
    return true;
};

module.exports._test = { drawFrame, renderGif, encodeGif, lzw, play, FRAMES, W, H };
