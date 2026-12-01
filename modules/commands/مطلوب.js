/**
 * 🤠 مطلوب — بوستر «مطلوب للعدالة» طريف لأي عضو (منشن / رد / أيدي)، للمرح فقط
 * يُرسم محلياً بـ @napi-rs/canvas (بدون API خارجي كان سبب الفشل) والتهمة طريفة وعشوائية.
 *   .مطلوب @فلان     .مطلوب (بالرد على رسالته)     .مطلوب 1000123456789
 * الخط العربي للاسم: يبحث عن assets/welcome-font.ttf أو Heba_DB/welcome-font.ttf أو يحمّل Tajawal تلقائياً (نفس خط أمر ترحيب).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const HEAD = '⌬ ━━ 𝗞𝗜𝗥𝗔 FUN ━━ ⌬';

module.exports.config = {
    name: 'مطلوب',
    aliases: ['wanted'],
    description: 'بوستر «مطلوب للعدالة» طريف لأي عضو (للمرح فقط)',
    usage: 'مطلوب [@منشن | رد | أيدي]',
    category: 'fun',
    cooldown: 5,
    adminOnly: false
};

const CHARGES = [
    'سرقة آخر قطعة بيتزا', 'قراءة الرسائل وعدم الرد عليها', 'الاختفاء من المجموعة بدون إذن',
    'إرسال الستيكرات بكثرة', 'السهر إلى وقت متأخر جداً', 'التأخر عن كل موعد',
    'الضحك في وقت الجد', 'أكل حصة غيره من الحلوى', 'سرقة القلوب بخفة يد',
    'نسيان الرد على «صباح الخير»', 'تغيير صورة البروفايل كل يوم', 'كثرة المزاح الثقيل'
];

// ── الخط العربي (اختياري، لرسم الاسم)
let FONT_STACK = '"Noto Sans Arabic", "Noto Naskh Arabic", "DejaVu Sans", Arial, sans-serif';
let fontPromise = null;
let canvasLib = null;
const getCanvas = () => canvasLib || (canvasLib = require('@napi-rs/canvas'));
const FONT_URLS = () => [
    process.env.WELCOME_FONT_URL,
    'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/tajawal/Tajawal-Bold.ttf',
    'https://raw.githubusercontent.com/google/fonts/main/ofl/tajawal/Tajawal-Bold.ttf'
].filter(Boolean);
const looksLikeFont = (b) => { if (!b || b.length < 20000) return false; const m = b.slice(0, 4).toString('latin1'); return m === '\x00\x01\x00\x00' || m === 'true' || m === 'OTTO' || m === 'ttcf'; };

function ensureFont() {
    if (fontPromise) return fontPromise;
    fontPromise = (async () => {
        let GlobalFonts; try { ({ GlobalFonts } = getCanvas()); } catch (_) { return; }
        if (!GlobalFonts) return;
        const reg = (p) => { try { return !!GlobalFonts.registerFromPath(p, 'WantedAr'); } catch (_) { return false; } };
        const cacheDir = path.join(os.tmpdir(), 'kira-fonts');
        const local = [process.env.WANTED_FONT, process.env.WELCOME_FONT,
            path.join(__dirname, '..', '..', 'assets', 'welcome-font.ttf'),
            path.join(__dirname, '..', '..', 'Heba_DB', 'welcome-font.ttf'),
            path.join(cacheDir, 'welcome-bold.ttf')].filter(Boolean);
        let ok = false;
        for (const p of local) if (fs.existsSync(p) && reg(p)) { ok = true; break; }
        if (!ok) {
            let axios; try { axios = require('axios'); } catch (_) { axios = null; }
            for (const url of axios ? FONT_URLS() : []) {
                try {
                    const res = await axios.get(url, { responseType: 'arraybuffer', timeout: 20000 });
                    const buf = Buffer.from(res.data);
                    if (!looksLikeFont(buf)) continue;
                    fs.mkdirSync(cacheDir, { recursive: true });
                    const dest = path.join(cacheDir, 'welcome-bold.ttf');
                    fs.writeFileSync(dest, buf);
                    if (reg(dest)) { ok = true; break; }
                } catch (_) { /* التالي */ }
            }
        }
        if (ok) FONT_STACK = '"WantedAr", ' + FONT_STACK;
    })().catch(() => {});
    return fontPromise;
}

// ── الرسم (دالة نقية: تقبل ctx فقط، فيمكن اختبارها في أي بيئة)
const W = 800, H = 1040;
const SERIF = 'Georgia, "Times New Roman", "DejaVu Serif", serif';

function fitFont(ctx, text, maxW, size, min, family, weight = 'bold') {
    for (; size > min; size -= 2) { ctx.font = `${weight} ${size}px ${family}`; if (ctx.measureText(text).width <= maxW) return; }
    ctx.font = `${weight} ${min}px ${family}`;
}

