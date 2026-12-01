/**
 * 🚩 اعلام — تحدي احزر العلم
 * يرسل البوت صورة علم، وتردّ أنت (Reply) على الرسالة باسم الدولة. الجائزة 50 💰 تُضاف لرصيدك (نفس رصيد .رصيد).
 * الصور من flagcdn.com (أعلام ثابتة وموثوقة) بدل روابط pinterest التي تموت.
 * الجائزة لأول عضو يجيب إجابة صحيحة (أي عضو في المجموعة، لا السائل فقط). الألف واللام اختيارية: «جزائر» = «الجزائر».
 * متغيرات اختيارية: FLAGS_REWARD (الجائزة، افتراضي 50)، FLAGS_FIRST_ONLY=1 (أول ردّ يحسم السؤال ولو كان خطأ)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const REWARD = () => (Number(process.env.FLAGS_REWARD) > 0 ? Number(process.env.FLAGS_REWARD) : 50);
const SESSION_TTL = 5 * 60 * 1000;
const FIRST_ONLY = process.env.FLAGS_FIRST_ONLY === '1';   // 1 = أول ردّ (صحيحاً كان أو خطأ) يحسم السؤال
const HEAD = '⌬ ━━━━━━━━━━━━ ⌬\n     🚩 تـحـدي الأعلام\n⌬ ━━━━━━━━━━━━ ⌬';

module.exports.config = {
    name: 'اعلام',
    aliases: ['أعلام', 'علم', 'flags'],
    description: 'تحدي احزر العلم: ردّ على الصورة باسم الدولة واربح رصيداً',
    usage: 'اعلام',
    category: 'games',
    cooldown: 5,
    adminOnly: false
};

// [رمز الدولة ISO, الاسم, ...أسماء بديلة]
const COUNTRIES = [
    ['iq', 'العراق'], ['br', 'البرازيل'], ['ps', 'فلسطين'], ['ma', 'المغرب'], ['so', 'الصومال'],
    ['jp', 'اليابان'], ['dz', 'الجزائر'], ['sy', 'سوريا', 'سورية'], ['ly', 'ليبيا'], ['sa', 'السعودية', 'المملكة العربية السعودية'],
    ['tn', 'تونس'], ['mr', 'موريتانيا'], ['kr', 'كوريا', 'كوريا الجنوبية'], ['cn', 'الصين'], ['ar', 'الارجنتين', 'الأرجنتين'],
    ['ca', 'كندا'], ['fr', 'فرنسا'], ['us', 'امريكا', 'أمريكا', 'الولايات المتحدة', 'الولايات المتحده'], ['lb', 'لبنان'], ['tr', 'تركيا'],
    ['se', 'السويد'], ['eg', 'مصر'], ['sd', 'السودان'], ['ye', 'اليمن'], ['jo', 'الاردن', 'الأردن'],
    ['kw', 'الكويت'], ['qa', 'قطر'], ['ae', 'الامارات', 'الإمارات'], ['om', 'عمان', 'سلطنة عمان'], ['bh', 'البحرين'],
    ['de', 'المانيا', 'ألمانيا'], ['it', 'ايطاليا', 'إيطاليا'], ['es', 'اسبانيا', 'إسبانيا'], ['gb', 'بريطانيا', 'انجلترا', 'إنجلترا', 'المملكة المتحدة'],
    ['ru', 'روسيا'], ['in', 'الهند'], ['pt', 'البرتغال'], ['nl', 'هولندا'], ['ch', 'سويسرا'],
    ['mx', 'المكسيك'], ['au', 'استراليا', 'أستراليا'], ['za', 'جنوب افريقيا', 'جنوب أفريقيا'], ['ng', 'نيجيريا'], ['ke', 'كينيا'],
    ['et', 'اثيوبيا', 'إثيوبيا'], ['pk', 'باكستان'], ['id', 'اندونيسيا', 'إندونيسيا'], ['my', 'ماليزيا'], ['ir', 'ايران', 'إيران'],
    ['no', 'النرويج'], ['dk', 'الدنمارك'], ['gr', 'اليونان'], ['pl', 'بولندا'], ['ua', 'اوكرانيا', 'أوكرانيا'],
    ['cl', 'تشيلي'], ['co', 'كولومبيا'], ['pe', 'بيرو'], ['cu', 'كوبا'], ['dj', 'جيبوتي'], ['km', 'جزر القمر'],
    ['af', 'افغانستان', 'أفغانستان'], ['al', 'البانيا', 'ألبانيا'], ['ao', 'انغولا', 'أنغولا', 'angola'], ['am', 'ارمينيا', 'أرمينيا'],
    ['az', 'اذربيجان', 'أذربيجان'], ['at', 'النمسا'], ['be', 'بلجيكا'], ['bd', 'بنغلاديش', 'بنجلاديش'], ['by', 'بيلاروسيا', 'روسيا البيضاء'],
    ['bo', 'بوليفيا'], ['ba', 'البوسنة', 'البوسنة والهرسك'], ['bw', 'بوتسوانا'], ['bg', 'بلغاريا'], ['kh', 'كمبوديا'],
    ['cm', 'الكاميرون'], ['cr', 'كوستاريكا'], ['hr', 'كرواتيا'], ['cz', 'التشيك', 'تشيكيا'], ['ec', 'الاكوادور', 'الإكوادور', 'اكوادور'],
    ['sv', 'السلفادور'], ['ee', 'استونيا', 'إستونيا'], ['fi', 'فنلندا'], ['ge', 'جورجيا'], ['gh', 'غانا'],
    ['gt', 'غواتيمالا'], ['hn', 'هندوراس'], ['hu', 'المجر', 'هنغاريا'], ['is', 'ايسلندا', 'آيسلندا'], ['ie', 'ايرلندا', 'أيرلندا'],
    ['jm', 'جامايكا'], ['kz', 'كازاخستان'], ['kg', 'قيرغيزستان'], ['la', 'لاوس'], ['lv', 'لاتفيا'],
    ['lt', 'ليتوانيا'], ['mg', 'مدغشقر'], ['ml', 'مالي'], ['mt', 'مالطا'], ['md', 'مولدوفا'],
    ['mn', 'منغوليا'], ['me', 'الجبل الاسود', 'الجبل الأسود'], ['mz', 'موزمبيق'], ['mm', 'ميانمار', 'بورما'], ['np', 'نيبال'],
    ['nz', 'نيوزيلندا', 'نيوزلندا'], ['ni', 'نيكاراغوا'], ['ne', 'النيجر'], ['kp', 'كوريا الشمالية'], ['pa', 'بنما'],
    ['py', 'باراغواي', 'باراجواي'], ['ph', 'الفلبين'], ['rw', 'رواندا'], ['sn', 'السنغال'], ['rs', 'صربيا'],
    ['sg', 'سنغافورة'], ['sk', 'سلوفاكيا'], ['si', 'سلوفينيا'], ['lk', 'سريلانكا'], ['tz', 'تنزانيا'],
    ['th', 'تايلاند', 'تايلند'], ['tg', 'توغو'], ['tt', 'ترينيداد وتوباغو', 'ترينيداد'], ['ug', 'اوغندا', 'أوغندا'], ['uy', 'الاوروغواي', 'الأوروغواي', 'اوروغواي'],
    ['uz', 'اوزبكستان', 'أوزبكستان'], ['ve', 'فنزويلا'], ['vn', 'فيتنام'], ['zm', 'زامبيا'], ['zw', 'زيمبابوي'],
    ['ci', 'ساحل العاج', 'كوت ديفوار'], ['bf', 'بوركينا فاسو'], ['er', 'اريتريا', 'إريتريا'], ['tm', 'تركمانستان'], ['tj', 'طاجيكستان'],
    ['bt', 'بوتان'], ['bn', 'بروناي'], ['mv', 'المالديف', 'جزر المالديف'], ['cy', 'قبرص'], ['mk', 'مقدونيا', 'مقدونيا الشمالية'],
    ['do', 'الدومينيكان', 'جمهورية الدومينيكان'], ['ht', 'هايتي'], ['gy', 'غيانا'], ['sr', 'سورينام'], ['ls', 'ليسوتو'],
    ['na', 'ناميبيا'], ['mu', 'موريشيوس'], ['ga', 'الغابون'], ['gn', 'غينيا'], ['sl', 'سيراليون'],
    ['lr', 'ليبيريا'], ['gm', 'غامبيا'], ['bi', 'بوروندي'], ['mw', 'ملاوي'], ['ss', 'جنوب السودان'],
    ['ge', 'جورجيا'], ['bz', 'بليز'], ['bs', 'الباهاما', 'جزر البهاما'], ['bb', 'بربادوس'], ['cv', 'الرأس الاخضر', 'الرأس الأخضر', 'كاب فيردي'],
    ['gq', 'غينيا الاستوائية', 'غينيا الإستوائية'], ['sz', 'اسواتيني', 'إسواتيني', 'سوازيلاند'], ['st', 'ساو تومي وبرينسيب', 'ساو تومي'], ['tl', 'تيمور الشرقية', 'تيمور'], ['pg', 'بابوا غينيا الجديدة', 'بابوا']
].filter((c, i, a) => a.findIndex((x) => x[0] === c[0]) === i)
  .map(([code, name, ...alts]) => ({ code, name, answers: [name, ...alts] }));

const norm = (s) => String(s || '')
    .toLowerCase()
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
    .replace(/[.,!?؟،:;"'()«»\-]/g, ' ')
    .replace(/\s+/g, ' ').trim()
    .replace(/^دوله /, '').replace(/(^| )ال(?=\S)/g, '$1');

const sessions = new Map();   // معرّف رسالة العلم -> { uid, tid, c, at }

function purge() {
    const now = Date.now();
    for (const [k, v] of sessions) if (now - v.at > SESSION_TTL) sessions.delete(k);
    if (sessions.size > 300) sessions.delete(sessions.keys().next().value);
}

module.exports.run = async ({ api, event, helpers }) => {
    const { threadID, messageID, senderID } = event;
    const reply = (t) => new Promise((r) => { try { api.sendMessage(t, threadID, () => r(), messageID); } catch (_) { r(); } });

    let axios; try { axios = require('axios'); } catch (_) { return reply('مكتبة axios غير مثبتة.'); }
    const c = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    const file = path.join(os.tmpdir(), `flag_${senderID}_${Date.now()}.png`);
    const cleanup = () => { try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (_) { /* تجاهل */ } };

    try {
        const res = await axios.get(`https://flagcdn.com/w320/${c.code}.png`, { responseType: 'arraybuffer', timeout: 15000 });
        const buf = Buffer.from(res.data);
        if (buf.length < 200) throw new Error('صورة غير صالحة');
        fs.writeFileSync(file, buf);
    } catch (e) {
        cleanup();
        console.error('[اعلام] تعذّر جلب العلم:', e.message);
        return reply('⪼ حـدث خـطأ فـي جـلـب الـصورة، جرّب مرة أخرى.');
    }

    await new Promise((resolve) => {
        try {
            api.sendMessage(
                { body: `${HEAD}\n\n⪼ مـا اسـم عـلـم هـذه الـدولة؟\n↩️ ردّ على هذه الرسالة بالاسم`, attachment: fs.createReadStream(file) },
                threadID,
                (err, info) => {
                    cleanup();
                    if (!err && info && info.messageID) {
                        purge();
                        sessions.set(String(info.messageID), { uid: String(senderID), tid: String(threadID), c, at: Date.now() });
                    }
                    resolve();
                },
                messageID
            );
        } catch (e) { cleanup(); resolve(); }
    });
};

