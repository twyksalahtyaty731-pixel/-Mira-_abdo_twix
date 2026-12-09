const fs = require('fs');
const path = require('path');

module.exports.config = {
    name: 'بادئة',
    aliases: ['prefix', 'البادئة'],
    description: 'تغيير بادئة البوت أو إلغاؤها ليعمل بدون بادئة',
    usage: 'بادئة [الرمز الجديد | الغاء]',
    category: 'admin',
    cooldown: 3,
    adminOnly: true
};

// دالة تحديث البادئة في الذاكرة وفي ملف config.json
function updatePrefix(newPrefix, cfg) {
    try {
        // 1. تحديث الذاكرة (حتى لا يحتاج البوت لإعادة تشغيل)
        if (typeof cfg.setPrefix === 'function') cfg.setPrefix(newPrefix);
        cfg.PREFIX = newPrefix;
        if (global.config) global.config.PREFIX = newPrefix;
        
        // 2. تحديث ملف الإعدادات
        const configPath = path.join(__dirname, '..', '..', 'config.json');
        if (fs.existsSync(configPath)) {
            const configData = JSON.parse(fs.readFileSync(configPath, 'utf8'));
            configData.PREFIX = newPrefix;
            fs.writeFileSync(configPath, JSON.stringify(configData, null, 2));
        }
        return true;
    } catch (e) {
        console.error('[بادئة] خطأ في التحديث:', e.message);
        return false;
    }
}

// دالة موحدة لمعالجة الطلب
async function handleChange(api, event, text, helpers, cfg) {
    // استخراج الكلمة التي تأتي بعد كلمة "بادئة"
    const match = text.match(/^\.?\s*(بادئة|البادئة)\s*(.*)/i);
    const arg = match && match[2] ? match[2].trim() : '';

    // إذا لم يكتب أي شيء، نعرض البادئة الحالية
    if (!arg) {
        const current = cfg.getPrefix ? cfg.getPrefix() : (cfg.PREFIX || '.');
        return helpers.reply(api, event, 
            `⚙️ البادئة الحالية هي: [ ${current === '' ? 'بدون بادئة' : current} ]\n\n` +
            `للتغيير: بادئة !\n` +
            `للالغاء: بادئة الغاء`
        );
    }

    // 1. إلغاء البادئة
    if (arg === 'الغاء' || arg === 'بدون' || arg === 'مسح') {
        if (updatePrefix('', cfg)) {
            return helpers.reply(api, event, 
                `✅ تم إلغاء البادئة بنجاح.\n` +
                `البوت الآن يعمل بدون بادئة (مثال: اكتب "ميرا" أو "صور" مباشرة).\n\n` +
                `⚠️ تنبيه: البوت سيتفاعل مع الكلمات التي تتطابق مع أسماء الأوامر فقط.`
            );
        }
    } 
    
    // 2. تغيير البادئة لرمز جديد
    else {
        const prefixSymbol = arg[0]; // نأخذ أول حرف فقط لتجنب الأخطاء
        if (updatePrefix(prefixSymbol, cfg)) {
            return helpers.reply(api, event, `✅ تم تغيير البادئة إلى: [ ${prefixSymbol} ]`);
        }
    }

    return helpers.reply(api, event, '❌ حدث خطأ أثناء محاولة حفظ البادئة.');
}

// ═══════════════════════════════════════════════
// 1. التشغيل العادي (إذا استخدم البادئة .بادئة)
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, helpers, cfg }) => {
    const isAdmin = !!(cfg && typeof cfg.isAdmin === 'function' && cfg.isAdmin(String(event.senderID)));
    if (!isAdmin) return helpers.reply(api, event, '⛔ هذا الأمر للمطور فقط.');

    await handleChange(api, event, event.body, helpers, cfg);
};

// ═══════════════════════════════════════════════
// 2. التشغيل بدون بادئة (إذا كتب "بادئة" فقط)
// ═══════════════════════════════════════════════
module.exports.onMessage = async ({ api, event, helpers, cfg }) => {
    const text = String(event.body || '').trim();
    
    // التحقق من أن الرسالة تبدأ بكلمة "بادئة" أو "البادئة"
    if (!/^بادئة(\s|$)/i.test(text) && !/^البادئة(\s|$)/i.test(text)) return false;

    // التحقق من أن المرسل هو المطور (لأن onMessage لا يمر بفلتر adminOnly)
    const isAdmin = !!(cfg && typeof cfg.isAdmin === 'function' && cfg.isAdmin(String(event.senderID)));
    if (!isAdmin) return false;

    // تنفيذ التغيير
    await handleChange(api, event, text, helpers, cfg);
    
    return true; // لإخبار النظام أن الرسالة تمت معالجتها
};
