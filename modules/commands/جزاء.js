const axios = require("axios");

module.exports.config = {
    name: "جزاء",
    version: "1.3.1",
    hasPermssion: 0,
    credits: "TWIX (Modified)",
    description: "تحدي ركلات الجزاء بنظام الرد",
    commandCategory: "games",
    usages: "جزاء",
    cooldowns: 5,
    dependencies: { "axios": "" }
};

// مصفوفة لحفظ الجلسات النشطة
const activeGames = new Map();

module.exports.run = async function({ api, event }) {
    const { threadID, messageID, senderID } = event;
    const header = `⌬ ━━━━━━━━━━━━ ⌬\n      ⚽ ركـلات الـجـزاء\n⌬ ━━━━━━━━━━━━ ⌬`;

    const players = [
        { name: "ليونيل ميسي", chance: 85 },
        { name: "كيليان مبابي", chance: 75 },
        { name: "إيرلينغ هالاند", chance: 70 },
        { name: "كريستيانو رونالدو", chance: 65 },
        { name: "فينيسيوس جونيور", chance: 55 },
        { name: "محمد صلاح", chance: 50 },
        { name: "جود بيلينجهام", chance: 40 },
        { name: "روبرت ليفاندوفسكي", chance: 30 },
        { name: "نيمار جونيور", chance: 20 },
        { name: "أشرف حكيمي", chance: 15 }
    ];

    let msgBody = `${header}\n\nاخـتـر أسـطـورتـك لـلـتـسـديـد:\n`;
    players.forEach((p, i) => { msgBody += `${i + 1} ≻ ${p.name}\n`; });
    msgBody += `\n⪼ رد بـرقـم الـلاعـب (1-10)\n⌬ ━━━━━━━━━━━━ ⌬`;

    // إرسال الرسالة مع الصورة (أو بدونها في حال فشل التحميل)
    try {
        const res = await axios.get("https://i.postimg.cc/bJ60WRwL/20220728-113119.gif", { responseType: "arraybuffer", timeout: 10000 });
        const buffer = Buffer.from(res.data);
        
        api.sendMessage({ body: msgBody, attachment: buffer }, threadID, (err, info) => {
            if (info && info.messageID) {
                activeGames.set(String(info.messageID), {
                    author: String(senderID),
                    players: players,
                    timestamp: Date.now()
                });
            }
        }, messageID);
    } catch (e) {
        api.sendMessage(msgBody, threadID, (err, info) => {
            if (info && info.messageID) {
                activeGames.set(String(info.messageID), {
                    author: String(senderID),
                    players: players,
                    timestamp: Date.now()
                });
            }
        }, messageID);
    }
};

// دالة التقاط الرد
module.exports.onMessage = async function({ api, event }) {
    // التحقق من أن الرسالة عبارة عن رد (Reply)
    if (event.type !== "message_reply" || !event.messageReply) return false;

    const repliedMsgID = String(event.messageReply.messageID);
    const game = activeGames.get(repliedMsgID);

    // إذا لم تكن الرسالة رداً على لعبة جزاء، تجاهلها
    if (!game) return false;

    // التحقق من أن الشخص الذي يرد هو نفسه من بدأ اللعبة (أو يمكنك إزالة هذا الشرط ليسمح للجميع)
    if (game.author !== String(event.senderID)) {
        api.sendMessage("⚠️ هذه اللعبة ليست لك! اكتب .جزاء لتبدأ لعبتك الخاصة.", event.threadID, event.messageID);
        return true;
    }

    const choice = parseInt(event.body);
    if (isNaN(choice) || choice < 1 || choice > 10) {
        api.sendMessage("⚠️ اخـتـر رقـم مـن 1 إلـى 10 فـقـط.", event.threadID, event.messageID);
        return true;
    }

    // إزالة اللعبة من القائمة لمنع التكرار
    activeGames.delete(repliedMsgID);

    const selectedPlayer = game.players[choice - 1];
    
    // محاولة حذف رسالة الاختيار الأصلية
    if (typeof api.unsendMessage === "function") {
        try { api.unsendMessage(repliedMsgID); } catch (e) {}
    }
    
    api.sendMessage(`⏳ [ ${selectedPlayer.name} ] يـتـقـدم لـلـكـرة...`, event.threadID, (err, info) => {
        setTimeout(() => {
            const rand = Math.floor(Math.random() * 100);
            const header = `⌬ ━━━━━━━━━━━━ ⌬`;
            
            if (rand < selectedPlayer.chance) {
                try { api.setMessageReaction("⚽", event.messageID, () => {}, true); } catch(e) {}
                return api.sendMessage(`${header}\nGOAL! ⚽🔥\n\nتـم تـسـجـيـل الـهـدف بـواسـطـة [ ${selectedPlayer.name} ] بـنـجـاح!\n${header}`, event.threadID, event.messageID);
            } else {
                try { api.setMessageReaction("❌", event.messageID, () => {}, true); } catch(e) {}
                return api.sendMessage(`${header}\nخـسـارة! ❌🥅\n\nلـلأسـف أضـاع [ ${selectedPlayer.name} ] الـركلة بـرعـونـة!\n${header}`, event.threadID, event.messageID);
            }
        }, 2000);
    }, event.messageID);

    return true; // إخبار البوت أن الرسالة تمت معالجتها
};

// دالة تلقائية لتنظيف الجلسات القديمة كل 5 دقائق
setInterval(() => {
    const now = Date.now();
    for (const [id, data] of activeGames) {
        if (now - data.timestamp > 5 * 60 * 1000) {
            activeGames.delete(id);
        }
    }
}, 5 * 60 * 1000);