// الإجابة: ردّ على رسالة العلم (بدون بادئة)
module.exports.onMessage = async ({ api, event, states, helpers }) => {
    try {
        if (!event || event.type !== 'message_reply' || !event.messageReply || !event.body) return false;
        const key = String(event.messageReply.messageID);
        const s = sessions.get(key);
        if (!s) return false;
        if (Date.now() - s.at > SESSION_TTL) { sessions.delete(key); return false; }
        if (String(event.threadID) !== s.tid) return false;
        const who = String(event.senderID);                     // أي عضو يردّ: الجائزة لأول من يصيب

        const ok = s.c.answers.some((a) => norm(a) === norm(event.body));
        if (!ok) {
            if (FIRST_ONLY) {                                   // الوضع الصارم: أول ردّ يحسم السؤال
                sessions.delete(key);
                try { api.unsendMessage(key, () => {}); } catch (_) { /* تجاهل */ }
                api.sendMessage(`${HEAD}\n\n❌ إجابة خاطئة.\n⪼ الإجابة هي: ${s.c.name}`, event.threadID, (err, info) => {
                    if (info && info.messageID) setTimeout(() => { try { api.unsendMessage(String(info.messageID), () => {}); } catch (_) { /* تجاهل */ } }, 6000).unref();
                }, event.messageID);
                return true;
            }
            s.tried = s.tried || new Set();
            if (s.tried.has(who)) return true;                  // محاولة واحدة لكل شخص
            s.tried.add(who);
            api.sendMessage('❌ خطأ، جرّب غيرك أو ردّ على السؤال بإجابة أخرى لاحقاً.', event.threadID, () => {}, event.messageID);
            return true;
        }

        sessions.delete(key);                                   // أول إجابة صحيحة تُغلق السؤال (قبل أي انتظار حتى لا يفوز اثنان)
        try { api.unsendMessage(key, () => {}); } catch (_) { /* تجاهل */ }
        const gain = REWARD();
        try { const d = states.getData(who); d.points = (Number(d.points) || 0) + gain; states.saveData(who, d); } catch (e) { console.error('[اعلام] الرصيد:', e.message); }
        let name = '';
        try { if (helpers && helpers.getName) name = await helpers.getName(api, who); } catch (_) { /* تجاهل */ }
        const text = `${HEAD}\n\n✅ ${name ? name + '، ' : ''}أحسنت! الإجابة صحيحة (${s.c.name}).\n⪼ الجائزة: ${gain} 💰`;
        api.sendMessage(text, event.threadID, (err, info) => {
            if (info && info.messageID) setTimeout(() => { try { api.unsendMessage(String(info.messageID), () => {}); } catch (_) { /* تجاهل */ } }, ok ? 5000 : 6000).unref();
        }, event.messageID);
        return true;
    } catch (e) { console.error('[اعلام]', e); return false; }
};

module.exports._test = { COUNTRIES, norm };
