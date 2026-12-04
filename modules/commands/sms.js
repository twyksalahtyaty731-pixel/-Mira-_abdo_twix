const axios = require("axios");

module.exports.config = {
    name: "sms",
    aliases: ["رسائل", "كود"],
    version: "2.0",
    description: "أرقامك المؤجّرة وقراءة كود التحقق من quackr.io",
    usage: "sms رقم | sms كود [رقم الترتيب]",
    category: "admin", 
    cooldown: 10,
    adminOnly: true // تم جعله للمطور فقط لأنه يتعامل مع مفاتيح API
};

module.exports.run = async ({ api, event, args, helpers, deco, cfg }) => {
    const reply = t => helpers.reply(api, event, t);
    
    // جلب المفتاح والأرقام من ملف config.json أو متغيرات البيئة
    const key = cfg.quackrKey || process.env.QUACKR_KEY;
    const list = cfg.quackrNumbers || (process.env.QUACKR_NUMBERS ? process.env.QUACKR_NUMBERS.split(',') : []);
    
    const sub = (args[0] || "").toLowerCase();

    if (!key) {
        return reply(deco.errorBox("⚠️ يرجى إضافة quackrKey في ملف config.json أو في متغيرات البيئة (Environment Variables)."));
    }
    
    if (!list || list.length === 0) {
        return reply(deco.errorBox("⚠️ يرجى إضافة quackrNumbers في ملف config.json (كمصفوفة أرقام)."));
    }

    // 1. عرض الأرقام
    if (!sub || sub === "رقم" || sub === "number") {
        const txt = list.map((n, i) => (i + 1) + ". " + n).join("\n");
        return reply(deco.infoBox("📱 أرقامك", `${txt}\n\nاستخدم أي رقم في التسجيل، ثم اكتب:\n.sms كود 1`));
    }

    // 2. جلب الكود
    if (sub === "كود" || sub === "code") {
        const idx = parseInt(args[1]) || 1;
        const number = list[idx - 1];
        
        if (!number) {
            return reply(deco.warning("⚠️ رقم غير موجود في القائمة، اكتب: .sms رقم لرؤية الأرقام المتاحة."));
        }

        try {
            const { data } = await axios.get("https://api.quackr.io/receive-sms", {
                params: { phoneNumber: number },
                headers: { "x-api-key": key },
                timeout: 15000
            });

            const msgs = (data.data && data.data.messages) || [];
            
            if (!msgs.length) {
                return reply(deco.warning(`📭 ما وصلت رسائل للرقم ${number} لسه، جرّب بعد دقيقة.`));
            }

            // ترتيب الرسائل من الأحدث للأقدم
            const last = msgs.slice().sort((a, b) => b.timestamp - a.timestamp)[0];
            
            // استخراج الكود (أرقام من 4 إلى 8)
            const match = String(last.message).match(/\b\d{4,8}\b/);

            return reply(
                `📱 الرقم: ${number}\n` +
                `📨 من: ${last.sender}\n` +
                `🔑 الكود: ${match ? match[0] : "ما لقيت كود في الرسالة"}\n\n` +
                `💬 نص الرسالة:\n${last.message}\n` +
                `🕒 ${new Date(last.timestamp).toLocaleString("ar-EG")}`
            );
            
        } catch (e) {
            const st = e.response && e.response.status;
            if (st === 401 || st === 403) {
                return reply(deco.errorBox("❌ المفتاح غلط أو الاشتراك لا يدعم الـ API."));
            }
            return reply(deco.errorBox("❌ فشل الطلب: " + (st || e.message)));
        }
    }

    return reply(deco.infoBox("الأوامر المتاحة", "• .sms رقم\n• .sms كود [رقم الترتيب]"));
};
