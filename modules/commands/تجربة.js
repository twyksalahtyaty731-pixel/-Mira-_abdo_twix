/**
 * 🩺 فحص_الارسال — للمطور: يختبر ما الذي يفشل بالضبط عند إرسال الأغاني وفيديوهات تيك توك.
 * يجرّب: رسالة نصية، صورة، ملف صوتي، ثم أداة yt-dlp وبحث يوتيوب، ثم مفتاح RapidAPI.
 * ويكتب لك النتيجة في المحادثة (✅ أو ❌ مع سبب الخطأ).
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const zlib = require('zlib');
const { execFile } = require('child_process');

module.exports.config = {
    name: 'فحص_الارسال', aliases: ['فحص_الإرسال', 'diag', 'فحصارسال'],
    description: 'يفحص سبب عدم وصول الأغاني وفيديوهات تيك توك',
    usage: 'فحص_الارسال', category: 'tools', cooldown: 20, adminOnly: true
};

const errText = e => String((e && (e.error || e.message)) || e || 'خطأ غير معروف').slice(0, 160);
function send(api, msg, tid, ms = 40000) {
    return new Promise(resolve => {
        let done = false;
        const t = setTimeout(() => { if (!done) { done = true; resolve({ err: 'مهلة: لم يرجع ردّ من فيسبوك خلال ' + ms / 1000 + ' ثانية' }); } }, ms);
        try { api.sendMessage(msg, tid, (err, info) => { if (done) return; done = true; clearTimeout(t); resolve({ err: err ? errText(err) : null, info }); }); }
        catch (e) { if (!done) { done = true; clearTimeout(t); resolve({ err: errText(e) }); } }
    });
}

// ملف PNG صغير صالح (مربع أحمر 64×64) بدون أي مكتبة
function makePng(file) {
    const w = 64, h = 64, raw = Buffer.alloc((w * 3 + 1) * h);
    for (let y = 0; y < h; y++) { const o = y * (w * 3 + 1); raw[o] = 0; for (let x = 0; x < w; x++) { raw[o + 1 + x * 3] = 220; raw[o + 2 + x * 3] = 40; raw[o + 3 + x * 3] = 60; } }
    const crcT = (() => { const t = []; for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
    const crc = b => { let c = 0xFFFFFFFF; for (const x of b) c = crcT[(c ^ x) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; };
    const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
    const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
    fs.writeFileSync(file, Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]));
}
// ملف WAV صامت (ثانيتان) لاختبار رفع الصوت
function makeWav(file) {
    const rate = 8000, n = rate * 2, b = Buffer.alloc(44 + n, 128);
    b.write('RIFF', 0); b.writeUInt32LE(36 + n, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22);
    b.writeUInt32LE(rate, 24); b.writeUInt32LE(rate, 28); b.writeUInt16LE(1, 32); b.writeUInt16LE(8, 34); b.write('data', 36); b.writeUInt32LE(n, 40);
    fs.writeFileSync(file, b);
}
const run = (bin, args, ms) => new Promise(resolve => execFile(bin, args, { timeout: ms, maxBuffer: 1024 * 1024 }, (err, so, se) => resolve({ err, out: String(so || '').trim(), se: String(se || '').trim() })));

module.exports.run = async ({ api, event, cfg }) => {
    const tid = String(event.threadID);
    if (!(cfg && cfg.isAdmin && cfg.isAdmin(String(event.senderID)))) return send(api, '🔒 للمطور فقط', tid);
    const rep = [];
    const tmp = os.tmpdir(), stamp = Date.now();
    const png = path.join(tmp, `diag-${stamp}.png`), wav = path.join(tmp, `diag-${stamp}.wav`);
    try {
        await send(api, '🩺 بدأ الفحص… سيستغرق نحو دقيقة.', tid);

        let r = await send(api, 'اختبار رسالة نصية', tid, 20000);
        rep.push(`${r.err ? '❌' : '✅'} رسالة نصية${r.err ? ': ' + r.err : ''}`);

        makePng(png);
        r = await send(api, { body: 'اختبار صورة', attachment: fs.createReadStream(png) }, tid);
        rep.push(`${r.err ? '❌' : '✅'} رفع صورة${r.err ? ': ' + r.err : ''}`);

        makeWav(wav);
        r = await send(api, { body: 'اختبار ملف صوتي', attachment: fs.createReadStream(wav) }, tid);
        rep.push(`${r.err ? '❌' : '✅'} رفع ملف صوتي${r.err ? ': ' + r.err : ''}`);

        // yt-dlp
        let bin = null;
        try { bin = await require('../../utils/ytdlp').ensure(); } catch (e) { rep.push('❌ أداة yt-dlp: ' + errText(e)); }
        if (bin) {
            const v = await run(bin, ['--version'], 15000);
            rep.push(v.err ? `❌ تشغيل yt-dlp: ${errText(v.err)}` : `✅ yt-dlp إصدار ${v.out}`);
            if (!v.err) {
                const y = await run(bin, ['--no-warnings', '--skip-download', '--socket-timeout', '15', '--print', '%(title).40s', 'ytsearch1:test'], 45000);
                rep.push(y.out ? `✅ بحث يوتيوب يعمل (${y.out.split('\n')[0]})` : `❌ بحث يوتيوب: ${(y.se || errText(y.err)).split('\n').slice(-1)[0].slice(0, 140)}`);
                const s = await run(bin, ['--no-warnings', '--skip-download', '--socket-timeout', '15', '--print', '%(title).40s', 'scsearch1:test'], 45000);
                rep.push(s.out ? '✅ بحث ساوندكلاود يعمل' : `❌ بحث ساوندكلاود: ${(s.se || errText(s.err)).split('\n').slice(-1)[0].slice(0, 140)}`);
            }
        }
        const ff = await run('ffmpeg', ['-version'], 8000);
        rep.push(ff.err ? '⚠️ ffmpeg غير موجود (غير ضروري للأغاني)' : '✅ ffmpeg موجود');

        // تيك توك
        rep.push(process.env.RAPIDAPI_KEY ? '✅ RAPIDAPI_KEY مضبوط' : '⚠️ RAPIDAPI_KEY غير مضبوط (تيك توك سيعتمد على tikwm وقد يحجبه Cloudflare)');

        rep.push('', 'الخلاصة: أي سطر ❌ هو سبب المشكلة. إن فشل رفع الصورة أو الصوت فالمشكلة من حساب فيسبوك/مكتبة الدخول وليست من الأمر.');
        await send(api, '🩺 نتيجة الفحص\n━━━━━━━━━━━\n' + rep.join('\n'), tid, 20000);
    } finally {
        for (const f of [png, wav]) { try { fs.unlinkSync(f); } catch (_) { /* تجاهل */ } }
    }
};
