// 🎙️ ميرا الصوتية: ترسل لها تسجيلاً صوتياً فتفهمه وترد بتسجيل صوتي.
// يحتاج: GROQ_API_KEY في راندر (نفس مفتاح ميرا)، وحزمتي form-data و node-edge-tts (موجودتان في package.json).
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');

module.exports.config = {
    name: 'صوت', aliases: ['ميرا_صوت', 'voice'],
    description: 'تفعيل ردّ ميرا بالصوت على التسجيلات في المجموعة',
    usage: 'صوت تفعيل | صوت ايقاف | صوت حالة',
    category: 'ai', cooldown: 3, adminOnly: false
};

const KEY = () => (process.env.GROQ_API_KEY || '').trim();
const STT_MODEL = process.env.STT_MODEL || 'whisper-large-v3-turbo';
const VOICE = process.env.MIRA_VOICE || 'ar-SA-ZariyahNeural';   // بدائل: ar-IQ-RanaNeural, ar-EG-SalmaNeural
const MAX_SEC = Number(process.env.VOICE_MAX_SEC || 60);
const MAX_BYTES = 8 * 1024 * 1024;
const GAP_MS = 6000;
const TIMEOUT_SEND = 45000;
const DB = path.join(process.cwd(), 'Heba_DB', 'voice_mode.json');

let db = { threads: {} };
try { db = JSON.parse(fs.readFileSync(DB, 'utf8')); if (!db.threads) db.threads = {}; } catch (e) { /* جديد */ }
const save = () => { try { fs.mkdirSync(path.dirname(DB), { recursive: true }); fs.writeFileSync(DB, JSON.stringify(db)); } catch (e) { /* تجاهل */ } };

const lastUse = new Map();
const busy = new Set();
const myVoiceMsgs = new Map();   // معرفات رسائلي الصوتية لنعرف أنهم يردون علي

const withTimeout = (p, ms, label) => Promise.race([p, new Promise((_, rj) => setTimeout(() => rj(new Error(label + ' timeout')), ms))]);
const send = (api, msg, tid, replyTo) => withTimeout(new Promise((res, rej) => {
    try { api.sendMessage(msg, tid, (err, info) => err ? rej(err) : res(info), replyTo); } catch (e) { rej(e); }
}), TIMEOUT_SEND, 'send');

async function download(url) {
    const r = await axios.get(url, { responseType: 'arraybuffer', timeout: 30000, maxContentLength: MAX_BYTES, maxBodyLength: MAX_BYTES });
    return Buffer.from(r.data);
}

async function transcribe(buf) {
    const FormData = require('form-data');
    const fd = new FormData();
    fd.append('file', buf, { filename: 'voice.mp4', contentType: 'audio/mp4' });
    fd.append('model', STT_MODEL);
    fd.append('language', 'ar');
    fd.append('response_format', 'json');
    fd.append('temperature', '0');
    const r = await axios.post('https://api.groq.com/openai/v1/audio/transcriptions', fd, {
        headers: { ...fd.getHeaders(), Authorization: `Bearer ${KEY()}` },
        timeout: 40000, maxBodyLength: Infinity
    });
    return String((r.data && r.data.text) || '').trim();
}

