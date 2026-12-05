const fs = require('fs-extra');
const path = require('path');

const DIR = path.join(__dirname, '..', '..', 'Heba_DB');
const FILE = path.join(DIR, 'restricted_mode.json');

function readAll() {
    try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch (e) { return {}; }
}
function writeAll(o) {
    fs.mkdirSync(DIR, { recursive: true });
    fs.writeFileSync(FILE, JSON.stringify(o, null, 2));
}

module.exports.config = {
    name: 'تقيد',
    aliases: ['restrict'],
    description: 'تقييد البوت للمطور فقط (بدون زخرفة)',
    usage: 'تقيد | الغاء',
    category: 'admin',
    cooldown: 0,
    adminOnly: false
};

// دالة التشغيل العادية (إذا استخدمت البادئة مثل .تقيد)
module.exports.run = async ({ api, event, helpers, cfg }) => {
    const text = String(event.body || '').replace(cfg.getPrefix(), '').trim();
    await handleRestrict(api, event, text, cfg, helpers);
};

// دالة التقاط الرسائل بدون بادئة
module.exports.onMessage = async ({ api, event, helpers, cfg }) => {
    const text = String(event.body || '').trim();
    
    // التحقق من الكلمات الدقيقة (بدون بادئة)
    if (text === 'تقيد' || text === 'الغاء' || text === 'إلغاء') {
        await handleRestrict(api, event, text, cfg, helpers);
        return true; // تم معالجة الرسالة
    }
    return false;
};

// دالة موحدة للمعالجة
async function handleRestrict(api, event, text, cfg, helpers) {
    const uid = String(event.senderID);
    const tid = String(event.threadID);
    
    // التحقق من أن المستخدم هو المطور
    if (!cfg.isAdmin(uid)) {
        return; // تجاهل صامت لغير المطور
    }

    const all = readAll();

    if (text.includes('تقيد')) {
        all[tid] = true;
        writeAll(all);
        return helpers.reply(api, event, "تم تفعيل وضع التقيد لن يستجيب الا Developer");
    } 
    
    if (text.includes('الغاء') || text.includes('إلغاء')) {
        delete all[tid];
        writeAll(all);
        return helpers.reply(api, event, "تم الغاء التقييد، البوت يعمل بشكل طبيعي");
    }
        }
