const fs = require('fs-extra');
const path = require('path');

const DB = path.join(__dirname, '..', '..', 'Heba_DB', 'banned_users.json');

module.exports.config = {
    name: 'حظر',
    aliases: ['ban', 'block', 'الغاء_حظر', 'unban'],
    description: 'حظر أو فك حظر المستخدمين (للمطور فقط)',
    usage: 'حظر [@منشن | رد] | الغاء [@منشن | رد] | قائمة',
    category: 'admin',
    cooldown: 3,
    adminOnly: true // إطار العمل سيمنع غير المطور تلقائياً
};

function loadDB() {
    try { return JSON.parse(fs.readFileSync(DB, 'utf8')); }
    catch (e) { return {}; }
}
function saveDB(db) {
    fs.ensureDirSync(path.dirname(DB));
    fs.writeFileSync(DB, JSON.stringify(db, null, 2));
}

const pickId = (event, args) => {
    if (event.type === 'message_reply' && event.messageReply) return String(event.messageReply.senderID);
    if (event.mentions && Object.keys(event.mentions).length > 0) return String(Object.keys(event.mentions)[0]);
    const id = String(args[1] || '').replace(/\D/g, '');
    return id.length >= 6 ? id : null;
};

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const uid = String(event.senderID);
    const reply = t => helpers.reply(api, event, t);
    
    // 🔒 التحقق الصارم: المطور فقط
    if (!cfg.isAdmin(uid)) {
        return reply('⛔ هذا الأمر مخصص للمطور فقط، ولا يمكن لأحد غيره استخدامه.');
    }

    const sub = (args[0] || '').toLowerCase();

    // عرض القائمة
    if (sub === 'قائمة' || sub === 'list') {
        const db = loadDB();
        const banned = Object.keys(db);
        if (banned.length === 0) return reply('📋 قائمة المحظورين فارغة.');

        let msg = `🚫 قائمة المحظورين (${banned.length}):\n${'─'.repeat(15)}\n`;
        for (let i = 0; i < banned.length; i++) {
            const name = await helpers.getName(api, banned[i]).catch(() => 'مستخدم');
            msg += `${i + 1}. ${name}\n   ID: ${banned[i]}\n   السبب: ${db[banned[i]].reason}\n\n`;
        }
        return reply(msg);
    }

    const targetID = pickId(event, args);
    if (!targetID) return reply('⚠️ يرجى الرد على رسالة الشخص، أو عمله منشن، أو كتابة الآيدي.');

    // حماية: لا يمكن حظر المطور أو البوت أو النفس
    if (cfg.isAdmin(targetID)) return reply('🛡️ لا يمكن حظر المطور!');
    if (targetID === String(api.getCurrentUserID())) return reply('🤖 لا يمكنني حظر نفسي!');
    if (targetID === uid) return reply('❌ لا يمكنك حظر نفسك!');

    const db = loadDB();
    const targetName = await helpers.getName(api, targetID).catch(() => 'المستخدم');

    // إلغاء الحظر
    if (sub === 'الغاء' || sub === 'إلغاء' || sub === 'unban') {
        if (!db[targetID]) {
            return reply(`⚠️ المستخدم ${targetName} غير محظور أصلاً.`);
        }
        delete db[targetID];
        saveDB(db);
        return reply(`✅ تم إلغاء الحظر عن ${targetName}.\nيمكنه الآن استخدام البوت مجدداً.`);
    }

    // تنفيذ الحظر
    if (db[targetID]) {
        return reply(`⚠️ المستخدم ${targetName} محظور بالفعل!`);
    }

    const reason = args.slice(1).join(' ') || 'بدون سبب محدد';
    db[targetID] = { reason: reason, by: uid, at: Date.now() };
    saveDB(db);

    return reply(`🚫 تم حظر ${targetName} بنجاح!\n📝 السبب: ${reason}\nلن يتمكن من استخدام البوت حتى تقوم بإلغاء حظره.`);
};
