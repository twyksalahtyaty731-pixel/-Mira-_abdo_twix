const axios = require('axios');
const fs = require('fs-extra');
const path = require('path');
const os = require('os');
const yts = require('youtube-search-api');

module.exports.config = {
    name: 'تنزيل',
    aliases: ['تحميل', 'download', 'song', 'اغنية', 'أغنية', 'اغنيه'],
    description: 'تحميل أغنية كملف صوتي MP3',
    usage: 'تنزيل <اسم الأغنية>',
    category: 'media',
    cooldown: 20,
    adminOnly: false
};

// ═══════════════════════════════════════════════
// 🎯 جلب رابط التحميل من APIs متعددة
// ═══════════════════════════════════════════════
async function getDownloadUrl(videoId) {
    const ytUrl = `https://youtu.be/${videoId}`;

    const apis = [
        // 1) Vreden API
        async () => {
            const r = await axios.get(
                `https://api.vreden.my.id/api/ytmp3?url=${encodeURIComponent(ytUrl)}`,
                { timeout: 15000 }
            );
            const url = r.data?.result?.download?.url || r.data?.result?.url;
            if (!url) throw new Error('no url');
            return { url, title: r.data?.result?.title };
        },

        // 2) Nexoracle API
        async () => {
            const r = await axios.get(
                `https://api.nexoracle.com/downloader/ytmp3?apikey=free&url=${encodeURIComponent(ytUrl)}`,
                { timeout: 15000 }
            );
            const url = r.data?.result?.audio || r.data?.result?.url;
            if (!url) throw new Error('no url');
            return { url, title: r.data?.result?.title };
        },

        // 3) Y2Mate API
        async () => {
            const r = await axios.get(
                `https://api.y2mate.com/convert?url=${encodeURIComponent(ytUrl)}&format=mp3`,
                { timeout: 15000 }
            );
            const url = r.data?.link || r.data?.url;
            if (!url) throw new Error('no url');
            return { url, title: r.data?.title };
        }
    ];

    for (const fn of apis) {
        try {
            const result = await fn();
            if (result?.url) {
                console.log(`[تنزيل] ✅ حصلت على الرابط من API`);
                return result;
            }
        } catch (e) {
            console.log(`[تنزيل] ❌ API فشل: ${e.message}`);
        }
    }
    return null;
}

// ═══════════════════════════════════════════════
// 🎮 الأمر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers }) => {
    const reply = t => helpers.reply(api, event, t);

    const query = args.join(' ').trim();
    if (!query) {
        return reply(
            `⚠️ *اكتب اسم الأغنية*\n\n` +
            `📝 *أمثلة:*\n` +
            `• .تنزيل سيد خليفة\n` +
            `• .تنزيل Shape of You\n` +
            `• .تنزيل ما تيجي نرجع`
        );
    }

    // ═══════════════════════════════════════════════
    // ⏳ رسالة الانتظار
    // ═══════════════════════════════════════════════
    const waitId = await new Promise(resolve => {
        api.sendMessage(
            `🔍 *جاري البحث...*\n\n` +
            `⏳ استنى دقايق ويكون الملف عندك 🧏‍♀️`,
            event.threadID,
            (err, info) => resolve(info?.messageID || null),
            event.messageID
        );
    });

    try {
        // ═══════════════════════════════════════════════
        // 1️⃣ البحث في يوتيوب
        // ═══════════════════════════════════════════════
        let search;
        try {
            search = await yts.GetListByKeyword(query, false, 1);
        } catch (e) {
            console.log('[تنزيل] فشل البحث:', e.message);
        }

        if (!search?.items?.length) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }
            return reply(
                `❌ *ما لقيت نتيجة للبحث:* «${query}»\n\n` +
                `💡 جرّب اسم أوضح أو بالإنجليزية`
            );
        }

        const video = search.items[0];
        const videoId = video.id;
        const title = video.title || query;
        const duration = video.length?.simpleText || '';

        console.log(`[تنزيل] 🎵 ${title} (${videoId})`);

        // ═══════════════════════════════════════════════
        // 2️⃣ جلب رابط التحميل
        // ═══════════════════════════════════════════════
        const dl = await getDownloadUrl(videoId);
        if (!dl?.url) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }
            return reply('❌ *ما قدرت أحمّل الأغنية*\n\n💡 جرب مرة ثانية أو اسم مختلف');
        }

        // ═══════════════════════════════════════════════
        // 3️⃣ تحميل الملف
        // ═══════════════════════════════════════════════
        let buffer;
        try {
            const res = await axios.get(dl.url, {
                responseType: 'arraybuffer',
                timeout: 60000,
                maxContentLength: 25 * 1024 * 1024,
                headers: { 'User-Agent': 'Mozilla/5.0' }
            });
            buffer = Buffer.from(res.data);
        } catch (e) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e2) {} }
            return reply(`❌ *فشل تحميل الملف:* ${e.message}`);
        }

        if (!buffer || buffer.length < 1000) {
            if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }
            return reply('❌ *الملف صغير جداً أو تالف*');
        }

        // ═══════════════════════════════════════════════
        // 4️⃣ حفظ وإرسال
        // ═══════════════════════════════════════════════
        const filePath = path.join(os.tmpdir(), `song_${Date.now()}.mp3`);
        fs.writeFileSync(filePath, buffer);

        if (waitId) { try { api.unsendMessage(waitId); } catch (e) {} }

        const sizeMB = (buffer.length / 1024 / 1024).toFixed(2);

        await new Promise(resolve => {
            api.sendMessage({
                body:
                    `🎵 *${title}*${duration ? `\n⏱️ ${duration}` : ''}\n` +
                    `📦 ${sizeMB} MB\n\n` +
                    `✅ *الملف عندك* 🧏‍♀️`,
                attachment: fs.createReadStream(filePath)
            }, event.threadID, () => {
                fs.unlink(filePath, () => {});
                resolve();
            }, event.messageID);
        });

    } catch (e) {
        if (waitId) { try { api.unsendMessage(waitId); } catch (e2) {} }
        console.error('[تنزيل] خطأ:', e.message);
        return reply(`❌ *حدث خطأ:* ${e.message}`);
    }
};
