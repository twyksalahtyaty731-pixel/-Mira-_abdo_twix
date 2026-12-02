/**
 * 📥 طلبات — إدارة طلبات المجموعات المعلّقة (Pending / Spam) — للمطور فقط
 *   .طلبات                       يعرض المجموعات المنتظرة
 *   ثم ردّ على القائمة بـ:  قبول 1 3   |   رفض 2   |   قبول الكل   |   رفض الكل
 * القبول: يرسل البوت رسالة للمجموعة فتنتقل من «الطلبات» إلى المحادثات.
 * الرفض: يحذف المحادثة. (قفل المطور قد يجعل البوت يغادر المجموعة بعد القبول إن أضافه غيرك: انظر أمر قفل.)
 */
const SESSION_TTL = 30 * 60 * 1000;
const HEAD = '⌬ ━━ ⋆ 𝙈𝙄𝙍𝘼 ⋆ 𝗗𝗘𝗩 ━━ ⌬';

module.exports.config = {
    name: 'طلبات',
    aliases: ['requests', 'pending'],
    description: 'إدارة طلبات المجموعات المعلّقة (قبول / رفض) — للمطور',
    usage: 'طلبات',
    category: 'admin',
    cooldown: 5,
    adminOnly: true
};

const sessions = new Map();   // معرّف رسالة القائمة -> { uid, list, at }
const ACCEPT = ['قبول', 'اوافق', 'أوافق', 'وافق', 'قبل'];
const REJECT = ['رفض', 'ارفض', 'أرفض', 'ارفض'];

const call = (api, fn, args, timeoutMs = 25000) => new Promise((resolve) => {
    if (typeof api[fn] !== 'function') return resolve({ err: new Error(`${fn} غير متوفرة في هذه النسخة`) });
    let done = false;
    const fin = (r) => { if (!done) { done = true; clearTimeout(t); resolve(r); } };
    const t = setTimeout(() => fin({ err: new Error('انتهت المهلة') }), timeoutMs);
    try {
        const ret = api[fn](...args, (err, data) => fin({ err, data }));
        if (ret && typeof ret.then === 'function') ret.then((data) => fin({ data }), (err) => fin({ err }));   // نسخ تدعم الوعود
    } catch (err) { fin({ err }); }
});

const send = (api, text, tid, replyTo) => new Promise((resolve) => {
    try { api.sendMessage(text, tid, (err, info) => resolve({ err, info }), replyTo); } catch (err) { resolve({ err }); }
});

const bad = (deco, t) => (deco && deco.errorBox ? deco.errorBox(t) : `❌ ${t}`);

module.exports.run = async ({ api, event, cfg, deco }) => {
    const { threadID, messageID, senderID } = event;
    if (!(cfg && cfg.isAdmin && cfg.isAdmin(String(senderID)))) return send(api, bad(deco, 'هذا الأمر للمطور فقط.'), threadID, messageID);

    const [spam, pending] = await Promise.all([
        call(api, 'getThreadList', [50, null, ['OTHER']]),
        call(api, 'getThreadList', [50, null, ['PENDING']])
    ]);
    if (spam.err && pending.err) {
        console.error('[طلبات]', spam.err.message || spam.err);
        return send(api, bad(deco, 'تعذّر جلب الطلبات الآن: ' + String((pending.err && pending.err.message) || pending.err).slice(0, 100)), threadID, messageID);
    }

    const seen = new Set();
    const all = [...(Array.isArray(spam.data) ? spam.data : []), ...(Array.isArray(pending.data) ? pending.data : [])]
        .filter((t) => t && t.isGroup && t.isSubscribed !== false)
        .filter((t) => { const id = String(t.threadID); if (seen.has(id)) return false; seen.add(id); return true; });

    if (!all.length) return send(api, `${HEAD}\n\nلا توجد طلبات مجموعات حالياً.`, threadID, messageID);

    const list = [];
    let msg = `${HEAD}\n   📥 طلبات المجموعات\n\n`;
    all.forEach((t, i) => {
        const n = (t.participantIDs && t.participantIDs.length) || (t.participants && t.participants.length) || '؟';
        const name = String(t.name || 'مجموعة بلا اسم').replace(/\s+/g, ' ').trim().slice(0, 40);
        msg += `${i + 1}. ${name} (${n} عضو)\n`;
        list.push({ threadID: String(t.threadID), name });
    });
    msg += `\n↩️ ردّ بـ: قبول 1 3  |  رفض 2  |  قبول الكل  |  رفض الكل`;

    const { info, err } = await send(api, msg, threadID, messageID);
    if (!err && info && info.messageID) {
        const now = Date.now();
        for (const [k, v] of sessions) if (now - v.at > SESSION_TTL) sessions.delete(k);
        sessions.set(String(info.messageID), { uid: String(senderID), list, at: now });
    }
};

// الرد على القائمة
module.exports.onMessage = async ({ api, event, cfg, deco }) => {
    try {
        if (!event || event.type !== 'message_reply' || !event.messageReply || !event.body) return false;
        const key = String(event.messageReply.messageID);
        const s = sessions.get(key);
        if (!s) return false;
        if (Date.now() - s.at > SESSION_TTL) { sessions.delete(key); return false; }
        if (String(event.senderID) !== s.uid) return false;

        const words = String(event.body).trim().split(/\s+/);
        const action = words[0];
        const isAccept = ACCEPT.includes(action), isReject = REJECT.includes(action);
        if (!isAccept && !isReject) return false;

        const all = words[1] === 'الكل' || words[1] === 'كل';
        let idx = all ? s.list.map((_, i) => i) : words.slice(1).map((n) => parseInt(n, 10) - 1).filter((i) => Number.isInteger(i) && s.list[i]);
        idx = [...new Set(idx)];
        if (!idx.length) { await send(api, bad(deco, 'اكتب رقم المجموعة بعد الكلمة، مثال: قبول 1 3'), event.threadID, event.messageID); return true; }

        let out = `${HEAD}\n\n`;
        for (const i of idx) {
            const item = s.list[i];
            if (item.done) { out += `↪️ سبق معالجتها: ${item.name}\n`; continue; }
            if (isAccept) {
                const r = await send(api, '⌬ ━━ 𝙈𝙄𝙍𝘼 ━━ ⌬\n\nتم قبول المجموعة بنجاح! شكراً لإضافتي.', item.threadID);
                if (r.err) out += `⚠️ تعذّر قبول: ${item.name}\n`; else { item.done = true; out += `✅ تم قبول: ${item.name}\n`; }
            } else {
                const r = await call(api, 'deleteThread', [item.threadID]);
                if (r.err) out += `⚠️ تعذّر رفض: ${item.name}\n`; else { item.done = true; out += `❌ تم رفض: ${item.name}\n`; }
            }
        }
        if (s.list.every((x) => x.done)) { sessions.delete(key); try { api.unsendMessage(key, () => {}); } catch (_) { /* تجاهل */ } }
        await send(api, out, event.threadID, event.messageID);
        return true;
    } catch (e) { console.error('[طلبات]', e); return false; }
};
