const fs = require('fs-extra');
const path = require('path');
const os = require('os');
const axios = require('axios');

const DB_DIR = path.join(__dirname, '..', '..', 'Heba_DB');
const DB_FILE = path.join(DB_DIR, 'voice_chat.json');
fs.ensureDirSync(DB_DIR);

// ═══════════════════════════════════════════════
// 🎙️ المزود النشط
// ═══════════════════════════════════════════════
const PROVIDER = (process.env.VOICE_PROVIDER || 'elevenlabs').toLowerCase();

// ═══════════════════════════════════════════════
// 🎭 الأصوات
// ═══════════════════════════════════════════════
const VOICE_PRESETS = {
    1: {
        name: "ميرا العادية",
        emoji: "🎙️",
        elevenlabs: { voiceId: process.env.VOICE_AR_NORMAL || "EXAVITQu4vr4xnSDxMaL" },
        fish: { voiceId: "" },
        edge: { voice: "ar-EG-SalmaNeural", lang: "ar-EG", rate: "+0%", pitch: "+0Hz" },
        description: "صوت عربي طبيعي"
    },
    2: {
        name: "ميرا الحماسية",
        emoji: "🔥",
        elevenlabs: { voiceId: process.env.VOICE_AR_ENERGETIC || "pNInz6obpgDQGcFmaJgB" },
        fish: { voiceId: "" },
        edge: { voice: "ar-EG-SalmaNeural", lang: "ar-EG", rate: "+15%", pitch: "+25Hz" },
        description: "صوت عربي حماسي"
    },
    3: {
        name: "ميرا السعودية",
        emoji: "🇸🇦",
        elevenlabs: { voiceId: process.env.VOICE_AR_SAUDI || "EXAVITQu4vr4xnSDxMaL" },
        fish: { voiceId: "" },
        edge: { voice: "ar-SA-ZariyahNeural", lang: "ar-SA", rate: "+10%", pitch: "+20Hz" },
        description: "صوت سعودي"
    },
    4: {
        name: "ميرا اليابانية (Kano)",
        emoji: "🇯🇵",
        elevenlabs: { voiceId: process.env.VOICE_JA_ANIME || "OSwaPSNdfituxkWcjlkR" },
        fish: { voiceId: process.env.VOICE_JA_FISH || "akairo" },
        edge: { voice: "ja-JP-NanamiNeural", lang: "ja-JP", rate: "+10%", pitch: "+30Hz" },
        description: "أنمي ياباني حماسي 🔥"
    },
    5: {
        name: "ميرا اليابانية الناعمة",
        emoji: "🌸",
        elevenlabs: { voiceId: process.env.VOICE_JA_SOFT || "Xb7hH8MSUJpSbSDYk0k2" },
        fish: { voiceId: "akairo" },
        edge: { voice: "ja-JP-NanamiNeural", lang: "ja-JP", rate: "-5%", pitch: "+10Hz" },
        description: "أنمي ياباني ناعم"
    }
};

// ═══════════════════════════════════════════════
// 💾 DB
// ═══════════════════════════════════════════════
function loadDB() { try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); } catch (e) { return {}; } }
function saveDB(db) { fs.ensureDirSync(DB_DIR); fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2)); }
function getSettings(threadID) { return loadDB()[String(threadID)] || { enabled: false, voice: 1 }; }
function saveSettings(threadID, settings) { const db = loadDB(); db[String(threadID)] = settings; saveDB(db); }

