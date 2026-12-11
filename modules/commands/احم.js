const fs = require('fs');
const path = require('path');

module.exports.config = {
    name: "احم",
    aliases: ["promote", "رفع"],
    version: "2.0.0",
    credits: "تويكس",
    description: "رفع المسؤولين في المجموعة وإدارة المطورين المساعدين",
    category: "admin",
    usage: "احم | احم اضافة [@منشن/رد] | احم الغاء [@منشن/رد]",
    cooldown: 2,
    adminOnly: false // نتحقق يدوياً لسماح للمساعدين
};

const DB_DIR = path.join(__dirname, '..', '..', 'Heba_DB');
const DEV_FILE = path.join(DB_DIR, 'assistant_devs.json');

// دوال إدارة المساعدين
function loadDevs() {
    try { return JSON.parse(fs.readFileSync(DEV_FILE, 'utf8')); } catch (e) { return []; }
}
function saveDevs(devs) {
    fs.ensureDirSync(DB_DIR);
    fs.writeFileSync(DEV_FILE, JSON.stringify(devs, null, 2));
}

// استخراج الآيدي من المنشن أو الرد
function pickId(event) {
    if (event.type === 'message_reply' && event.messageReply) return String(event.messageReply.senderID);
    if (event.mentions && Object.keys(event.mentions).length > 0) return String(Object.keys(event.mentions)[0]);
    return null;
}

module.exports.run = async ({ api, event, args, cfg }) => {
    const { threadID, senderID, messageID } = event;
    const sender = String(senderID);

    // جلب الصلاحيات
    const isMainDev = cfg.isAdmin(sender);
    const assistantDevs = loadDevs();
    const isAssistant = assistantDevs.includes(sender);

    // 1. التحقق من الصلاحية الأساسية (مطور أو مساعد)
    if (!isMainDev && !isAssistant) {
        return api.sendMessage(
            "⌬ ━━━━━━━━━━━━ ⌬\n⚠️ هـذا الأمـر لـلـمـطـور أو المـسـاعـديـن فـقـط\n⌬ ━━━━━━━━━━━━ ⌬",
            threadID,
            messageID
        );
    }

    const sub = (args[0] || '').toLowerCase();

    // ═══════════════════════════════════════════════
    // 2. إضافة مساعد جديد (احم اضافة)
    // ═══════════════════════════════════════════════
    if (sub === 'اضافة' || sub === 'إضافة' || sub === 'add') {
        // فقط المطور الأساسي يمكنه إضافة مساعدين
        if (!isMainDev) {
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⛔ فـقـط الـمـطـور الأسـاسـي يـمـكـنـه إضـافـة مـسـاعـديـن\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }

        const targetID = pickId(event);
        if (!targetID) {
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⚠️ يـرجـى الـرد عـلـى رسـالـة الـشـخـص أو عـمـل مـنـشـن لـه\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }

        if (cfg.isAdmin(targetID)) {
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⚠️ هـذا الـشـخـص مـطـور أسـاسـي بـالـفـعـل\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }

        if (!assistantDevs.includes(targetID)) {
            assistantDevs.push(targetID);
            saveDevs(assistantDevs);
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n✅ تـم إعـطـاء الـصـلاحـيـات لـلـمـسـتـخـدم بـنـجـاح\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }
        return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⚠️ هـذا الـشـخـص مـسـاعـد بـالـفـعـل\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
    }

    // ═══════════════════════════════════════════════
    // 3. إزالة مساعد (احم الغاء)
    // ═══════════════════════════════════════════════
    if (sub === 'الغاء' || sub === 'إلغاء' || sub === 'remove') {
        if (!isMainDev) {
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⛔ فـقـط الـمـطـور الأسـاسـي يـمـكـنـه إزالـة مـسـاعـديـن\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }

        const targetID = pickId(event);
        if (!targetID) {
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⚠️ يـرجـى الـرد عـلـى رسـالـة الـشـخـص أو عـمـل مـنـشـن لـه\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }

        if (assistantDevs.includes(targetID)) {
            const newDevs = assistantDevs.filter(id => id !== targetID);
            saveDevs(newDevs);
            return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n✅ تـم سـحـب الـصـلاحـيـات مـن الـمـسـتـخـدم\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
        }
        return api.sendMessage("⌬ ━━━━━━━━━━━━ ⌬\n⚠️ هـذا الـشـخـص لـيـس مـسـاعـداً\n⌬ ━━━━━━━━━━━━ ⌬", threadID, messageID);
    }

    // ═══════════════════════════════════════════════
    // 4. رفع المستخدم (المطور أو المساعد) إلى أدمن
    // ═══════════════════════════════════════════════
    return api.changeAdminStatus(threadID, sender, true, (err) => {
        if (err) {
            return api.sendMessage(
                "⌬ ━━━━━━━━━━━━ ⌬\n❌ يـرجـى رفـع الـبـوت أولاً (تأكد أن البوت أدمن)\n⌬ ━━━━━━━━━━━━ ⌬",
                threadID,
                messageID
            );
        }

        return api.sendMessage(
            "⌬ ━━━━━━━━━━━━ ⌬\n✅ تـم الـتـنـفـيـذ سـيـدي\n⌬ ━━━━━━━━━━━━ ⌬",
            threadID,
            (err, info) => {
                if (!err && info && info.messageID) {
                    setTimeout(() => {
                        try { api.unsendMessage(info.messageID); } catch (e) {}
                    }, 3000);
                }
            },
            messageID
        );
    });
};
