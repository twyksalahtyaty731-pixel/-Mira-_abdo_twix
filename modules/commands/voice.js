const fs = require('fs-extra');
const path = require('path');
const os = require('os');

// ═══════════════════════════════════════════════
// 🗂️ المسارات
// ═══════════════════════════════════════════════
const DB_DIR = path.join(__dirname, '..', '..', 'Heba_DB');
const DB_FILE = path.join(DB_DIR, 'voice_chat.json');

fs.ensureDirSync(DB_DIR);

// ═══════════════════════════════════════════════
// 🎙️ الأصوات المتاحة (3 presets)
// ═══════════════════════════════════════════════
const VOICE_PRESETS = {
    1: {
        name: "ميرا العادية",
        emoji: "🎙️",
        voice: "ar-EG-SalmaNeural",
        lang: "ar-EG",
        rate: "+0%",
        pitch: "+0Hz",
        description: "صوت مصري طبيعي وواضح"
    },
    2: {
        name: "ميرا الدلوعة",
        emoji: "🎀",
        voice: "ar-EG-SalmaNeural",
        lang: "ar-EG",
        rate: "+5%",
        pitch: "+20Hz",
        description: "صوت مصري دلوعة وحيوية"
    },
    3: {
        name: "ميرا الناعمة",
        emoji: "🌸",
        voice: "ar-SY-AmanyNeural",
        lang: "ar-SY",
        rate: "-5%",
        pitch: "+10Hz",
        description: "صوت سورية ناعمة وهادئة"
    }
};

// ═══════════════════════════════════════════════
// 💾 قاعدة البيانات
// ═══════════════════════════════════════════════
function loadDB() {
    try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf8')); }
    catch (e) { return {}; }
}

function saveDB(db) {
    fs.ensureDirSync(DB_DIR);
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

function getSettings(threadID) {
    const db = loadDB();
    return db[String(threadID)] || { enabled: false, voice: 1 };
}

function saveSettings(threadID, settings) {
    const db = loadDB();
    db[String(threadID)] = settings;
    saveDB(db);
}

// ═══════════════════════════════════════════════
// 🧹 تنظيف النص من الرموز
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
// 🎙️ توليد الصوت
// ═══════════════════════════════════════════════
async function generateVoice(text, preset) {
    const { EdgeTTS } = require('node-edge-tts');
    const out = path.join(os.tmpdir(), `vc_${Date.now()}_${Math.random().toString(36).slice(2, 6)}.mp3`);

    // المحاولة الأولى: مع rate + pitch
    try {
        const tts = new EdgeTTS({
            voice: preset.voice,
            lang: preset.lang,
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
            rate: preset.rate,
            pitch: preset.pitch,
            timeout: 30000
        });
        await tts.ttsPromise(text, out);

        if (fs.existsSync(out) && fs.statSync(out).size > 500) {
            return out;
        }
    } catch (e) {
        console.log('[صوت] فشل مع rate/pitch، محاولة بدونهم:', e.message);
    }

    // المحاولة الثانية: بدون rate/pitch (احتياطي)
    try {
        const tts = new EdgeTTS({
            voice: preset.voice,
            lang: preset.lang,
            outputFormat: 'audio-24khz-48kbitrate-mono-mp3',
            timeout: 30000
        });
        await tts.ttsPromise(text, out);

        if (fs.existsSync(out) && fs.statSync(out).size > 500) {
            return out;
        }
    } catch (e) {
        console.log('[صوت] فشل احتياطي أيضاً:', e.message);
    }

    throw new Error('تعذر توليد الصوت');
}

// ═══════════════════════════════════════════════
// 🎯 الدالة الرئيسية — يستدعيها ميرا.js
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
                { attachment: fs.createReadStream(audioPath) },
                String(threadID),
                () => {
                    fs.unlink(audioPath, () => {});
                    resolve();
                },
                replyTo
            );
        });

        return true;
    } catch (e) {
        console.error('[صوت] فشل:', e.message);
        if (audioPath && fs.existsSync(audioPath)) {
            fs.unlink(audioPath, () => {});
        }
        return false;
    }
}