// ═══════════════════════════════════════════════
// 🧹 Clean
// ═══════════════════════════════════════════════
function cleanText(text) {
    return String(text || '')
        .replace(/https?:\/\/\S+/g, ' ')
        .replace(/[*_`#>~|•▪️\[\](){}]/g, ' ')
        .replace(/[\u{1F000}-\u{1FFFF}\u{2600}-\u{27BF}\u{FE0F}\u{200D}]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, 500);
}

// ═══════════════════════════════════════════════
// 🎙️ ElevenLabs
// ═══════════════════════════════════════════════
async function generateElevenLabs(text, preset, out) {
    const key = (process.env.ELEVENLABS_API_KEY || '').trim();
    if (!key) throw new Error('ELEVENLABS_API_KEY مفقود');

    const voiceId = preset.elevenlabs?.voiceId;
    if (!voiceId) throw new Error('voiceId مفقود');

    const model = process.env.ELEVENLABS_MODEL || 'eleven_multilingual_v2';

    const res = await axios.post(
        `https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`,
        {
            text: text,
            model_id: model,
            voice_settings: {
                stability: 0.30,
                similarity_boost: 0.85,
                style: 0.90,
                use_speaker_boost: true
            }
        },
        {
            headers: {
                'xi-api-key': key,
                'Content-Type': 'application/json',
                'Accept': 'audio/mpeg'
            },
            responseType: 'arraybuffer',
            timeout: 60000
        }
    );

    const buf = Buffer.from(res.data);
    if (buf.length < 500) throw new Error('ملف فارغ');
    fs.writeFileSync(out, buf);
    return out;
}

// ═══════════════════════════════════════════════
// 🎙️ Fish Audio
// ═══════════════════════════════════════════════
async function generateFish(text, preset, out) {
    const key = (process.env.FISH_API_KEY || '').trim();
    if (!key) throw new Error('FISH_API_KEY مفقود');

    const voiceId = preset.fish?.voiceId || process.env.FISH_DEFAULT_VOICE;
    if (!voiceId) throw new Error('Fish voiceId مفقود');

    const res = await axios.post(
        'https://api.fish.audio/v1/tts',
        {
            text: text,
            reference_id: voiceId,
            format: 'mp3',
            mp3_bitrate: 128,
            latency: 'normal'
        },
        {
            headers: {
                'Authorization': `Bearer ${key}`,
                'Content-Type': 'application/json',
                'model': process.env.FISH_MODEL || 's3-pro-free'
            },
            responseType: 'arraybuffer',
            timeout: 60000
        }
    );

    const buf = Buffer.from(res.data);
    if (buf.length < 500) throw new Error('ملف فارغ');
    fs.writeFileSync(out, buf);
    return out;
}

// ═══════════════════════════════════════════════
// 🎙️ Edge (احتياطي)
// ═══════════════════════════════════════════════
async function generateEdge(text, preset, out) {
    const { EdgeTTS } = require('node-edge-tts');
    const cfg = preset.edge;
    try {
        const tts = new EdgeTTS({
            voice: cfg.voice, lang: cfg.lang,
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
            rate: cfg.rate, pitch: cfg.pitch,
            timeout: 30000
        });
        await tts.ttsPromise(text, out);
        if (fs.existsSync(out) && fs.statSync(out).size > 500) return out;
    } catch (e) {}
    try {
        const tts = new EdgeTTS({
            voice: cfg.voice, lang: cfg.lang,
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
            timeout: 30000
        });
        await tts.ttsPromise(text, out);
        if (fs.existsSync(out) && fs.statSync(out).size > 500) return out;
    } catch (e) {}
    throw new Error('Edge TTS فشل');
}

// ═══════════════════════════════════════════════
// 🎙️ المولد الرئيسي
// ═══════════════════════════════════════════════
async function generateVoice(text, preset) {
    const out = path.join(os.tmpdir(), `vc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);
    const providers = [];

    if (PROVIDER === 'elevenlabs' && process.env.ELEVENLABS_API_KEY) providers.push(generateElevenLabs);
    if (PROVIDER === 'fish' && process.env.FISH_API_KEY) providers.push(generateFish);
    providers.push(generateEdge);

    let lastErr = null;
    for (const fn of providers) {
        try {
            await fn(text, preset, out);
            if (fs.existsSync(out) && fs.statSync(out).size > 500) {
                console.log(`[صوت] ✅ ${fn.name}`);
                return out;
            }
        } catch (e) {
            lastErr = e;
            console.log(`[صوت] ❌ ${fn.name}: ${e.message}`);
        }
    }
    throw new Error(lastErr?.message || 'تعذر توليد الصوت');
}

// ═══════════════════════════════════════════════
// 🎯 sendVoice (يستدعيها ميرا.js)
// ═══════════════════════════════════════════════
async function sendVoice(api, event, text, threadID, replyTo) {
    const settings = getSettings(threadID);
    if (!settings.enabled) return false;

    const preset = VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];
    const clean = cleanText(text);
    if (!clean) return false;

    let audioPath = null;
    try {
        audioPath = await generateVoice(clean, preset);
        await new Promise(resolve => {
            api.sendMessage(
                { body: '', attachment: fs.createReadStream(audioPath) },
                String(threadID),
                () => { fs.unlink(audioPath, () => {}); resolve(); },
                replyTo
            );
        });
        return true;
    } catch (e) {
        console.error('[صوت] فشل:', e.message);
        if (audioPath && fs.existsSync(audioPath)) fs.unlink(audioPath, () => {});
        return false;
    }
}

