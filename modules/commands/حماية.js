/**
 * 🛡 حماية_الادمنز — يمنع إضافة أو إزالة الأدمنز في المجموعة.
 * إذا رفع أحدٌ شخصاً أدمن: يُزال الأدمن الجديد فوراً ويُعزل من رفعه.
 * إذا أزال أحدٌ شخصاً أدمن: يُعاد الأدمن المزال فوراً ويُعزل من أزاله.
 * (إلا المطور والمسموح لهم).
 *
 *   حماية_الادمنز             عرض الحالة
 *   حماية_الادمنز تفعيل       تفعيل الحماية في هذه المجموعة
 *   حماية_الادمنز ايقاف       إيقافها
 *   حماية_الادمنز سماح <id>   (أو بالرد على رسالته) يسمح له بتعديل الأدمنز
 *   حماية_الادمنز منع <id>    يلغي السماح
 *   حماية_الادمنز قائمة       المسموح لهم
 * للمطور فقط.
 */
const fs = require('fs');
const path = require('path');

module.exports.config = {
    name: 'حماية_الادمنز',
    aliases: ['حماية_الادمن', 'antiadmin', 'حماية_ادمن'],
    description: 'يمنع تعديل الأدمنز (إضافة أو إزالة) ويعزل المخالف',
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
    if (!event || event.type !== 'event' || event.logMessageType !== 'log:thread-admins') return;
    
    const data = event.logMessageData || {};
    const action = String(data.ADMIN_EVENT); // add_admin أو remove_admin
    
    // إذا لم يكن الحدث إضافة أو إزالة أدمن، نتجاهله
    if (action !== 'add_admin' && action !== 'remove_admin') return;

    const tid = String(event.threadID), target = String(data.TARGET_ID || ''), author = String(event.author || '');
    if (!target) return;

    const t = (load().threads[tid]) || {};
    if (!t.on) return;

    let botID = ''; try { botID = String(api.getCurrentUserID()); } catch (_) { /* تجاهل */ }
    const isDev = uid => { try { return !!(cfg && cfg.isAdmin && cfg.isAdmin(String(uid))); } catch (_) { return false; } };

    if (author === botID) return;                                   // تغيير من البوت نفسه
    if (target === botID || isDev(target)) return;                  // تعديل على البوت أو المطور مسموح
    if (isDev(author) || (t.allow || []).includes(author)) return; // المطور والمسموح لهم

    const key = `${tid}:${target}:${event.timestamp || ''}`;
    if (seen.has(key)) return;
    seen.set(key, Date.now());

    // 1) إرجاع الحالة السابقة (إزالة الأدمن الجديد أو إعادة الأدمن المزال)
    let e1 = null;
    if (action === 'add_admin') {
        e1 = await setAdmin(api, tid, target, false);
    } else if (action === 'remove_admin') {
        e1 = await setAdmin(api, tid, target, true);
    }

    // 2) عزل من قام بالفعل (مرة واحدة لكل شخص خلال دقيقة)
    const pk = `${tid}:${author}`;
    const first = author && !punished.has(pk);
    let e2 = null;
    if (first) {
        punished.set(pk, Date.now());
        await delay(600);
        e2 = await setAdmin(api, tid, author, false);
    }
    if (!first) return;

    const [an, tn] = await Promise.all([nameOf(api, helpers, author), nameOf(api, helpers, target)]);

    // ═══════════ الزخرفة الجديدة ═══════════
    const head = `●─────── ✾ ───────●\n` +
                 `  ⦿ ⟬ 🛡 حِمَايَةُ الأَدْمِنْز ⟭ ⦿\n` +
                 `┝━━━━━━━━━━━━━━━\n` +
                 `${action === 'add_admin' ? '┇ 🚫 لا يُسمح بإضافة أدمنز جدد' : '┇ 🚫 لا يُسمح بإزالة الأدمنز'}\n`;
                 
    const l1 = action === 'add_admin'
        ? (e1 ? `┇ ⚠️ تعذّرت إزالة الأدمن الجديد\n` : '┇ ✅ تمت إزالة الأدمن الجديد\n')
        : (e1 ? `┇ ⚠️ تعذّرت إعادة الأدمن المزال\n` : '┇ ✅ تمت إعادة الأدمن المزال\n');
        
    const l2 = e2 
        ? '┇ ⚠️ تعذّر عزل المخالف (قد يكون منشئ المجموعة)\n' 
        : '┇ ⚖️ تم عزل المخالف كعقاب\n';

    let body = head + l1 + l2 + `┝━━━━━━━━━━━━━━━\n┇ 👤 المخالف: `;
    const tags = [{ tag: an, id: author, fromIndex: body.length }];
    body += an + '\n┇ 🎯 الهدف: ';
    tags.push({ tag: tn, id: target, fromIndex: body.length });
    body += tn + '\n●─────── ✾ ───────●';
    
    await say(api, { body, mentions: tags }, tid);
};

/* ───────── أمر التحكم ───────── */
module.exports.run = async ({ api, event, args = [], cfg, helpers }) => {
    const tid = String(event.threadID);
    const reply = t => say(api, t, tid, event.messageID);
    if (!(cfg && cfg.isAdmin && cfg.isAdmin(String(event.senderID)))) return reply('🔒 هذا الأمر للمطور فقط.');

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
        return reply('🛡 تم تفعيل حماية الأدمنز في هذه المجموعة.\nأي شخص يضيف أو يزيل أدمن سيتم عزله فوراً.');
    }
    if (['ايقاف', 'إيقاف', 'off'].includes(sub)) {
        t.on = false; try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply('🔓 تم إيقاف حماية الأدمنز في هذه المجموعة.');
    }
    if (['سماح', 'اسمح', 'allow'].includes(sub)) {
        const id = pickId();
        if (!id) return reply(`اكتب المعرّف أو ردّ على رسالة الشخص:\n${p}حماية_الادمنز سماح <المعرّف>`);
        if (!t.allow.includes(id)) t.allow.push(id);
        try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply(`✅ سُمح لـ ${await nameOf(api, helpers, id)} بتعديل الأدمنز في هذه المجموعة.`);
    }
    if (['منع', 'الغاء', 'إلغاء', 'deny'].includes(sub)) {
        const id = pickId();
        if (!id) return reply(`اكتب المعرّف أو ردّ على رسالة الشخص:\n${p}حماية_الادمنز منع <المعرّف>`);
        t.allow = t.allow.filter(x => x !== id);
        try { save(d); } catch (e) { return reply('❌ تعذّر الحفظ: ' + e.message); }
        return reply('🚫 أُلغي سماحه.');
    }
    if (['قائمة', 'list'].includes(sub)) {
        if (!t.allow.length) return reply('لا يوجد مسموح لهم (غير المطور).');
        const names = await Promise.all(t.allow.map(id => nameOf(api, helpers, id)));
        return reply('✅ المسموح لهم:\n' + names.map((n, i) => `${i + 1}. ${n}`).join('\n'));
    }
    return reply(`🛡 حماية الأدمنز: ${t.on ? 'مفعّلة ✅' : 'متوقفة ⛔'}\nالمسموح لهم: ${t.allow.length}\n\n${p}حماية_الادمنز تفعيل | ايقاف\n${p}حماية_الادمنز سماح <معرّف أو رد>\n${p}حماية_الادمنز منع <معرّف أو رد>\n${p}حماية_الادمنز قائمة`);
};