// ═══════════════════════════════════════════════
// 🎮 الأمر
// ═══════════════════════════════════════════════
module.exports.config = {
    name: 'صوت',
    aliases: ['voice', 'دردشة_صوتية'],
    description: 'دردشة صوتية مع ميرا — كل رسالة ترد بصوت',
    usage: 'صوت تفعيل | ايقاف | 1/2/3 | قائمة | حالة | تجربة',
    category: 'ai',
    cooldown: 3,
    adminOnly: false
};

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const threadID = String(event.threadID);
    const reply = t => helpers.reply(api, event, t);
    const sub = (args[0] || '').toLowerCase();
    const settings = getSettings(threadID);

    // ─── الحالة ───
    if (!sub || sub === 'حالة' || sub === 'status') {
        const preset = VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];
        return reply(
            `🎙️ **الدردشة الصوتية**\n\n` +
            `الحالة: ${settings.enabled ? '✅ مفعّلة' : '❌ متوقفة'}\n` +
            `الصوت الحالي: ${preset.emoji} ${preset.name}\n` +
            `الوصف: ${preset.description}\n\n` +
            `**الأوامر:**\n` +
            `• صوت تفعيل — تشغيل\n` +
            `• صوت ايقاف — إيقاف\n` +
            `• صوت 1/2/3 — تغيير الصوت\n` +
            `• صوت قائمة — عرض الأصوات\n` +
            `• صوت تجربة [رقم] — اختبار`
        );
    }

    // ─── تفعيل ───
    if (sub === 'تفعيل' || sub === 'on' || sub === 'شغل') {
        settings.enabled = true;
        saveSettings(threadID, settings);
        const preset = VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];
        return reply(
            `✅ **تم تفعيل الدردشة الصوتية!**\n\n` +
            `${preset.emoji} الصوت: ${preset.name}\n` +
            `📝 ${preset.description}\n\n` +
            `من الآن، كل رد لميرا سيكون بصوت!\n` +
            `⚠️ التوليد يستغرق 2-5 ثوانٍ لكل رسالة.`
        );
    }

    // ─── إيقاف ───
    if (sub === 'ايقاف' || sub === 'إيقاف' || sub === 'off' || sub === 'اطفي') {
        settings.enabled = false;
        saveSettings(threadID, settings);
        return reply(`🔇 تم إيقاف الدردشة الصوتية.\nميرا سترد بالنص فقط من الآن.`);
    }

    // ─── قائمة ───
    if (sub === 'قائمة' || sub === 'list') {
        const lines = Object.entries(VOICE_PRESETS).map(([k, v]) =>
            `${v.emoji} **صوت ${k}** — ${v.name}\n   ${v.description}`
        ).join('\n\n');
        return reply(
            `🎙️ **الأصوات المتاحة**\n\n${lines}\n\n` +
            `💡 غيّر بـ: صوت 1 / 2 / 3\n` +
            `🧪 جرّب بـ: صوت تجربة`
        );
    }

    // ─── تجربة ───
    if (sub === 'تجربة' || sub === 'test') {
        const testNum = args[1] ? parseInt(args[1]) : settings.voice;
        const preset = VOICE_PRESETS[testNum] || VOICE_PRESETS[settings.voice] || VOICE_PRESETS[1];

        const waitId = await new Promise(r => {
            api.sendMessage(
                `🎙️ جاري توليد تجربة الصوت: ${preset.emoji} ${preset.name}...`,
                threadID, (e, i) => r(i?.messageID || null), event.messageID
            );
        });

        try {
            const audioPath = await generateVoice("مرحباً، أنا ميرا، كيف يمكنني مساعدتك اليوم؟", preset);
            if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }

            await new Promise(r => {
                api.sendMessage(
                    { body: `${preset.emoji} ${preset.name}`, attachment: fs.createReadStream(audioPath) },
                    threadID,
                    () => { fs.unlink(audioPath, () => {}); r(); },
                    event.messageID
                );
            });
        } catch (e) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e2) {} }
            return reply(`❌ فشل التوليد: ${e.message}`);
        }
        return;
    }

    // ─── تغيير الصوت (1/2/3) ───
    if (['1', '2', '3'].includes(sub)) {
        const voiceNum = parseInt(sub);
        if (!VOICE_PRESETS[voiceNum]) return reply('❌ رقم صوت غير صحيح');
        settings.voice = voiceNum;
        saveSettings(threadID, settings);
        const preset = VOICE_PRESETS[voiceNum];
        return reply(
            `✅ تم تغيير الصوت إلى: ${preset.emoji} ${preset.name}\n\n` +
            `${preset.description}\n\n` +
            `💡 جرب: صوت تجربة`
        );
    }

    return reply('❌ أمر غير معروف. اكتب: صوت حالة');
};

// ═══════════════════════════════════════════════
// 📤 التصدير لـ ميرا.js
// ═══════════════════════════════════════════════
module.exports.sendVoice = sendVoice;
module.exports.getSettings = getSettings;
module.exports.VOICE_PRESETS = VOICE_PRESETS;
module.exports.cleanText = cleanText;
