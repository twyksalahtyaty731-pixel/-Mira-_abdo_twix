/**
 * .صور [عدد] <ما تبحث عنه> — يرسل صوراً عالية الجودة من Pinterest.
 * مثال: .صور قطط     |     .صور 3 جبال
 * بحث آمن مفعّل دائمًا، ومحظورة الكلمات الإباحية.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const axios = require('axios');
const pinterestScraper = require('pinterest-scraper-api');

module.exports.config = {
    name: 'صور', aliases: ['images', 'img', 'pics', 'صوره'],
    description: 'يرسل صوراً عالية الجودة من Pinterest لما تبحث عنه',
    usage: 'صور [عدد] <كلمة البحث>', category: 'media', cooldown: 20, adminOnly: false
};

const DEFAULT_COUNT = 5, MAX_COUNT = 10, MAX_PARALLEL = 2;
let running = 0;
const BLOCKED = /(porn|porno|sex|xxx|nude|naked|nsfw|hentai|boobs|erotic|سكس|اباحي|إباحي|عاري|عارية|عاريه|جنس|نيك|بورن)/i;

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

        // جلب النتائج من Pinterest
        const pinterestImages = await pinterestScraper.searchPinterest(q, count);
        
        if (!pinterestImages || pinterestImages.length === 0) {
            return reply(deco.warning('لم أجد صوراً لهذا البحث على Pinterest، جرّب كلمات أخرى'));
        }

        // تحميل الصور
        const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
        let loadedCount = 0;
        
        for (let i = 0; i < pinterestImages.length && loadedCount < count; i++) {
            const img = pinterestImages[i];
            if (!img.imageUrl) continue;
            
            try {
                const res = await axios.get(img.imageUrl, { responseType: 'arraybuffer', timeout: 15000 });
                const buf = Buffer.from(res.data);
                if (buf.length < 1000) continue; // تجاهل الصور الصغيرة جداً
                
                const ext = img.imageUrl.includes('.png') ? 'png' : 'jpg';
                const f = path.join(os.tmpdir(), `kira-pin-${id}-${loadedCount}.${ext}`);
                fs.writeFileSync(f, buf);
                files.push(f);
                loadedCount++;
            } catch (e) {
                // تجاهل الصورة التي فشل تحميلها
            }
        }

        if (files.length === 0) {
            return reply(deco.errorBox('وجدت نتائج لكن تعذّر تحميل الصور، جرّب بحثاً آخر'));
        }

        const note = files.length < count ? `\n⚠️ وجدت ${files.length} فقط من ${count}` : '';
        const caption = `🖼️ ${q} — ${files.length === 1 ? 'صورة واحدة' : files.length === 2 ? 'صورتان' : files.length + ' صور'}${note}`;
        
        const sendFiles = (list, body) => new Promise(resolve => {
            const streams = list.map(f => { const s = fs.createReadStream(f); s.on('error', () => {}); return s; });
            try { api.sendMessage(body ? { body, attachment: streams } : { attachment: streams }, event.threadID, e => resolve(!e), event.messageID); }
            catch (e) { resolve(false); }
        });

        let ok = await sendFiles(files, caption);
        
        // إذا فشل إرسال الصور معاً، جرب إرسالها واحدة تلو الأخرى
        if (!ok && files.length > 1) {
            let sent = 0;
            for (const f of files) if (await sendFiles([f], sent ? '' : caption)) sent++;
            ok = sent > 0;
        }
        
        if (!ok) await reply(deco.errorBox('تعذّر إرسال الصور، حاول لاحقًا'));
    } catch (e) {
        console.error('[صور] خطأ:', e.message);
        return reply(deco.errorBox('تعذّر البحث في Pinterest الآن، حاول لاحقًا'));
    } finally {
        running--;
        if (wait && wait.messageID && typeof api.unsendMessage === 'function') api.unsendMessage(String(wait.messageID), () => {});
        for (const f of files) fs.unlink(f, () => {});
    }
};