const speakable = (t) => String(t)
    .replace(/https?:\/\/\S+/g, ' ')
    .replace(/[*_`#>~|•▪️\[\](){}]/g, ' ')
    .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/\s+/g, ' ').trim().slice(0, 600);

async function tts(text, out) {
    const { EdgeTTS } = require('node-edge-tts');
    const t = new EdgeTTS({ voice: VOICE, lang: VOICE.slice(0, 5), outputFormat: 'audio-24khz-48kbitrate-mono-mp3', timeout: 20000 });
    await t.ttsPromise(text, out);
}

const isVoice = (a) => a && (a.type === 'audio' || a.type === 'voice' || a.type === 'voice_message' || (a.type === 'file' && /audio|mp4|m4a|ogg|mp3|aac/i.test(a.mimeType || a.contentType || '')) || a.isVoiceMail);

async function handle({ api, event, helpers, cfg }) {
    const tid = String(event.threadID), uid = String(event.senderID);
    const att = (event.attachments || []).find(isVoice);
    const url = att && (att.url || att.playableUrl || att.previewUrl);
    if (!url) { console.log('[ميرا_صوت] ⚠️ تسجيل بلا رابط:', JSON.stringify(att).slice(0, 200)); return; }

    const isDev = !!(cfg && cfg.isAdmin && cfg.isAdmin(uid));
    if (!isDev) {
        const now = Date.now();
        if (now - (lastUse.get(uid) || 0) < GAP_MS) return;
        lastUse.set(uid, now);
    }
    if (busy.has(uid)) return;
    busy.add(uid);

    if (!KEY()) { busy.delete(uid); return send(api, '⚠️ مفتاح GROQ_API_KEY غير مضبوط في راندر.', tid, event.messageID).catch(() => {}); }
    const dur = Number(att.duration || 0);
    if (dur && dur > MAX_SEC * (dur > 1000 ? 1000 : 1)) { busy.delete(uid); return send(api, `التسجيل طويل، خليه أقل من ${MAX_SEC} ثانية 🎙️`, tid, event.messageID).catch(() => {}); }

    try { api.setMessageReaction('🎧', event.messageID, () => {}, true); } catch (e) { /* تجاهل */ }
    const out = path.join(os.tmpdir(), `mira_voice_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);
    try {
        let heard = '';
        try {
            heard = await transcribe(await download(url));
        } catch (e) {
            console.log('[ميرا_صوت] ❌ فشل التفريغ:', (e.response && e.response.data && JSON.stringify(e.response.data).slice(0, 200)) || e.message);
            await send(api, 'ما قدرت أسمع التسجيل، جرب مرة ثانية 🎙️', tid, event.messageID).catch(() => {});
            return;
        }
        if (!heard || heard.length < 2) { await send(api, 'ما فهمت شي من التسجيل، كرره بصوت أوضح 🙉', tid, event.messageID).catch(() => {}); return; }
        console.log(`[ميرا_صوت] 🎧 ${uid}: ${heard.slice(0, 80)}`);

        const mira = require('./ميرا.js');
        const name = isDev ? '' : (helpers && helpers.getName ? await helpers.getName(api, uid).catch(() => '') : '');
        const ai = await mira._test.askAI(heard, { isDev, memKey: `${tid}:${uid}`, name: /^مستخدم \d{4}$/.test(name || '') ? '' : name, voice: true });
        if (!ai.success) { await send(api, ai.error || 'تعذر الرد الآن.', tid, event.messageID).catch(() => {}); return; }

        const say = speakable(ai.text);
        try {
            await withTimeout(tts(say, out), 30000, 'tts');
            if (!fs.existsSync(out) || fs.statSync(out).size < 500) throw new Error('ملف صوت فارغ');
            const rs = fs.createReadStream(out); rs.on('error', () => {});
            const info = await send(api, { body: '', attachment: rs }, tid, event.messageID);
            if (info && info.messageID) myVoiceMsgs.set(String(info.messageID), Date.now());
        } catch (e) {
            console.log('[ميرا_صوت] ❌ فشل الصوت، أرسل نصاً:', e.message);
            await send(api, ai.text, tid, event.messageID).catch(() => {});
        }
    } finally {
        busy.delete(uid);
        fs.unlink(out, () => {});
    }
}

module.exports.onMessage = async (ctx) => {
    try {
        const { event, api } = ctx;
        if (!event || !Array.isArray(event.attachments) || !event.attachments.some(isVoice)) return false;
        const tid = String(event.threadID);
        if (String(event.senderID) === String(api.getCurrentUserID && api.getCurrentUserID())) return false;
        const isPrivate = event.isGroup === false || (event.isGroup === undefined && tid === String(event.senderID));
        const repliedToMe = event.type === 'message_reply' && event.messageReply && (
            myVoiceMsgs.has(String(event.messageReply.messageID)) ||
            String(event.messageReply.senderID) === String(api.getCurrentUserID && api.getCurrentUserID()));
        if (!(isPrivate || repliedToMe || (db.threads[tid] && db.threads[tid].on))) return false;
        await handle(ctx);
        return true;
    } catch (e) {
        console.log('[ميرا_صوت] خطأ:', e.message);
        return false;
    }
};

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const tid = String(event.threadID);
    const reply = (t) => helpers && helpers.reply ? helpers.reply(api, event, t) : api.sendMessage(t, tid, () => {}, event.messageID);
    const sub = (args[0] || 'حالة').trim();
    const t = db.threads[tid] || (db.threads[tid] = { on: false });
    if (/^(تفعيل|شغل|on)$/i.test(sub) || /^(ايقاف|إيقاف|اطفي|off)$/i.test(sub)) {
        let isAdm = !!(cfg && cfg.isAdmin && cfg.isAdmin(String(event.senderID)));
        if (!isAdm) { try { const i = await api.getThreadInfo(tid); isAdm = (i.adminIDs || []).some(a => String(a.id || a) === String(event.senderID)); } catch (e) { /* تجاهل */ } }
        if (!isAdm) return reply('هذا الأمر للمشرفين فقط.');
        t.on = /^(تفعيل|شغل|on)$/i.test(sub); save();
        return reply(t.on ? '🎙️ تم تفعيل الرد الصوتي: أي تسجيل صوتي هنا ترد عليه ميرا بتسجيل.' : '🔇 تم إيقاف الرد الصوتي في هذه المجموعة (ما زالت ترد لمن يرد على تسجيلاتها).');
    }
    return reply(`🎙️ الرد الصوتي في هذه المحادثة: ${t.on ? 'مفعّل' : 'متوقف'}\nفي الخاص يعمل دائماً. في المجموعات: «صوت تفعيل» أو الرد على تسجيل ميرا.\nالصوت الحالي: ${VOICE}\nالمفتاح: ${KEY() ? 'مضبوط ✅' : 'ناقص ❌'}`);
};

module.exports._test = { speakable, isVoice, handle };
