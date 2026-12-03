/**
 * .صور [عدد] <ما تبحث عنه> — يرسل صوراً عالية الجودة.
 * ميزة جديدة: تفاعل بـ ❤️ على رسالة البوت لإرسال المزيد من الصور (حتى 5 مرات).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');

let getImages;
try {
    const tteg = require('@tteg/tteg');
    getImages = tteg.getImages || tteg.default?.getImages;
} catch (e) {
    console.log('⚠️ [صور] حزمة @tteg/tteg غير مثبتة، سيتم الاعتماد على Pinterest فقط.');
}

module.exports.config = {
    name: 'صور', aliases: ['images', 'img', 'pics', 'صوره'],
    description: 'يرسل صوراً عالية الجودة (تفاعل بـ ❤️ للمزيد)',
    usage: 'صور [عدد] <كلمة البحث>', category: 'media', cooldown: 20, adminOnly: false
};

const DEFAULT_COUNT = 5, MAX_COUNT = 10, MAX_PARALLEL = 2;
let running = 0;
const BLOCKED = /(porn|porno|sex|xxx|nude|naked|nsfw|hentai|boobs|erotic|سكس|اباحي|إباحي|عاري|عارية|عاريه|جنس|نيك|بورن)/i;

// ═══════════════════════════════════════════════
// 🧠 ذاكرة لحفظ جلسات الصور (للتفاعل بالقلب)
// ═══════════════════════════════════════════════
const activeSessions = new Map(); // messageID -> { query, count, remaining, threadID }

// تنظيف الذاكرة كل ساعة
setInterval(() => {
    const now = Date.now();
    for (const [key, data] of activeSessions) {
        if (now - data.time > 60 * 60 * 1000) activeSessions.delete(key);
    }
}, 10 * 60 * 1000);

// ═══════════════════════════════════════════════
// 🔍 دوال البحث
// ═══════════════════════════════════════════════
async function searchPinterest(query) {
    const url = `https://www.pinterest.com/resource/BaseSearchResource/get/?data=${encodeURIComponent(JSON.stringify({
        options: { query: query, scope: 'pins' }
    }))}`;

    const response = await axios.head(url, {
        headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
            'screen-dpr': '4',
            'x-pinterest-pws-handler': 'www/search/[scope].js',
            'Accept': '*/*',
            'Referer': 'https://www.pinterest.com/'
        },
        timeout: 15000,
        maxRedirects: 0,
        validateStatus: false
    });

    const linkHeader = response.headers.link;
    if (!linkHeader) throw new Error('لا توجد روابط');

    const links = [...linkHeader.matchAll(/<(.*?)>/g)].map(m => m[1]);
    const imageUrls = links.filter(l => l.includes('i.pinimg.com'));

    if (imageUrls.length === 0) throw new Error('لا صور');
    return imageUrls;
}

async function searchUnsplash(query, count) {
    if (!getImages) throw new Error('Unsplash غير متوفر');
    const photos = await getImages(query, { count });
    if (!Array.isArray(photos) || photos.length === 0) throw new Error('لا صور');
    return photos.map(p => p.url).filter(Boolean);
}

// ═══════════════════════════════════════════════
// 🖼️ دالة جلب وإرسال الصور (مشتركة)
// ═══════════════════════════════════════════════
async function fetchAndSendImages({ api, event, query, count, isExtra = false, sessionMsgID = null }) {
    const files = [];
    let imageUrls = [];
    let source = '';

    // 1. جلب الروابط (نضيف كلمات لتحسين الجودة في طلبات الـ "قلب")
    const searchQuery = isExtra ? `${query} aesthetic high quality` : query;

    try {
        imageUrls = await searchPinterest(searchQuery);
        source = 'Pinterest';
    } catch (e) {
        try {
            imageUrls = await searchUnsplash(searchQuery, count);
            source = 'Unsplash';
        } catch (e2) {
            return { error: 'تعذّر جلب الصور من جميع المصادر.' };
        }
    }

    if (!imageUrls || !imageUrls.length) return { error: 'لم أجد صوراً.' };

    // 2. تحميل الصور
    const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    const toDownload = imageUrls.slice(0, count);

    for (let i = 0; i < toDownload.length; i++) {
        try {
            const imgRes = await axios.get(toDownload[i], { responseType: 'arraybuffer', timeout: 15000 });
            const buf = Buffer.from(imgRes.data);
            if (buf.length < 1000) continue;

            let ext = 'jpg';
            if (toDownload[i].includes('.png')) ext = 'png';
            else if (toDownload[i].includes('.webp')) ext = 'webp';

            const f = path.join(os.tmpdir(), `kira-img-${id}-${i}.${ext}`);
            fs.writeFileSync(f, buf);
            files.push(f);
        } catch (e) { }
    }

    if (files.length === 0) return { error: 'تعذّر تحميل الصور.' };

    // 3. الإرسال
    const caption = isExtra 
        ? `🖼️ المزيد من صور «${query}» (المصدر: ${source})`
        : `🖼️ ${query} — ${files.length} صور (المصدر: ${source})`;

    const streams = files.map(f => fs.createReadStream(f));
    const payload = { body: caption, attachment: streams };

    return new Promise((resolve) => {
        api.sendMessage(payload, event.threadID, (err, info) => {
            // تنظيف الملفات
            for (const f of files) fs.unlink(f, () => {});
            if (err) return resolve({ error: 'فشل الإرسال' });
            resolve({ messageID: info.messageID });
        }, sessionMsgID ? sessionMsgID : event.messageID);
    });
}

