/**
 * .صور [عدد] <ما تبحث عنه> — يرسل صوراً عالية الجودة من Pinterest.
 * مثال: .صور قطط     |     .صور 3 جبال
 * بحث آمن مفعّل دائمًا، ومحظورة الكلمات الإباحية.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');

module.exports.config = {
    name: 'صور', aliases: ['images', 'img', 'pics', 'صوره'],
    description: 'يرسل صوراً عالية الجودة من Pinterest لما تبحث عنه',
    usage: 'صور [عدد] <كلمة البحث>', category: 'media', cooldown: 20, adminOnly: false
};

const DEFAULT_COUNT = 5, MAX_COUNT = 10, MAX_PARALLEL = 2;
let running = 0;
const BLOCKED = /(porn|porno|sex|xxx|nude|naked|nsfw|hentai|boobs|erotic|سكس|اباحي|إباحي|عاري|عارية|عاريه|جنس|نيك|بورن)/i;

// ═══════════════════════════════════════════════
// 🔍 دالة البحث في Pinterest (طريقة HEAD + Link)
// ═══════════════════════════════════════════════
async function searchPinterest(query) {
    const url = `https://www.pinterest.com/resource/BaseSearchResource/get/?data=${encodeURIComponent(JSON.stringify({
        options: { query: query, scope: 'pins' }
    }))}`;

    try {
        const response = await axios.head(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'screen-dpr': '4',
                'x-pinterest-pws-handler': 'www/search/[scope].js',
                'Accept': '*/*',
                'Referer': 'https://www.pinterest.com/'
            },
            timeout: 15000,
            maxRedirects: 0, // لا نريد متابعة أي تحويل
            validateStatus: false // لا نعتبر 403 أو 400 خطأ
        });

        // إذا كان هناك رأس Link، نستخرج الروابط منه
        const linkHeader = response.headers.link;
        if (!linkHeader) {
            throw new Error('لا توجد روابط في استجابة Pinterest');
        }

        // استخراج جميع الروابط بين < >
        const links = [...linkHeader.matchAll(/<(.*?)>/g)].map(m => m[1]);
        
        // تصفية روابط الصور فقط (i.pinimg.com)
        const imageUrls = links.filter(l => l.includes('i.pinimg.com'));

        if (imageUrls.length === 0) {
            throw new Error('لم يتم العثور على صور في الروابط');
        }

        return imageUrls;

    } catch (e) {
        // في حال فشل طريقة HEAD، نجرب طريقة JSON القديمة مع الرؤوس الجديدة
        console.log('[صور] فشل HEAD، جاري تجربة JSON:', e.message);
        
        const jsonUrl = `https://www.pinterest.com/resource/BaseSearchResource/get/?data=${encodeURIComponent(JSON.stringify({
            options: { query: query, scope: 'pins', page_size: 20 }
        }))}`;

        const jsonRes = await axios.get(jsonUrl, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
                'screen-dpr': '4',
                'x-pinterest-pws-handler': 'www/search/[scope].js',
                'Accept': 'application/json',
                'Referer': 'https://www.pinterest.com/'
            },
            timeout: 15000
        });

        const results = jsonRes.data?.resource_response?.data?.results || [];
        const images = [];
        for (const pin of results) {
            const img = pin.images?.orig?.url || pin.images?.['736x']?.url || pin.images?.['474x']?.url;
            if (img && img.includes('i.pinimg.com')) images.push(img);
        }

        if (images.length === 0) {
            throw new Error('فشلت كل الطرق في جلب الصور');
        }
        return images;
    }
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
        wait = await reply(deco.infoBox('🖼️ الصور', `جاري البحث عن «${q}» في Pinterest...`));

        // 1. جلب روابط الصور
        const imageUrls = await searchPinterest(q);
        if (!imageUrls.length) {
            return reply(deco.warning('لم أجد صوراً لهذا البحث، جرّب كلمات أخرى'));
        }

        // 2. تحميل الصور (بحد أقصى count)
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

                const ext = toDownload[i].includes('.png') ? 'png' : 'jpg';
                const f = path.join(os.tmpdir(), `kira-pin-${id}-${i}.${ext}`);
                fs.writeFileSync(f, buf);
                files.push(f);
            } catch (e) {
                // تجاهل الصورة التي فشل تحميلها
            }
        }

        if (files.length === 0) {
            return reply(deco.errorBox('وجدت روابط لكن تعذّر تحميل الصور، جرّب بحثاً آخر'));
        }

        const note = files.length < count ? `\n⚠️ وجدت ${files.length} فقط من ${count}` : '';
        const caption = `🖼️ ${q} — ${files.length === 1 ? 'صورة واحدة' : files.length === 2 ? 'صورتان' : files.length + ' صور'}${note}`;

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
        return reply(deco.errorBox('تعذّر البحث في Pinterest الآن. جرب كلمة أخرى أو حاول لاحقاً.'));
    } finally {
        running--;
        if (wait && wait.messageID && typeof api.unsendMessage === 'function') api.unsendMessage(String(wait.messageID), () => {});
        for (const f of files) fs.unlink(f, () => {});
    }
};
