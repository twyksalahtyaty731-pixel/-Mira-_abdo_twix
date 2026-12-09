const fs = require('fs');
const path = require('path');

// دالة إيجاد جذر المشروع لحفظ ملف الحظر
function findRoot() {
    let dir = __dirname;
    while (dir !== path.parse(dir).root) {
        if (fs.existsSync(path.join(dir, 'package.json')) || fs.existsSync(path.join(dir, 'index.js'))) {
            return dir;
        }
        dir = path.dirname(dir);
    }
    return path.join(__dirname, '..', '..');
}

const DB_PATH = path.join(findRoot(), 'Heba_DB', 'banned_threads.json');
const getBanned = () => { try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')) || []; } catch { return []; } };
const saveBanned = (arr) => {
    fs.mkdirSync(path.dirname(DB_PATH), { recursive: true });
    fs.writeFileSync(DB_PATH, JSON.stringify(arr, null, 2));
};

// لحفظ جلسات القائمة (لكي نعرف أرقام المجموعات عند الرد)
const listSessions = new Map();

module.exports.config = {
    name: "لاست",
    aliases: ['list_groups', 'المجموعات'],
    version: "1.2.0",
    credits: "تويكس",
    description: "عرض المجموعات والتحكم بها (للمطور فقط)",
    usage: "لاست",
    category: "admin",
    cooldown: 5,
    adminOnly: false, // نتحقق يدوياً لنرد على غير المطور
    override: true
};

const SESSION_TTL = 60 * 60 * 1000;
const ADD_WORDS = ['ضيفني', 'اضفني', 'أضفني', 'ضيفنى', 'ادخلني', 'أدخلني', 'add'];
const TOP = "❛ ━━━━━･ ❪☯❫ ･━━━━━ ❜";

// getThreadList: يدعم نسخ المكتبة التي تُرجع Promise والتي تستعمل callback
const getList = (api) => new Promise((resolve, reject) => {
    let done = false;
    const ok = l => { if (!done) { done = true; resolve(l || []); } };
    const bad = e => { if (!done) { done = true; reject(e); } };
    setTimeout(() => bad(new Error('انتهت مهلة جلب المجموعات')), 30000);
    try {
        const r = api.getThreadList(50, null, ['INBOX'], (e, l) => (e ? bad(e) : ok(l)));
        if (r && typeof r.then === 'function') r.then(ok, bad);
    } catch (e) { bad(e); }
});
const groupsOf = async (api) => (await getList(api)).filter(g => g.isSubscribed && g.isGroup);

const addToGroup = (api, userID, threadID) => new Promise((resolve) => {
    let done = false;
    const fin = e => { if (!done) { done = true; resolve(e || null); } };
    setTimeout(() => fin(new Error('انتهت المهلة، قد تكون الإضافة تمت أو تنتظر موافقة')), 25000);
    try { api.addUserToGroup(String(userID), String(threadID), (err) => fin(err)); }
    catch (e) { fin(e); }
});
const errText = e => String((e && (e.error || e.message)) || e || 'خطأ غير معروف').slice(0, 140);

// يضيف المطور إلى المجموعة ذات الرقم المعطى
async function addMe(api, event, helpers, session, index) {
    const reply = t => helpers.reply(api, event, t);
    const g = session.groups[index];
    if (!g) return reply(`${TOP}\n⚠️ رقـم الـمـجـمـوعـة غـيـر صـحـيـح.`);
    const me = String(event.senderID);
    if ((g.members || []).map(String).includes(me)) return reply(`${TOP}\n✅ أنت موجود أصلاً في هذه المجموعة:\n⪼ ${g.name}`);
    const err = await addToGroup(api, me, g.id);
    if (err) {
        console.log('[لاست] فشل إضافة المطور:', errText(err));
        return reply(`${TOP}\n❌ تعذّرت الإضافة إلى «${g.name}»\nالسبب: ${errText(err)}\n💡 قد تكون المجموعة تمنع الإضافة من الأعضاء، أو أنت غير مسموح بإضافتك من حساب البوت.`);
    }
    return reply(`${TOP}\n✅ تمت إضافتك إلى المجموعة:\n⪼ ${g.name}\n(إن كانت تتطلب موافقة المشرفين فستجد طلباً بانتظارهم)`);
}

module.exports.run = async function({ api, event, helpers, cfg, args }) {
    // 🔒 حماية المطور
    if (!cfg.isAdmin(String(event.senderID))) {
        return helpers.reply(api, event, "من انت ايها الفلاح ؛-؛");
    }

    const topBorder = TOP;
    const botName = "        ま MIRA  ᗷOT ま";

    // مباشرة: .لاست ضيفني 3  (يستعمل آخر قائمة إن وُجدت)
    if (ADD_WORDS.includes(String((args && args[0]) || '').toLowerCase()) && args[1]) {
        const idx = parseInt(args[1], 10) - 1;
        let sess = listSessions.get(String(event.senderID));
        if (!sess || Date.now() - sess.timestamp > SESSION_TTL) {
            try { const list = await groupsOf(api); sess = { groups: list.map(g => ({ id: g.threadID, name: g.name || 'مجموعة بدون اسم', members: g.participantIDs || [] })), timestamp: Date.now() }; }
            catch (e) { return helpers.reply(api, event, "❌ فـشل جـلـب الـمـجـمـوعات."); }
        }
        return addMe(api, event, helpers, sess, idx);
    }
    
    let menuText = `${topBorder}\n${botName}\n${topBorder}\n\n`;
    menuText += `      ⚙️ قـائـمـة الـمـجـمـوعات\n`;
    menuText += `${topBorder}\n\n`;

    try {
        const list = await groupsOf(api);

        let groupid = [], groups = [], i = 1;

        for (const g of list) {
            const nm = g.name || "مجموعة بدون اسم";
            menuText += `${i++}. ${nm}\n`;
            menuText += `⪼ أعـضـاء: ${(g.participantIDs || []).length} | ID: ${g.threadID}\n\n`;
            groupid.push(g.threadID);
            groups.push({ id: g.threadID, name: nm, members: g.participantIDs || [] });
        }

        menuText += `${topBorder}\n`;
        menuText += `💡 رد بـ (خروج أو حظر أو ضيفني) + رقـم الـمـجـمـوعـة\n   مثال: ضيفني 3\n`;
        menuText += `${topBorder}`;

        // إرسال الرسالة وحفظ الجلسة
        api.sendMessage(menuText, event.threadID, (e, info) => {
            if (e) return console.log(e);
            listSessions.set(String(event.senderID), {
                messageID: info.messageID,
                groupid: groupid,
                groups: groups,
                timestamp: Date.now()
            });
        }, event.messageID);

    } catch (err) {
        return helpers.reply(api, event, "❌ فـشل جـلـب الـمـجـمـوعات.");
    }
};

// ═══════════════════════════════════════════════
// 📩 استقبال الردود (عندما يرد المطور برقم المجموعة)
// ═══════════════════════════════════════════════
module.exports.onMessage = async function({ api, event, helpers, cfg }) {
    // التأكد من أن الرسالة هي "رد" 
    if (event.type !== 'message_reply') return false;
    
    const senderID = String(event.senderID);
    if (!listSessions.has(senderID)) return false;

    const body = String(event.body || '').trim();
    const arg = body.split(" ");
    
    if (arg.length < 2) return false;
    
    const action = arg[0];
    const index = parseInt(arg[1]) - 1;
    
    // التأكد أن الكلمة الأولى هي حظر أو خروج
    if (!['حظر', 'خروج', 'غادري', ...ADD_WORDS].includes(action.toLowerCase())) return false;

    const session = listSessions.get(senderID);
    if (!session || Date.now() - session.timestamp > SESSION_TTL) {
        listSessions.delete(senderID);
        helpers.reply(api, event, `${"❛ ━━━━━･ ❪☯❫ ･━━━━━ ❜"}\n⌛ انتهت صلاحية القائمة، اكتب «لاست» من جديد.`);
        return true;
    }
    if (!cfg.isAdmin(senderID)) return false;

    // ➕ إضافتك إلى المجموعة
    if (ADD_WORDS.includes(action.toLowerCase())) {
        await addMe(api, event, helpers, session, index);
        return true;
    }
    const idgr = session.groupid[index];
    const topBorder = "❛ ━━━━━･ ❪☯❫ ･━━━━━ ❜";

    if (!idgr) {
        helpers.reply(api, event, `${topBorder}\n⚠️ رقـم الـمـجـمـوعـة غـيـر صـحـيـح.`);
        return true;
    }

    // 1️⃣ الحظر
    if (action === "حظر") {
        let banned = getBanned();
        if (!banned.includes(String(idgr))) {
            banned.push(String(idgr));
            saveBanned(banned);
        }
        
        // محاولة إيقاف البوت في هذه المجموعة إذا كان نظام power متوفراً
        try { 
            const power = require(path.join(findRoot(), 'utils', 'power'));
            if (power && typeof power.off === 'function') power.off(idgr);
        } catch(e) {}

        helpers.reply(api, event, `${topBorder}\n✅ تـم حـظـر الـمـجـمـوعـة:\n⪼ ${idgr}`);
        return true;
    }

    // 2️⃣ الخروج
    if (action === "خروج" || action === "غادري") {
        api.removeUserFromGroup(api.getCurrentUserID(), idgr, (err) => {
            if (err) return helpers.reply(api, event, `${topBorder}\n❌ فـشل الـخـروج.`);
            helpers.reply(api, event, `${topBorder}\n✅ تـم الـخـروج مـن الـمـجـمـوعـة.`);
        });
        return true;
    }
    
    return true;
};
