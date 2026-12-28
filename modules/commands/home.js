// 🏠 منزل @منشن: عرض منزل لاعب آخر (عرض فقط، لا يمكنك تعديل منزل غيرك).
const H = require('../../utils/houses');

module.exports.config = {
    name: 'منزل', aliases: [],
    description: 'عرض منزل لاعب آخر عبر المنشن',
    usage: 'منزل @الشخص', category: 'fun', cooldown: 3, adminOnly: false
};

module.exports.run = async ({ api, event, helpers, cfg }) => {
    const reply = (t) => helpers && helpers.reply ? helpers.reply(api, event, t) : api.sendMessage(t, event.threadID, () => {}, event.messageID);

    let targetUid = null;
    if (event.mentions && Object.keys(event.mentions).length) targetUid = Object.keys(event.mentions)[0];
    else if (event.type === 'message_reply' && event.messageReply) targetUid = String(event.messageReply.senderID);

    if (!targetUid) return reply('اعمل منشن للشخص: «منزل @الاسم»، أو اكتب منزلي لعرض منزلك أنت.');

    const isDev = !!(cfg && cfg.isAdmin && cfg.isAdmin(targetUid));
    if (isDev) return reply('هذا هو المطوّر، منزله أفخم منزل بالنظام — اكتب «منزل_المطور» لرؤيته.');

    const name = helpers && helpers.getName ? await helpers.getName(api, targetUid).catch(() => 'لاعب') : 'لاعب';
    const house = H.getHouse(targetUid);
    const lv = H.LEVELS[house.level];
    const decor = H.DECOR_KEYS.filter(k => house.customizations[k]).map(k => {
        const v = house.customizations[k];
        return v === true ? H.DECOR[k].label : `${H.DECOR[k].label}: ${v}`;
    });
    const footer = [
        `🏠 منزل اللاعب: ${name}`,
        '',
        `المستوى: ${house.level + 1}/${H.MAX_LEVEL + 1}`,
        `نوع المنزل: ${lv.name}`,
        `قيمة المنزل: ${house.totalSpent} نقطة`,
        `الإضافات المملوكة: ${decor.length ? decor.join('، ') : 'لا شيء بعد'}`
    ].join('\n');
    return H.sendHouseImage(api, event, targetUid, house, footer);
};
