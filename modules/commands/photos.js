/**
 * .صور [عدد] <ما تبحث عنه> — يرسل صوراً عالية الجودة (Pinterest أو Unsplash كاحتياطي).
 * مثال: .صور قطط     |     .صور 3 جبال
 * بحث آمن مفعّل دائمًا، ومحظورة الكلمات الإباحية.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');

// ═══════════════════════════════════════════════
// 🟢 المصدر الاحتياطي: Unsplash بدون مفتاح API
// ═══════════════════════════════════════════════
let getImages;
try {
    // الحزمة قد تكون مسجلة كـ CommonJS أو ESM، نجرب الطريقتين
    const tteg = require('@tteg/tteg');
    getImages = tteg.getImages || tteg.default?.getImages;
} catch (e) {
    console.log('⚠️ [صور] حزمة @tteg/tteg غير مثبتة، سيتم الاعتماد على Pinterest فقط.');
}

module.exports.config = {
    name: 'صور', aliases: ['images', 'img', 'pics', 'صوره'],
    description: 'يرسل صوراً عالية الجودة من Pinterest أو Unsplash',
    usage: 'صور [عدد] <كلمة البحث>', category: 'media', cooldown: 20, adminOnly: false
};

const DEFAULT_COUNT = 5, MAX_COUNT = 10, MAX_PARALLEL = 2;
let running = 0;
const BLOCKED = /(porn|porno|sex|xxx|nude|naked|nsfw|hentai|boobs|erotic|سكس|اباحي|إباحي|عاري|عارية|عاريه|جنس|نيك|بورن)/i;

// ═══════════════════════════════════════════════
// 🔍 دوال البحث
// ═══════════════════════════════════════════════

// 1. Pinterest (طريقة HEAD + Link)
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
    if (!linkHeader) throw new Error('لا توجد روابط في استجابة Pinterest');

    const links = [...linkHeader.matchAll(/<(.*?)>/g)].map(m => m[1]);
    const imageUrls = links.filter(l => l.includes('i.pinimg.com'));

    if (imageUrls.length === 0) throw new Error('لم يتم العثور على صور في روابط Pinterest');
    return imageUrls;
}

// 2. Unsplash عبر @tteg/tteg (احتياطي)
async function searchUnsplash(query, count) {
    if (!getImages) throw new Error('حزمة @tteg/tteg غير متوفرة');
    const photos = await getImages(query, { count });
    if (!Array.isArray(photos) || photos.length === 0) throw new Error('لم يتم العثور على صور في Unsplash');
    // الحزمة تُرجع كائنات { url, thumb, title }
    return photos.map(p => p.url).filter(Boolean);
}

module.exports.run = async ({ api, event, args, helpers, deco, cfg }) => {
    const reply = t => helpers.reply(api, event, t);
    const p = cfg.getPrefix();

    const words = args.slice();
    let count = DEFAULT_COUNT;
    if (words.length > 1 && /^\d{1,2}$/.test(words[0])) count = Math.min(MAX_COUNT, Math.max(1, parseInt(words.shift(), 10)));
    let q = words.join(' ').replace(/[\u0000-\u001f]/g, ' ').trim();
    if (!q && event.type === 'message_reply' && event.messageReply) q = String(event.messageReply.body || '').trim().slice(0, 100);
    if (!q) return reply(deco.warning(`اكتب ما تريد البحث عنه\nمثال: ${p}صور قطط\nأو: ${p}صور 3 جبال`));
    if (q.length > 100) return reply(deco.warning('كلمة البحث طويلة جدًا'));
    if (BLOCKED.test(q)) return reply(deco.reject('هذا الطلب غير مسموح'));
    if (running >= MAX_PARALLEL) return reply(deco.warning('البوت مشغول بطلبات صور أخرى، حاول بعد قليل'));

    running++;
    const files = [];
    let wait = null;
    try {
        wait = await reply(deco.infoBox('🖼️ الصور', `جاري البحث عن «${q}»...`));

        let imageUrls = [];
        let source = '';

        // ═══════════════════════════════════════════════
        // المحاولة 1: Pinterest
        // ═══════════════════════════════════════════════
        try {
            imageUrls = await searchPinterest(q);
            source = 'Pinterest';
            console.log(`[صور] ✅ تم جلب ${imageUrls.length} رابط من Pinterest`);
        } catch (e) {
            console.log('[صور] ❌ فشل Pinterest، جاري التحويل إلى Unsplash:', e.message);

            // ═══════════════════════════════════════════════
            // المحاولة 2: Unsplash (احتياطي)
            // ═══════════════════════════════════════════════
            try {
                imageUrls = await searchUnsplash(q, count);
                source = 'Unsplash';
                console.log(`[صور] ✅ تم جلب ${imageUrls.length} رابط من Unsplash`);
            } catch (e2) {
                console.error('[صور] ❌ فشل Unsplash أيضاً:', e2.message);
                return reply(deco.errorBox('تعذّر جلب الصور من جميع المصادر. جرب كلمة أخرى أو حاول لاحقاً.'));
            }
        }

        if (!imageUrls.length) return reply(deco.warning('لم أجد صوراً لهذا البحث، جرّب كلمات أخرى'));

        // ═══════════════════════════════════════════════
        // تحميل الصور
        // ═══════════════════════════════════════════════
        const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        const toDownload = imageUrls.slice(0, count);

        for (let i = 0; i < toDownload.length; i++) {
            try {
                const imgRes = await axios.get(toDownload[i], {
                    responseType: 'arraybuffer',
                    timeout: 15000,
                    headers: { 'User-Agent': 'Mozilla/5.0' }
                });
                const buf = Buffer.from(imgRes.data);
                if (buf.length < 1000) continue;

                // تحديد الامتداد
                let ext = 'jpg';
                if (toDownload[i].includes('.png')) ext = 'png';
                else if (toDownload[i].includes('.webp')) ext = 'webp';

                const f = path.join(os.tmpdir(), `kira-img-${id}-${i}.${ext}`);
                fs.writeFileSync(f, buf);
                files.push(f);
            } catch (e) {
                // تجاهل الصورة التي فشل تحميلها والمتابعة
            }
        }

        if (files.length === 0) {
            return reply(deco.errorBox('وجدت روابط لكن تعذّر تحميل الصور، جرّب بحثاً آخر'));
        }

        const note = files.length < count ? `\n⚠️ وجدت ${files.length} فقط من ${count}` : '';
        const caption = `🖼️ ${q} — ${files.length} صور (المصدر: ${source})${note}`;

        const sendFiles = (list, body) => new Promise(resolve => {
            const streams = list.map(f => { const s = fs.createReadStream(f); s.on('error', () => {}); return s; });
            try { api.sendMessage(body ? { body, attachment: streams } : { attachment: streams }, event.threadID, e => resolve(!e), event.messageID); }
            catch (e) { resolve(false); }
        });

        let ok = await sendFiles(files, caption);

        if (!ok && files.length > 1) {
            let sent = 0;
            for (const f of files) if (await sendFiles([f], sent ? '' : caption)) sent++;
            ok = sent > 0;
        }

        if (!ok) await reply(deco.errorBox('تعذّر إرسال الصور، حاول لاحقًا'));

    } catch (e) {
        console.error('[صور] خطأ نهائي:', e.message);
        return reply(deco.errorBox('تعذّر البحث الآن، حاول لاحقاً.'));
    } finally {
        running--;
        if (wait && wait.messageID && typeof api.unsendMessage === 'function') api.unsendMessage(String(wait.messageID), () => {});
        for (const f of files) fs.unlink(f, () => {});
    }
};
