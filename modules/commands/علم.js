/**
 * 🚩 اعلام — تحدي احزر العلم (على طريقة أمر شخصيات)
 * يرسل البوت صورة علم، ومن يكتب اسم الدولة أولاً في المجموعة يربح (بدون رد وبدون بادئة). عند انتهاء الوقت يكشف الإجابة.
 * الصور من flagcdn.com (أعلام ثابتة وموثوقة) بدل روابط pinterest التي تموت.
 * الجائزة لأول عضو يكتب الإجابة الصحيحة (أي عضو، لا السائل فقط). الألف واللام اختيارية: «جزائر» = «الجزائر».
 * .اعلام تلميح → عدد الحروف وأول حرف.
 * متغيرات اختيارية في راندر: FLAGS_REWARD (الجائزة، افتراضي 50)، FLAGS_TIME_S (مهلة الجولة بالثواني، افتراضي 45)
 */
const fs = require('fs');
const os = require('os');
const path = require('path');

const REWARD = () => (Number(process.env.FLAGS_REWARD) > 0 ? Number(process.env.FLAGS_REWARD) : 50);
const TIME_MS = () => (Number(process.env.FLAGS_TIME_S) > 0 ? Number(process.env.FLAGS_TIME_S) : 45) * 1000;
const HEAD = '⌬ ━━━━━━━━━━━━ ⌬\n     🚩 تـحـدي الأعلام\n⌬ ━━━━━━━━━━━━ ⌬';

module.exports.config = {
    name: 'اعلام',
    aliases: ['أعلام', 'علم', 'flags'],
    description: 'تحدي احزر العلم: أول من يكتب اسم الدولة يربح رصيداً',
    usage: 'اعلام [تلميح]',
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

const rounds = new Map();   // threadID -> { c, started, timer, done, hint }
const seen = new Set();     // رسائل سبق فحصها (حدث يصل مرتين)

const sendText = (api, msg, tid, replyTo) => new Promise((resolve) => {
    try { api.sendMessage(msg, tid, (err, info) => resolve({ err, info }), replyTo); } catch (e) { resolve({ err: e }); }
});

module.exports.run = async ({ api, event, args = [], helpers }) => {
    const { threadID, messageID } = event;
    const tid = String(threadID);
    const reply = (t) => sendText(api, t, threadID, messageID);
    const active = rounds.get(tid);
    const sub = String(args[0] || '').toLowerCase();

    if (sub === 'تلميح' || sub === 'hint') {
        if (!active) return reply('⚠️ لا توجد جولة قائمة. اكتب .اعلام لبدء جولة.');
        if (active.hint) return reply('💡 استخدمت التلميح في هذه الجولة بالفعل.');
        active.hint = true;
        const first = active.c.name.replace(/^ال(?=\S)/, '').replace(/\s/g, '');   // بدون «ال» لأن اختيارية
        return reply(`💡 تلميح\n🔤 عدد حروف الاسم: ${first.length}\n🔡 يبدأ بحرف: ${first[0]}`);
    }
    if (active) {
        const left = Math.max(0, Math.ceil((active.started + TIME_MS() - Date.now()) / 1000));
        return reply(`⏳ هناك جولة قائمة، تبقّى ${left} ثانية.\nاكتب اسم الدولة أو .اعلام تلميح`);
    }

    let axios; try { axios = require('axios'); } catch (_) { return reply('مكتبة axios غير مثبتة.'); }
    const c = COUNTRIES[Math.floor(Math.random() * COUNTRIES.length)];
    const round = { c, started: Date.now(), timer: null, done: false, hint: false };
    rounds.set(tid, round);                                      // نحجز الجولة قبل التحميل حتى لا تبدأ جولتان معاً

    const file = path.join(os.tmpdir(), `flag_${tid}_${Date.now()}.png`);
    const cleanup = () => { try { if (fs.existsSync(file)) fs.unlinkSync(file); } catch (_) { /* تجاهل */ } };
    try {
        const res = await axios.get(`https://flagcdn.com/w320/${c.code}.png`, { responseType: 'arraybuffer', timeout: 15000 });
        const buf = Buffer.from(res.data);
        if (buf.length < 200) throw new Error('صورة غير صالحة');
        fs.writeFileSync(file, buf);
    } catch (e) {
        cleanup(); rounds.delete(tid);
        console.error('[اعلام] تعذّر جلب العلم:', e.message);
        return reply('⪼ حـدث خـطأ فـي جـلـب الـصورة، جرّب مرة أخرى.');
    }

    const secs = Math.round(TIME_MS() / 1000);
    const sent = await sendText(api,
        { body: `${HEAD}\n\n⪼ مـا اسـم عـلـم هـذه الـدولة؟\n⏱️ لديكم ${secs} ثانية — اكتبوا الاسم مباشرة\n💡 .اعلام تلميح`, attachment: fs.createReadStream(file) },
        threadID, messageID);
    cleanup();
    if (sent.err) { rounds.delete(tid); return; }
    round.started = Date.now();
    round.timer = setTimeout(async () => {
        if (round.done) return;
        round.done = true;
        if (rounds.get(tid) === round) rounds.delete(tid);
        await sendText(api, `${HEAD}\n\n⏰ انتهى الوقت! لم يعرف أحد الإجابة.\n⪼ العلم هو: ${c.name}`, threadID);
    }, TIME_MS());
    if (round.timer.unref) round.timer.unref();
};

// الإجابات: أي رسالة في المجموعة أثناء الجولة (بدون بادئة وبدون ردّ)
module.exports.onMessage = async ({ api, event, states, helpers }) => {
    try {
        if (!event || (event.type && event.type !== 'message' && event.type !== 'message_reply')) return false;
        if (!event.body || !event.senderID) return false;
        const tid = String(event.threadID);
        const round = rounds.get(tid);
        if (!round || round.done) return false;

        const uid = String(event.senderID);
        try { if (uid === String(api.getCurrentUserID())) return false; } catch (_) { /* تجاهل */ }
        if (event.messageID) {
            if (seen.has(event.messageID)) return false;
            seen.add(event.messageID);
            if (seen.size > 500) seen.delete(seen.values().next().value);
        }
        if (!round.c.answers.some((a) => norm(a) === norm(event.body))) return false;

        if (round.done) return false;
        round.done = true;                                      // أول إجابة صحيحة تُغلق الجولة قبل أي انتظار
        clearTimeout(round.timer);
        rounds.delete(tid);

        const gain = REWARD();
        let bal = null;
        try { const d = states.getData(uid); d.points = (Number(d.points) || 0) + gain; states.saveData(uid, d); bal = d.points; }
        catch (e) { console.error('[اعلام] الرصيد:', e.message); }
        let name = '';
        try { if (helpers && helpers.getName) name = await helpers.getName(api, uid); } catch (_) { /* تجاهل */ }
        name = name || 'اللاعب';

        let text = `${HEAD}\n\n✅ إجابة صحيحة!\n👤 ${name}\n🚩 العلم: ${round.c.name}\n`;
        text += bal !== null ? `💰 +${gain} نقطة\n💳 رصيدك الآن: ${bal}` : '⚠️ تعذّرت إضافة النقاط، أخبر المطور.';
        await sendText(api, { body: text, mentions: [{ tag: name, id: uid }] }, event.threadID, event.messageID);
        return true;
    } catch (e) { console.error('[اعلام]', e); return false; }
};

module.exports._test = { COUNTRIES, norm, rounds };
