const fs = require('fs-extra');
const path = require('path');

module.exports.config = {
    name: 'انقلاب',
    aliases: ['coup'],
    description: 'إزالة جميع المسؤولين ما عدا المطور والمساعدين',
    usage: 'انقلاب | انقلاب اضف @شخص | انقلاب مسح @شخص | انقلاب قائمة',
    category: 'admin',
    cooldown: 15,
    adminOnly: false // يتم التحقق يدوياً للسماح للمساعدين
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
function pickId(event, args) {
    if (event.type === 'message_reply' && event.messageReply) return String(event.messageReply.senderID);
    if (event.mentions && Object.keys(event.mentions).length > 0) return String(Object.keys(event.mentions)[0]);
    const id = String(args[1] || '').replace(/\D/g, '');
    return id.length >= 6 ? id : null;
}

const delay = ms => new Promise(r => setTimeout(r, ms));

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const { threadID, senderID } = event;
    const reply = t => helpers.reply(api, event, t);

    // التحقق من الصلاحيات (المطور الأساسي أو المساعد)
    const isMainDev = cfg.isAdmin(String(senderID));
    const assistantDevs = loadDevs();
    const isAssistantDev = assistantDevs.includes(String(senderID));

    if (!isMainDev && !isAssistantDev) {
        return reply('⛔ هذا الأمر مخصص للمطور أو المساعدين فقط.');
    }

    const sub = (args[0] || '').toLowerCase();

    // ═══════════════════════════════════════════════
    // 1. إدارة المساعدين (إضافة، مسح، قائمة)
    // ═══════════════════════════════════════════════
    if (sub === 'اضف' || sub === 'add') {
        if (!isMainDev) return reply('⛔ فقط المطور الرئيسي يمكنه إضافة مساعدين.');
        const target = pickId(event, args);
        if (!target) return reply('⚠️ منشن الشخص أو رد على رسالته.');
        if (cfg.isAdmin(target)) return reply('⚠️ هذا الشخص مطور أساسي بالفعل.');
        
        if (!assistantDevs.includes(target)) {
            assistantDevs.push(target);
            saveDevs(assistantDevs);
            const name = await helpers.getName(api, target).catch(() => 'المستخدم');
            return reply(`✅ تم تعيين ${name} كمطور مساعد.\nيمكنه الآن استخدام أمر الانقلاب ولن تتم إزالته.`);
        }
        return reply('⚠️ هذا الشخص مساعد بالفعل.');
    }

    if (sub === 'مسح' || sub === 'remove') {
        if (!isMainDev) return reply('⛔ فقط المطور الرئيسي يمكنه مسح المساعدين.');
        const target = pickId(event, args);
        if (!target) return reply('⚠️ منشن الشخص أو رد على رسالته.');
        
        if (assistantDevs.includes(target)) {
            const newDevs = assistantDevs.filter(id => id !== target);
            saveDevs(newDevs);
            const name = await helpers.getName(api, target).catch(() => 'المستخدم');
            return reply(`✅ تم إزالة ${name} من قائمة المساعدين.`);
        }
        return reply('⚠️ هذا الشخص ليس مساعداً.');
    }

    if (sub === 'قائمة' || sub === 'list') {
        if (assistantDevs.length === 0) return reply('📋 لا يوجد مساعدون حالياً.');
        let msg = '📋 قائمة المطورين المساعدين:\n';
        for (const id of assistantDevs) {
            const name = await helpers.getName(api, id).catch(() => 'مستخدم');
            msg += `• ${name} (${id})\n`;
        }
        return reply(msg);
    }

    // ═══════════════════════════════════════════════
    // 2. تنفيذ الانقلاب (إزالة المسؤولين)
    // ═══════════════════════════════════════════════
    reply('⏳ جاري سحب قائمة المسؤولين وبدء الانقلاب...');
    
    try {
        const info = await new Promise(r => api.getThreadInfo(threadID, (e, d) => r(e ? null : d)));
        if (!info || !info.adminIDs) return reply('❌ تعذر جلب قائمة المسؤولين.');

        const botID = String(api.getCurrentUserID());
        const currentAdmins = info.adminIDs.map(a => String(a.id || a));
        
        let demotedCount = 0;
        
        for (const adminID of currentAdmins) {
            // استثناءات (لا يتم إزالتهم):
            if (adminID === botID) continue; // البوت نفسه
            if (cfg.isAdmin(adminID)) continue; // المطور الأساسي
            if (assistantDevs.includes(adminID)) continue; // المطورين المساعدين

            // تنفيذ الإزالة
            await new Promise(resolve => {
                api.changeAdminStatus(threadID, adminID, false, (err) => resolve(err));
            });
            demotedCount++;
            
            // تأخير 1.5 ثانية لتجنب حظر فيسبوك
            await delay(1500); 
        }

        return reply(`🔥 تم الانقلاب بنجاح!\nتم إزالة صلاحيات ${demotedCount} مسؤول من المجموعة.\nبقي المطور والمساعدين فقط.`);
        
    } catch (e) {
        return reply(`❌ حدث خطأ أثناء الانقلاب: ${e.message}`);
    }
};
