const fs = require('fs-extra');
const path = require('path');

module.exports.config = {
    name: 'الاصنام',
    aliases: ['اصنام', 'inactive'],
    description: 'فحص وطرد الأعضاء غير المتفاعلين',
    usage: 'الاصنام [فحص | طرد] [عدد الأيام]',
    category: 'admin',
    cooldown: 10,
    adminOnly: true
};

const sleep = ms => new Promise(r => setTimeout(r, ms));

module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const { threadID, messageID, senderID } = event;
    const reply = t => helpers.reply(api, event, t);
    
    // التحقق من الصلاحيات
    if (!cfg.isAdmin(String(senderID))) return reply('⛔ هذا الأمر للمطور فقط.');

    const action = (args[0] || 'فحص').toLowerCase();
    const days = parseInt(args[1]) || 7;
    const maxInactiveMs = days * 24 * 60 * 60 * 1000;
    const now = Date.now();

    // قراءة بيانات النشاط
    const activityPath = path.join(__dirname, '..', '..', 'Heba_DB', 'activity.json');
    let activityData = {};
    try { activityData = JSON.parse(fs.readFileSync(activityPath, 'utf8')); } catch (e) {}
    
    const groupActivity = activityData[String(threadID)] || {};

    // جلب أعضاء المجموعة
    api.getThreadInfo(threadID, async (err, info) => {
        if (err || !info || !info.participantIDs) {
            return reply('❌ تعذر جلب قائمة أعضاء المجموعة.');
        }

        const botID = api.getCurrentUserID();
        const adminIDs = (info.adminIDs || []).map(a => String(a.id || a));
        const targets = [];

        // فرز الأعضاء غير المتفاعلين
        for (const uid of info.participantIDs) {
            const sUid = String(uid);
            // استثناء: البوت، المطور، مشرفي المجموعة
            if (sUid === botID || cfg.isAdmin(sUid) || adminIDs.includes(sUid)) continue;

            const lastSeen = groupActivity[sUid];
            if (!lastSeen || (now - lastSeen) > maxInactiveMs) {
                targets.push(sUid);
            }
        }

        // ═══════════════════════════════════════════
        // وضع الفحص (Check)
        // ═══════════════════════════════════════════
        if (action === 'فحص' || action === 'check') {
            return reply(
                `📊 فحص التفاعل (غير متفاعلين منذ ${days} أيام):\n` +
                `• العدد: ${targets.length} عضو\n\n` +
                `💡 لطردهم اكتب: .الاصنام طرد ${days}`
            );
        }

        // ═══════════════════════════════════════════
        // وضع الطرد (Kick)
        // ═══════════════════════════════════════════
        if (action === 'طرد' || action === 'kick') {
            if (targets.length === 0) {
                return reply('✅ لا يوجد أعضاء غير متفاعلين حسب المدة المحددة.');
            }

            await reply(`🧹 بدء طرد ${targets.length} عضو غير متفاعل (أكثر من ${days} أيام)...`);
            await sleep(1000);

            let kicked = 0;
            for (const uid of targets) {
                await new Promise(resolve => {
                    api.removeUserFromGroup(uid, threadID, (kickErr) => {
                        if (!kickErr) kicked++;
                        resolve();
                    });
                });
                await sleep(3000); // 3 ثوانٍ بين كل طرد لتجنب حظر فيسبوك
            }

            await sleep(1000);
            return reply(`✅ انتهت العملية. تم طرد ${kicked} من أصل ${targets.length}.`);
        }

        // مساعدة
        return reply(`⚠️ استخدام خاطئ.\nالاستخدام الصحيح:\n.الاصنام فحص ${days}\n.الاصنام طرد ${days}`);
    });
};
