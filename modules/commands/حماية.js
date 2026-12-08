/**
 * 🛡 حماية_الادمنز — يحمي قائمة المسؤولين في المجموعة:
 */
const fs = require('fs');
const path = require('path');

module.exports.config = {
    name: 'حماية_الادمنز',
    aliases: ['حماية_الادمن', 'antiadmin', 'حماية_ادمن'],
    description: 'يمنع إضافة أدمنز جدد وإزالة الموجودين، ويعزل المخالف',
    usage: 'حماية_الادمنز [تفعيل | ايقاف | سماح | منع | قائمة]',
    category: 'tools',
    cooldown: 3,
    adminOnly: true
};

const DB = path.join(__dirname, '..', '..', 'Heba_DB', 'admin_guard.json');
const load = () => { try { const d = JSON.parse(fs.readFileSync(DB, 'utf8')); return d && d.threads ? d : { threads: {} }; } catch (_) { return { threads: {} }; } };
function save(d) {
    fs.mkdirSync(path.dirname(DB), { recursive: true });
    const tmp = DB + '.tmp';
    fs.writeFileSync(tmp, JSON.stringify(d, null, 2));
    fs.renameSync(tmp, DB);
}
const thread = (d, tid) => (d.threads[tid] = d.threads[tid] || { on: false, allow: [] });

// ───────────── الزخرفة ─────────────
const TOP = '●─────── ✾ ───────●';
const TITLE = ' ⦿ ⟬ 🛡 حِمَايَةُ الأَدْمِنْز ⟭ ⦿';
const SEP = '┝━━━━━━━━━━━━━━━';
const frame = lines => [TOP, TITLE, SEP, ...lines.map(l => '┇ ' + l), TOP].join('\n');

const delay = ms => new Promise(r => setTimeout(r, ms));
const say = (api, msg, tid, replyTo) => new Promise(r => { try { api.sendMessage(msg, tid, () => r(), replyTo); } catch (_) { r(); } });

const setAdmin = (api, tid, uid, status) => new Promise(resolve => {
    try { api.changeAdminStatus(String(tid), String(uid), status, err => resolve(err ? String(err.error || err.message || err) : null)); }
    catch (e) { resolve(String(e.message || e)); }
});

async function nameOf(api, helpers, uid) {
    try { const n = helpers && helpers.getName ? await helpers.getName(api, String(uid)) : ''; if (n) return String(n).slice(0, 40); } catch (_) { /* تجاهل */ }
    return String(uid);
}

const seen = new Map();          
const punished = new Map();      
setInterval(() => {
    const now = Date.now();
    for (const [k, t] of seen) if (now - t > 120000) seen.delete(k);
    for (const [k, t] of punished) if (now - t > 60000) punished.delete(k);
}, 60000).unref();

/* ───────── الحماية نفسها ───────── */
module.exports.onEvent = async ({ api, event, helpers, cfg }) => {
    // التحقق من نوع الحدث
    if (!event || event.type !== 'event' || event.logMessageType !== 'log:thread-admins') return;

    // 🛠️ سجل في الكونسول لمعرفة ما إذا كان الحدث يصل أم لا
    console.log(`[حماية_الادمنز] 📥 وصل حدث:`, JSON.stringify(event.logMessageData));

    const data = event.logMessageData || {};
    // دعم كلا الصيغتين للأمان
    const kind = String(data.ADMIN_EVENT || data.admin_event || '').toLowerCase();
    
    if (kind !== 'add_admin' && kind !== 'remove_admin') return;

    const tid = String(event.threadID), target = String(data.TARGET_ID || ''), author = String(event.author || '');
    if (!target) return;

    const t = (load().threads[tid]) || {};
    if (!t.on) return;

    let botID = ''; try { botID = String(api.getCurrentUserID()); } catch (_) { /* تجاهل */ }
    const isDev = uid => { try { return !!(cfg && cfg.isAdmin && cfg.isAdmin(String(uid))); } catch (_) { return false; } };

    if (author === botID) return;                                   
    if (target === botID) return;                                   
    if (isDev(author) || (t.allow || []).includes(author)) return; 
    if (kind === 'add_admin' && isDev(target)) return;             
    if (kind === 'remove_admin' && author === target) return;      

    const key = `${kind}:${tid}:${target}:${event.timestamp || ''}`;
    if (seen.has(key)) return;
    seen.set(key, Date.now());

    const adding = kind === 'add_admin';
    
    // التحقق مما إذا كان البوت أدمن (لكي يعرف أنه يستطيع تغيير الصلاحيات)
    let botIsAdmin = false;
    try {
        const threadInfo = await new Promise(r => api.getThreadInfo(tid, (e, info) => r(e ? null : info)));
        botIsAdmin = (threadInfo.adminIDs || []).some(a => String(a.id || a) === botID);
    } catch (e) {}

    // 1) التراجع عن المخالفة
    const e1 = await setAdmin(api, tid, target, !adding);

    // 2) عزل المخالف
    const pk = `${tid}:${author}`;
    if (!author || punished.has(pk)) return;
    punished.set(pk, Date.now());
    await delay(600);
    const e2 = await setAdmin(api, tid, author, false);

    const [an, tn] = await Promise.all([nameOf(api, helpers, author), nameOf(api, helpers, target)]);
    
    const lines = adding
        ? ['🚫 لا يُسمح بإضافة أدمنز جدد', e1 ? '⚠️ تعذّرت إزالة الأدمن الجديد' : '✅ تمت إزالة الأدمن الجديد']
        : ['🚫 لا يُسمح بإزالة أي مسؤول', e1 ? '⚠️ تعذّرت إعادة المسؤول' : '✅ تمت إعادة المسؤول إلى منصبه'];

    // إضافة تنبيه إذا لم يكن البوت أدمن
    if (!botIsAdmin) {
        lines.push('⚠️ البوت ليس أدمن بالمجموعة!');
    } else {
        lines.push(e2 ? '⚠️ تعذّر عزل المخالف (قد يكون منشئ المجموعة)' : '⚖ تم عزل المخالف كعقاب');
    }

    const head = [TOP, TITLE, SEP, ...lines.map(l => '┇ ' + l)].join('\n') + '\n';
    let body = head + '┇ 👤 المخالف: ';
    const tags = [{ tag: an, id: author, fromIndex: body.length }];
    body += an + `\n┇ ${adding ? '🎯 المضاف' : '👑 المسؤول'}: `;
    tags.push({ tag: tn, id: target, fromIndex: body.length });
    body += tn + '\n' + TOP;
    
    await say(api, { body, mentions: tags }, tid);
};