function drawPoster(ctx, img, name, fontStack = FONT_STACK) {
    // ورق قديم
    let g = ctx.createLinearGradient(0, 0, W, H);
    g.addColorStop(0, '#ecd9a8'); g.addColorStop(0.55, '#dcc08a'); g.addColorStop(1, '#c9a468');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    g = ctx.createRadialGradient(W / 2, H / 2, H * 0.25, W / 2, H / 2, H * 0.75);
    g.addColorStop(0, 'rgba(120,80,30,0)'); g.addColorStop(1, 'rgba(90,55,20,0.45)');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);

    // إطار مزدوج
    ctx.strokeStyle = '#4b2e12'; ctx.lineWidth = 10; ctx.strokeRect(28, 28, W - 56, H - 56);
    ctx.lineWidth = 3; ctx.strokeRect(48, 48, W - 96, H - 96);

    ctx.fillStyle = '#3b230d'; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    ctx.font = `bold 150px ${SERIF}`; ctx.fillText('WANTED', W / 2, 200);
    ctx.fillRect(110, 228, W - 220, 5);
    ctx.font = `bold 34px ${SERIF}`; ctx.fillText('FOR CRIMES AGAINST FUN', W / 2, 282);

    // الصورة (بلون قديم)
    const px = 160, py = 312, ps = 480;
    ctx.fillStyle = '#4b2e12'; ctx.fillRect(px - 14, py - 14, ps + 28, ps + 28);
    ctx.save(); ctx.beginPath(); ctx.rect(px, py, ps, ps); ctx.clip();
    if (img) {
        const s = Math.min(img.width, img.height);
        ctx.drawImage(img, (img.width - s) / 2, (img.height - s) / 2, s, s, px, py, ps, ps);
        ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = 'rgba(190,140,70,0.75)'; ctx.fillRect(px, py, ps, ps);
        ctx.globalCompositeOperation = 'source-over';
    } else { ctx.fillStyle = '#b79a68'; ctx.fillRect(px, py, ps, ps); }
    ctx.restore();

    // الاسم
    ctx.fillStyle = '#3b230d'; ctx.textAlign = 'center';
    fitFont(ctx, name, W - 200, 66, 30, fontStack);
    let shown = name;
    while (shown.length > 1 && ctx.measureText(shown).width > W - 200) shown = shown.slice(0, -1);
    if (shown !== name) shown += '…';
    ctx.fillText(shown, W / 2, 868);
    ctx.fillRect(110, 892, W - 220, 4);
    ctx.font = `bold 44px ${SERIF}`; ctx.fillText('REWARD  $1,000,000', W / 2, 944);
    ctx.font = `bold 20px ${SERIF}`; ctx.fillStyle = 'rgba(59,35,13,0.6)'; ctx.fillText('KIRA BOT  •  JUST FOR FUN', W / 2, 976);
}

const nameOf = async (api, helpers, uid) => {
    try { const n = await helpers.getName(api, String(uid)); if (n) return String(n).replace(/\s+/g, ' ').trim().slice(0, 40); } catch (_) { /* تجاهل */ }
    return 'مجهول';
};

module.exports.run = async ({ api, event, args = [], helpers }) => {
    const { threadID, messageID, mentions, messageReply } = event;
    const reply = (t) => new Promise((r) => { try { api.sendMessage(t, threadID, () => r(), messageID); } catch (_) { r(); } });

    let targetID = null;
    if (mentions && Object.keys(mentions).length) targetID = Object.keys(mentions)[0];
    else if (event.type === 'message_reply' && messageReply && messageReply.senderID) targetID = String(messageReply.senderID);
    else if (args[0] && /^\d{5,}$/.test(args[0])) targetID = args[0];
    if (!targetID) return reply(`${HEAD}\n\nعليك عمل منشن، أو رد على رسالته، أو كتابة الأيدي للشخص المطلوب`);
    targetID = String(targetID);

    let axios, canvas;
    try { axios = require('axios'); canvas = getCanvas(); } catch (e) { return reply('مكتبة الرسم أو axios غير مثبتة.'); }

    const file = path.join(os.tmpdir(), `wanted_${targetID}_${Date.now()}.png`);
    const cleanup = () => { try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (_) { /* تجاهل */ } };
    try {
        await ensureFont();
        const name = await nameOf(api, helpers, targetID);

        let img = null;
        try {
            const res = await axios.get(`https://graph.facebook.com/${targetID}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`, { responseType: 'arraybuffer', timeout: 15000 });
            img = await canvas.loadImage(Buffer.from(res.data));
        } catch (e) { console.error('[مطلوب] تعذّر جلب الصورة:', e.message); }

        const cv = canvas.createCanvas(W, H);
        const ctx = cv.getContext('2d');
        drawPoster(ctx, img, name, FONT_STACK);
        fs.writeFileSync(file, cv.toBuffer('image/png'));

        const charge = CHARGES[Math.floor(Math.random() * CHARGES.length)];
        const body = `${HEAD}\n\nالمطلوب للعدالة: ${name}\nالتهمة: ${charge}\nالمكافأة: مليون 💰 (وهمية للمرح 😄)`;
        const idx = body.indexOf(name);
        const msg = { body, attachment: fs.createReadStream(file), mentions: idx >= 0 ? [{ tag: name, id: targetID, fromIndex: idx }] : [] };
        await new Promise((resolve) => { try { api.sendMessage(msg, threadID, () => { cleanup(); resolve(); }, messageID); } catch (e) { cleanup(); resolve(); } });
    } catch (e) {
        cleanup();
        console.error('[مطلوب]', e && e.stack || e);
        return reply(`${HEAD}\n\nعذراً، حدث خطأ في رسم البوستر.`);
    }
};

module.exports._test = { drawPoster, W, H };