// ═══════════════════════════════════════════════
// 🚀 الأمر الرئيسي
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers, deco, cfg }) => {
    const reply = t => helpers.reply(api, event, t);
    const p = cfg.getPrefix();

    const words = args.slice();
    let count = DEFAULT_COUNT;
    if (words.length > 1 && /^\d{1,2}$/.test(words[0])) count = Math.min(MAX_COUNT, Math.max(1, parseInt(words.shift(), 10)));
    let q = words.join(' ').replace(/[\u0000-\u001f]/g, ' ').trim();
    
    if (!q && event.type === 'message_reply' && event.messageReply) q = String(event.messageReply.body || '').trim().slice(0, 100);
    if (!q) return reply(deco.warning(`اكتب ما تريد البحث عنه\nمثال: ${p}صور قطط`));
    if (BLOCKED.test(q)) return reply(deco.reject('هذا الطلب غير مسموح'));
    if (running >= MAX_PARALLEL) return reply(deco.warning('البوت مشغول بطلبات أخرى، حاول بعد قليل'));

    running++;
    let wait = null;
    try {
        wait = await reply(deco.infoBox('🖼️ الصور', `جاري البحث عن «${q}»...`));
        
        const result = await fetchAndSendImages({ api, event, query: q, count });
        
        if (result.error) {
            return reply(deco.errorBox(result.error));
        }

        // 💡 حفظ الجلسة في الذاكرة (لكي يعمل تفاعل القلب ❤️)
        activeSessions.set(String(result.messageID), {
            threadID: event.threadID,
            query: q,
            count: count,
            remaining: 5, // الحد الأقصى 5 مرات إضافية
            time: Date.now()
        });

        // إضافة تفاعل تلقائي على رسالة الصور لتنبيه المستخدم
        try { api.setMessageReaction('❤️', result.messageID, () => {}, true); } catch(e) {}

    } catch (e) {
        console.error('[صور] خطأ:', e.message);
        return reply(deco.errorBox('تعذّر البحث الآن.'));
    } finally {
        running--;
        if (wait && wait.messageID && typeof api.unsendMessage === 'function') api.unsendMessage(String(wait.messageID), () => {});
    }
};

// ═══════════════════════════════════════════════
// 📥 التقاط التفاعل (حدث)
// ═══════════════════════════════════════════════
module.exports.onEvent = async ({ api, event }) => {
    // التحقق من أن الحدث هو تفاعل، وأن التفاعل هو قلب أحمر
    if (event.type !== 'message_reaction') return;
    
    const reaction = event.reaction;
    if (reaction !== '❤️' && reaction !== '❤' && reaction !== '😍') return;

    const msgID = String(event.messageID);
    const session = activeSessions.get(msgID);

    // إذا لم تكن الرسالة موجودة في الذاكرة، أو انتهت المحاولات
    if (!session || session.remaining <= 0) {
        if (session && session.remaining <= 0) {
            activeSessions.delete(msgID);
        }
        return;
    }

    // تقليل عدد المحاولات المتبقية
    session.remaining--;

    // إرسال الصور الإضافية (بجودة أعلى)
    const result = await fetchAndSendImages({
        api,
        event: { threadID: session.threadID },
        query: session.query,
        count: session.count, // نفس العدد الذي طلبه سابقاً
        isExtra: true
    });

    // إذا فشل الإرسال، نرجع المحاولة
    if (result.error) {
        session.remaining++;
    } else {
        // التفاعل على رسالة الصور الجديدة أيضاً لتسهيل الاستمرار
        try { api.setMessageReaction('❤️', result.messageID, () => {}, true); } catch(e) {}
        
        // ربط الرسالة الجديدة بنفس الجلسة (حتى إذا تفاعل مع الصور الجديدة، يستمر)
        activeSessions.set(String(result.messageID), {
            ...session,
            time: Date.now() // تحديث الوقت
        });
    }
};