// ═══════════════════════════════════════════════
// 🎮 الأمر
// ═══════════════════════════════════════════════
module.exports.config = {
    name: 'صوت',
    aliases: ['voice', 'دردشة_صوتية'],
    description: 'دردشة صوتية مع ميرا',
    usage: 'صوت تفعيل | ايقاف | 1-5 | قائمة | حالة | تجربة [رقم]',
    category: 'ai',
    cooldown: 3,
    adminOnly: false
};

module.exports.run = async ({ api, event, args, helpers }) => {
    const threadID = String(event.threadID);
    const reply = t => helpers.reply(api, event, t);
    const sub = (args[0] || '').toLowerCase();
    const settings = getSettings(threadID);

    if (!sub || sub === 'حالة' || sub === 'status') {
        const preset = VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];
        return reply(
            `🎙️ *الدردشة الصوتية*\n\n` +
            `الحالة: ${settings.enabled ? '✅ مفعّلة' : '❌ متوقفة'}\n` +
            `الصوت: ${preset.emoji} ${preset.name}\n` +
            `المزود: ${PROVIDER}\n` +
            `المفتاح: ${PROVIDER === 'elevenlabs' ? (process.env.ELEVENLABS_API_KEY ? '✅' : '❌') : PROVIDER === 'fish' ? (process.env.FISH_API_KEY ? '✅' : '❌') : '✅ edge'}\n\n` +
            `*الأوامر:*\n` +
            `• صوت تفعيل / ايقاف\n` +
            `• صوت 1-5 — تغيير الصوت\n` +
            `• صوت قائمة — الأصوات\n` +
            `• صوت تجربة [رقم]`
        );
    }

    if (sub === 'تفعيل' || sub === 'on' || sub === 'شغل') {
        settings.enabled = true;
        saveSettings(threadID, settings);
        const preset = VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];
        return reply(
            `✅ *تم تفعيل الدردشة الصوتية*\n\n` +
            `${preset.emoji} الصوت: ${preset.name}\n` +
            `🔧 المزود: ${PROVIDER}\n\n` +
            `⚠️ على Render Free Tier، قد يُفقد التفعيل عند كل deploy. استخدم الكلمات المفتاحية أيضاً:`
            + `\n• .ميرا تكلمي <سؤالك>`
        );
    }

    if (sub === 'ايقاف' || sub === 'إيقاف' || sub === 'off' || sub === 'اطفي') {
        settings.enabled = false;
        saveSettings(threadID, settings);
        return reply('🔇 تم إيقاف الدردشة الصوتية');
    }

    if (sub === 'قائمة' || sub === 'list') {
        const lines = Object.entries(VOICE_PRESETS).map(([k, v]) =>
            `${v.emoji} *${k}* — ${v.name}\n   ${v.description}`
        ).join('\n\n');
        return reply(`🎙️ *الأصوات المتاحة*\n\n${lines}\n\n💡 غيّر: صوت 1-5`);
    }

    if (sub === 'تجربة' || sub === 'test') {
        const testNum = args[1] ? parseInt(args[1]) : settings.voice;
        const preset = VOICE_PRESETS[testNum] || VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];

        const waitId = await new Promise(r => {
            api.sendMessage(
                `🎙️ جاري توليد: ${preset.emoji} ${preset.name}...`,
                threadID, (e, i) => r(i?.messageID || null), event.messageID
            );
        });

        try {
            const audioPath = await generateVoice("مرحباً، أنا ميرا", preset);
            if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }
            await new Promise(r => {
                api.sendMessage(
                    { body: `${preset.emoji} ${preset.name}`, attachment: fs.createReadStream(audioPath) },
                    threadID, () => { fs.unlink(audioPath, () => {}); r(); }, event.messageID
                );
            });
        } catch (e) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e2) {} }
            return reply(`❌ فشل التوليد: ${e.message}`);
        }
        return;
    }

    if (['1', '2', '3', '4', '5'].includes(sub)) {
        const n = parseInt(sub);
        settings.voice = n;
        saveSettings(threadID, settings);
        const preset = VOICE_PRESETS[n];
        return reply(`✅ الصوت: ${preset.emoji} ${preset.name}\n${preset.description}`);
    }

    return reply('❌ اكتب: صوت حالة');
};

module.exports.sendVoice = sendVoice;
module.exports.getSettings = getSettings;
module.exports.VOICE_PRESETS = VOICE_PRESETS;