/* ───────── أمر التحكم ───────── */
module.exports.run = async ({ api, event, args = [], cfg, helpers }) => {
    const tid = String(event.threadID);
    const reply = lines => say(api, Array.isArray(lines) ? frame(lines) : frame([lines]), tid, event.messageID);
    if (!(cfg && cfg.isAdmin && cfg.isAdmin(String(event.senderID)))) return reply('🔒 هذا الأمر للمطور فقط');

    const sub = String(args[0] || '').toLowerCase();
    const d = load(), t = thread(d, tid);
    const p = cfg.getPrefix ? cfg.getPrefix() : '.';

    const pickId = () => {
        if (event.type === 'message_reply' && event.messageReply && event.messageReply.senderID) return String(event.messageReply.senderID);
        const m = event.mentions && Object.keys(event.mentions)[0];
        if (m) return String(m);
        const n = String(args[1] || '').replace(/\D/g, '');
        return n.length >= 6 ? n : '';
    };

    if (['تفعيل', 'تشغيل', 'on'].includes(sub)) {
        t.on = true; try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply(['✅ تم تفعيل الحماية في هذه المجموعة', '🚫 لا إضافة أدمنز جدد', '🚫 لا إزالة أي مسؤول', '⚖ يُعزل المخالف فوراً']);
    }
    if (['ايقاف', 'إيقاف', 'off'].includes(sub)) {
        t.on = false; try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply('🔓 تم إيقاف الحماية في هذه المجموعة');
    }
    if (['سماح', 'اسمح', 'allow'].includes(sub)) {
        const id = pickId();
        if (!id) return reply([`اكتب المعرّف أو ردّ على رسالة الشخص`, `${p}حماية_الادمنز سماح <المعرّف>`]);
        if (!t.allow.includes(id)) t.allow.push(id);
        try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply(`✅ سُمح لـ ${await nameOf(api, helpers, id)} بتغيير الأدمنز`);
    }
    if (['منع', 'الغاء', 'إلغاء', 'deny'].includes(sub)) {
        const id = pickId();
        if (!id) return reply([`اكتب المعرّف أو ردّ على رسالة الشخص`, `${p}حماية_الادمنز منع <المعرّف>`]);
        t.allow = t.allow.filter(x => x !== id);
        try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply('🚫 أُلغي سماحه');
    }
    if (['قائمة', 'list'].includes(sub)) {
        if (!t.allow.length) return reply('📋 لا يوجد مسموح لهم (غير المطور)');
        const names = await Promise.all(t.allow.map(id => nameOf(api, helpers, id)));
        return reply(['📋 المسموح لهم:', ...names.map((n, i) => `${i + 1}. ${n}`)]);
    }
    return reply([
        `📊 الحالة: ${t.on ? 'مفعّلة ✅' : 'متوقفة ⛔'}`,
        `👥 المسموح لهم: ${t.allow.length}`,
        SEP.slice(2),
        `${p}حماية_الادمنز تفعيل | ايقاف`,
        `${p}حماية_الادمنز سماح <معرّف أو رد>`,
        `${p}حماية_الادمنز منع <معرّف أو رد>`,
        `${p}حماية_الادمنز قائمة`
    ]);
};
