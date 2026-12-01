const axios = require("axios");
const fs = require("fs-extra");
const path = require("path");
const { createCanvas, loadImage } = require("@napi-rs/canvas");

module.exports.config = {
  name: "شنق",
  version: "3.2.0",
  hasPermssion: 0,
  credits: "تويكس",
  description: "شنق شخص ما (يدعم المنشن، الأيدي، والرد)",
  commandCategory: "fun",
  usages: "شنق [@منشن/ID/رد]",
  cooldowns: 5,
  dependencies: {
    "axios": "",
    "fs-extra": "",
    "path": "",
    "@napi-rs/canvas": ""
  }
};

// دالة الحذف عند التفاعل بـ 😡
module.exports.handleEvent = async function({ api, event }) {
    if (event.type === "message_reaction" && event.reaction === "😡") {
        // محاولة حذف الرسالة (إذا لم تكن رسالة البوت ستفشل العملية بصمت)
        api.unsendMessage(event.messageID, (err) => {
            // تجاهل الخطأ إذا لم تكن الرسالة تابعة للبوت
        });
    }
};

// دالة قص الصورة على شكل دائرة
async function getCircleAvatar(avatarBuffer, size) {
    const img = await loadImage(avatarBuffer);
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');
    ctx.beginPath();
    ctx.arc(size / 2, size / 2, size / 2, 0, Math.PI * 2);
    ctx.closePath();
    ctx.clip();
    ctx.drawImage(img, 0, 0, size, size);
    return canvas;
}

module.exports.run = async function({ api, event, args, helpers }) {
  const { threadID, messageID, senderID, mentions, messageReply } = event;
  const cacheDir = path.join(__dirname, "..", "..", "cache", "canvas");
  if (!fs.existsSync(cacheDir)) fs.mkdirSync(cacheDir, { recursive: true });

  let targetID;
  if (mentions && Object.keys(mentions).length > 0) {
    targetID = Object.keys(mentions)[0];
  } else if (messageReply) {
    targetID = messageReply.senderID;
  } else if (args[0] && !isNaN(args[0])) {
    targetID = args[0];
  }

  if (!targetID) {
    return api.sendMessage("⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ FUN ━━ ⌬\n\nعليك عمل منشن، أو رد، أو كتابة الأيدي لمن تريد شنقه", threadID, messageID);
  }

  if (targetID === senderID) {
    return api.sendMessage("⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ FUN ━━ ⌬\n\nلا يمكنك شنق نفسك!", threadID, messageID);
  }

  const pathImg = path.join(cacheDir, `hang_${senderID}_${targetID}.png`);
  const avatarOnePath = path.join(cacheDir, `avt_${senderID}.png`);
  const avatarTwoPath = path.join(cacheDir, `avt_${targetID}.png`);
  const backgroundPath = path.join(cacheDir, "hang_bg.png");

  try {
    // استخدام الدالة المساعدة الخاصة بإطار عملك
    const [senderName, targetName] = await Promise.all([
      helpers.getName(api, senderID),
      helpers.getName(api, targetID)
    ]);

    // جلب الخلفية (قالب المشنقة)
    if (!fs.existsSync(backgroundPath)) {
      const bgRes = await axios.get("https://i.postimg.cc/brq6rDDB/received-1417994055426496.jpg", { responseType: "arraybuffer" });
      fs.writeFileSync(backgroundPath, Buffer.from(bgRes.data, "utf-8"));
    }

    const getAvt = async (uid, savePath) => {
      const url = `https://graph.facebook.com/${uid}/picture?width=512&height=512&access_token=6628568379%7Cc1e620fa708a1d5696fb991c1bde5662`;
      const res = await axios.get(url, { responseType: "arraybuffer" });
      fs.writeFileSync(savePath, Buffer.from(res.data, "utf-8"));
      return savePath;
    };

    await Promise.all([getAvt(senderID, avatarOnePath), getAvt(targetID, avatarTwoPath)]);

    // رسم الصورة باستخدام @napi-rs/canvas
    const background = await loadImage(backgroundPath);
    const canvas = createCanvas(background.width, background.height);
    const ctx = canvas.getContext('2d');

    ctx.drawImage(background, 0, 0, canvas.width, canvas.height);

    // إعداد صورة الشخص المشنوق
    const avatarTwoBuffer = fs.readFileSync(avatarTwoPath);
    const circleTwoCanvas = await getCircleAvatar(avatarTwoBuffer, 118);

    // ضبط الإحداثيات لتناسب صورة المشنقة (350 يمين، 80 تحت)
    ctx.drawImage(circleTwoCanvas, 350, 80);

    const buffer = canvas.toBuffer("image/png");
    fs.writeFileSync(pathImg, buffer);

    return api.sendMessage({
      body: `⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ FUN ━━ ⌬\n\nتم تنفيذ حكم الإعدام بحق ${targetName} بواسطة ${senderName} ☠️`,
      attachment: fs.createReadStream(pathImg)
    }, threadID, () => {
      if (fs.existsSync(pathImg)) fs.unlinkSync(pathImg);
      if (fs.existsSync(avatarOnePath)) fs.unlinkSync(avatarOnePath);
      if (fs.existsSync(avatarTwoPath)) fs.unlinkSync(avatarTwoPath);
    }, messageID);

  } catch (error) {
    console.error("[شنق] خطأ:", error.message);
    if (fs.existsSync(pathImg)) fs.unlinkSync(pathImg);
    if (fs.existsSync(avatarOnePath)) fs.unlinkSync(avatarOnePath);
    if (fs.existsSync(avatarTwoPath)) fs.unlinkSync(avatarTwoPath);
    
    return api.sendMessage(`⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ FUN ━━ ⌬\n\nحدث خطأ في تنفيذ العملية! تأكد من أن رابط الخلفية يعمل.`, threadID, messageID);
  }
};
