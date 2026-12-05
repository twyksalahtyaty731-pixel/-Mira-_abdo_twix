const axios = require('axios');
const fs = require('fs-extra');
const os = require('os');
const path = require('path');

// دالة مساعدة للتأخير
const delay = ms => new Promise(res => setTimeout(res, ms));

module.exports.config = {
    name: 'محو',
    aliases: ['wipe', 'تطهير', 'مسح_الجميع'],
    description: 'طرد جميع الأعضاء من المجموعة مع ضحكات شريرة متكررة (للمطور فقط)',
    usage: 'محو',
    category: 'admin',
    cooldown: 120,
    adminOnly: false
};

// ═══════════════════════════════════════════════
// 🎭 دالة إرسال الـ GIF الشرير (مع إمكانية إرفاق اسم)
// ═══════════════════════════════════════════════
async function sendEvilGif(api, threadID, nameToKick = null) {
    try {
        const response = await axios.get('https://nekos.best/api/v2/laugh');
        const gifUrl = response.data.results[0].url;
        
        const gifPath = path.join(os.tmpdir(), `evil_laugh_${Date.now()}.gif`);
        const gifResponse = await axios.get(gifUrl, { responseType: 'arraybuffer' });
        fs.writeFileSync(gifPath, Buffer.from(gifResponse.data));

        const bodyText = nameToKick ? `😈 طردتُ ${nameToKick} للتو!` : `😈 بدأت المجزرة!`;

        await new Promise(resolve => {
            api.sendMessage({
                body: bodyText,
                attachment: fs.createReadStream(gifPath)
            }, threadID, () => {
                if (fs.existsSync(gifPath)) fs.unlinkSync(gifPath);
                resolve();
            });
        });
        
        // تأخير بسيط بعد إرسال الصورة
        await delay(1000);
    } catch (error) {
        console.error('[محو] فشل جلب GIF الضحكة:', error.message);
    }
}

module.exports.run = async ({ api, event, helpers, cfg }) => {
    
    // ═══════════════════════════════════════════
    //   🔒 حماية المطور
    // ═══════════════════════════════════════════
    if (!cfg.isAdmin(String(event.senderID))) {
        return helpers.reply(api, event, "من انت ايها الفلاح ؛-؛"); 
    }

    const adminList = global.config.ADMINBOT || [];
    const threadID = event.threadID;
    const botID = api.getCurrentUserID();

    // 1. إرسال الضحكة الأولى قبل بدء الطرد
    await sendEvilGif(api, threadID);

    // ═══════════════════════════════════════════
    // 🧹 جلب الأعضاء وبدء عملية الطرد
    // ═══════════════════════════════════════════
    api.getThreadInfo(threadID, async (err, info) => {
        if (err || !info || !info.participantIDs) return;

        const members = info.participantIDs;
        let kickCount = 0;

        for (const uid of members) {
            // استثناءات
            if (String(uid) === String(botID)) continue;
            if (adminList.includes(String(uid))) continue;
            if (String(uid) === String(event.senderID)) continue;

            // جلب اسم الشخص قبل طرده لإضافته في الرسالة
            let name = "عضو";
            try {
                const userInfo = await new Promise(r => api.getUserInfo([uid], (e, d) => r(e ? {} : d || {})));
                if (userInfo[uid] && userInfo[uid].name) name = userInfo[uid].name;
            } catch(e) {}

            // تنفيذ الطرد
            await new Promise((resolve) => {
                api.removeUserFromGroup(uid, threadID, (error) => resolve());
            });

            kickCount++;

            // 💡 هنا السر: نرسل الضحكة مع اسم الشخص كل طرد
            // (سأجعلها ترسل الضحكة مرة كل شخصين لتسريع العملية وتقليل الإسبام)
            if (kickCount % 2 === 0 || kickCount === 1) {
                await sendEvilGif(api, threadID, name);
            }

            // ⚠️ تأخير 1.5 ثانية لتجنب حظر فيسبوك
            await delay(1500); 
        }
        
        // رسالة ختامية بعد الانتهاء
        if (kickCount > 0) {
            api.sendMessage(`💀 انتهى التطهير! تم طرد ${kickCount} عضو.`, threadID);
        }
    });
};
