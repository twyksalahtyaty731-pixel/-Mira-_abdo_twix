/**
 * .اغنية <اسم الأغنية أو رابط> — يبحث ويرسل الأغنية كملف صوتي مع غلافها.
 * نسخة محسّنة: تقدّم حقيقي، بحث متوازي (يوتيوب + ساوندكلاود)، ذاكرة مؤقتة للأغاني المكررة،
 * طابور بدل رفض الطلبات، ومهلة على كل خطوة حتى لا يتجمد الأمر أبداً.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { spawn } = require('child_process');
const axios = require('axios');
const delay = ms => new Promise(r => setTimeout(r, ms));

module.exports.config = {
    name: 'اغنية', aliases: ['song', 'اغنيه', 'أغنية', 'music', 'غنية'],
    description: 'ابحث عن أغنية وأرسلها كملف صوتي مع غلافها',
    usage: 'اغنية <اسم الأغنية أو رابطها>', category: 'media', cooldown: 10, adminOnly: false
};

// ───────────── الإعدادات (كلها قابلة للتعديل من متغيرات راندر) ─────────────
const MAX_MB = 25, MAX_MIN = Number(process.env.SONG_MAX_MIN) || 10;
const ATTEMPT_MS = (Number(process.env.SONG_TIMEOUT_S) || 100) * 1000;    // مهلة كل محاولة تحميل
const SEND_MS = 90 * 1000;                                                 // مهلة إرسال الملف
const SC_DELAY_MS = 12000;                                                 // إن لم يبدأ يوتيوب التنزيل خلال هذه المدة نبدأ ساوندكلاود بالتوازي
const MAX_PARALLEL = Number(process.env.SONG_PARALLEL) || 2, MAX_QUEUE = 4;
const CACHE_MAX = 6, CACHE_TTL = 40 * 60 * 1000;

// صيغ صوتية خفيفة أولاً (128kbps كافية لماسنجر وأسرع بكثير)
const FORMAT = 'bestaudio[ext=m4a][abr<=140][filesize<25M]/bestaudio[ext=m4a][filesize<25M]/bestaudio[ext=m4a][filesize_approx<25M]/bestaudio[ext=mp3]/bestaudio[ext=m4a]/bestaudio[protocol^=http]/bestaudio';
const AUDIO_EXT = ['.m4a', '.mp3', '.opus', '.webm', '.ogg', '.aac'];
const TMP = os.tmpdir();
const CACHE_DIR = path.join(TMP, 'kira-songcache');

// ───────────── أدوات عامة ─────────────
const extractUrl = text => { const m = String(text || '').match(/https?:\/\/[^\s<>"']+/i); return m ? m[0].replace(/[)\].,،]+$/, '') : null; };
function isSafeUrl(u) {
    let url; try { url = new URL(u); } catch (e) { return false; }
    if (!/^https?:$/.test(url.protocol)) return false;
    const h = url.hostname.toLowerCase();
    if (h === 'localhost' || h.endsWith('.local') || h.endsWith('.internal') || h.includes(':')) return false;
    if (/^\d+\.\d+\.\d+\.\d+$/.test(h)) {
        const [a, b] = h.split('.').map(Number);
        if (a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168)) return false;
    }
    return true;
}
const norm = s => String(s || '').toLowerCase().replace(/\s+/g, ' ').trim();
const bar = p => { const n = Math.max(0, Math.min(5, Math.round(p / 20))); return '▰'.repeat(n) + '▱'.repeat(5 - n); };

// كوكيز يوتيوب (اختياري): YTDLP_COOKIES (نص ملف cookies.txt) أو YTDLP_COOKIES_FILE
let cookieFile = null;
function cookieArgs() {
    try {
        const direct = process.env.YTDLP_COOKIES_FILE;
        if (direct && fs.existsSync(direct)) return ['--cookies', direct];
        const text = process.env.YTDLP_COOKIES;
        if (!text) return [];
        if (!cookieFile || !fs.existsSync(cookieFile)) {
            cookieFile = path.join(TMP, 'kira-yt-cookies.txt');
            fs.writeFileSync(cookieFile, text.replace(/\\n/g, '\n'), { mode: 0o600 });
        }
        return ['--cookies', cookieFile];
    } catch (e) { return []; }
}
const extraArgs = () => (process.env.YTDLP_EXTRA_ARGS || '').split(/\s+/).filter(Boolean);

// إرسال برسالة مع مهلة: لا ننتظر callback مكتبة الدخول للأبد
function send(api, msg, threadID, replyTo, ms = 25000) {
    return new Promise(resolve => {
        let done = false;
        const t = setTimeout(() => { if (!done) { done = true; resolve({ err: new Error('timeout'), timeout: true, info: null }); } }, ms);
        const fin = (err, info) => { if (done) return; done = true; clearTimeout(t); resolve({ err: err || null, info }); };
        try { api.sendMessage(msg, threadID, (err, info) => fin(err, info), replyTo); }
        catch (e) { fin(e, null); }
    });
}

// ───────────── طابور بدل رفض الطلبات ─────────────
let running = 0;
const waiting = [];
function acquireSlot() {
    if (running < MAX_PARALLEL) { running++; return { pos: 0, ready: Promise.resolve() }; }
    if (waiting.length >= MAX_QUEUE) return null;
    const pos = waiting.length + 1;
    return { pos, ready: new Promise(res => waiting.push(() => { running++; res(); })) };
}
function releaseSlot() {
    running = Math.max(0, running - 1);
    const next = waiting.shift();
    if (next) next();
}

// ───────────── الذاكرة المؤقتة للأغاني ─────────────
const cache = new Map();   // key -> { file, thumb, title, source, at }
function cacheKey(k) { return crypto.createHash('md5').update(norm(k)).digest('hex').slice(0, 16); }
function rmQuiet(f) { try { if (f) fs.unlinkSync(f); } catch (e) { /* تجاهل */ } }
function cacheGet(k) {
    const e = cache.get(cacheKey(k));
    if (!e) return null;
    if (Date.now() - e.at > CACHE_TTL || !fs.existsSync(e.file)) { cache.delete(cacheKey(k)); rmQuiet(e.file); rmQuiet(e.thumb); return null; }
    return e;
}
function cachePut(k, file, thumb, title, source) {
    try {
        fs.mkdirSync(CACHE_DIR, { recursive: true });
        const key = cacheKey(k);
        const dest = path.join(CACHE_DIR, key + path.extname(file));
        fs.copyFileSync(file, dest);
        let tdest = null;
        if (thumb && fs.existsSync(thumb)) { tdest = path.join(CACHE_DIR, key + '.jpg'); fs.copyFileSync(thumb, tdest); }
        cache.set(key, { file: dest, thumb: tdest, title, source, at: Date.now() });
        while (cache.size > CACHE_MAX) {
            const oldest = [...cache.entries()].sort((a, b) => a[1].at - b[1].at)[0];
            cache.delete(oldest[0]); rmQuiet(oldest[1].file); rmQuiet(oldest[1].thumb);
        }
    } catch (e) { /* الذاكرة المؤقتة اختيارية */ }
}
// تنظيف بقايا التشغيلات السابقة
try {
    for (const f of fs.readdirSync(TMP)) if (/^kira-song-/.test(f)) rmQuiet(path.join(TMP, f));
    if (fs.existsSync(CACHE_DIR)) for (const f of fs.readdirSync(CACHE_DIR)) rmQuiet(path.join(CACHE_DIR, f));
} catch (e) { /* تجاهل */ }

// ───────────── الغلاف ─────────────
async function fetchThumb(url, dest) {
    try {
        if (!/^https?:\/\//i.test(url || '')) return null;
        let u = url.replace('/vi_webp/', '/vi/').replace(/\.webp(\?|$)/, '.jpg$1');
        const res = await axios.get(u, { responseType: 'arraybuffer', timeout: 10000, maxContentLength: 3 * 1024 * 1024, headers: { 'User-Agent': 'Mozilla/5.0' } });
        const b = Buffer.from(res.data);
        const ok = (b[0] === 0xFF && b[1] === 0xD8) || (b[0] === 0x89 && b[1] === 0x50);   // jpeg أو png فقط
        if (!ok) return null;
        fs.writeFileSync(dest, b);
        return dest;
    } catch (e) { return null; }
}

// ───────────── تشغيل yt-dlp مع تقدّم حقيقي ─────────────
function runDl(bin, attempt, id, hooks) {
    const prefix = path.join(TMP, `kira-song-${id}-${attempt.tag}`);
    const args = [
        ...cookieArgs(), ...extraArgs(), ...(attempt.extra || []),
        '--no-playlist', '--no-warnings', '--restrict-filenames',
        '--socket-timeout', '15', '--retries', '2', '--fragment-retries', '2', '-N', '4',
        '--max-filesize', `${MAX_MB}M`, '--match-filter', `!is_live & duration<=${MAX_MIN * 60}`,
        '-f', FORMAT,
        '--progress', '--newline', '--progress-template', 'download:P %(progress._percent_str)s',
        '-o', `${prefix}.%(ext)s`,
        '--print', 'I\t%(title).70s\t%(thumbnail)s\t%(webpage_url)s', '--no-simulate', '--', attempt.target
    ];
    let child, killed = false, timedOut = false, stderr = '', buf = '';
    const state = { pct: 0, title: '', thumbUrl: '', pageUrl: '', thumbPromise: null };
    const promise = new Promise(resolve => {
        try { child = spawn(bin, args, { env: { ...process.env, LC_ALL: 'C.UTF-8' } }); }
        catch (e) { return resolve({ ok: false, err: String(e.message || e), file: null }); }
        const timer = setTimeout(() => { timedOut = true; try { child.kill('SIGKILL'); } catch (e) { /* تجاهل */ } }, ATTEMPT_MS);
        const onLine = line => {
            line = line.replace(/\r/g, '');
            if (line.startsWith('I\t')) {
                const [, title, thumb, page] = line.split('\t');
                state.pageUrl = (page || '').trim();
                state.title = (title || '').trim(); state.thumbUrl = (thumb || '').trim();
                if (state.thumbUrl && state.thumbUrl !== 'NA') state.thumbPromise = fetchThumb(state.thumbUrl, `${prefix}.jpg`);
                hooks.onInfo && hooks.onInfo(state);
            } else if (line.startsWith('P ')) {
                const p = parseFloat(line.slice(2));
                if (!isNaN(p)) { state.pct = p; hooks.onPct && hooks.onPct(p, state); }
            }
        };
        child.stdout.on('data', d => { buf += d.toString('utf8'); let i; while ((i = buf.indexOf('\n')) >= 0) { onLine(buf.slice(0, i)); buf = buf.slice(i + 1); } });
        child.stderr.on('data', d => { if (stderr.length < 8000) stderr += d.toString('utf8'); });
        child.on('error', e => { clearTimeout(timer); resolve({ ok: false, err: String(e.message || e), file: null }); });
        child.on('close', async code => {
            clearTimeout(timer);
            if (buf) onLine(buf);
            const files = fs.readdirSync(TMP).filter(f => f.startsWith(`kira-song-${id}-${attempt.tag}.`) && !f.endsWith('.part') && !f.endsWith('.ytdl') && AUDIO_EXT.includes(path.extname(f).toLowerCase()));
            const file = !killed && files.length ? path.join(TMP, files[0]) : null;
            let thumb = null;
            if (file && state.thumbPromise) { try { thumb = await Promise.race([state.thumbPromise, delay(8000).then(() => null)]); } catch (e) { /* تجاهل */ } }
            resolve({ ok: !!file, file, thumb, title: state.title, pageUrl: state.pageUrl, stderr, code, timedOut });
        });
    });
    return { promise, kill: () => { killed = true; try { child && child.kill('SIGKILL'); } catch (e) { /* تجاهل */ } }, state };
}

// بحث متوازي: يوتيوب أولاً، وإن تأخر أو فشل يبدأ ساوندكلاود، وأول نتيجة ناجحة تفوز
async function acquire(bin, input, url, id, ui) {
    const plan = url
        ? [{ tag: 'u', label: 'الرابط', target: url }]
        : [{ tag: 'y', label: 'يوتيوب', target: 'ytsearch1:' + input }, { tag: 's', label: 'ساوندكلاود', target: 'scsearch1:' + input }];
    const active = new Map();
    const errors = [];
    let next = 0, tickFired = false;

    const launch = () => {
        const a = plan[next++];
        const r = runDl(bin, a, id, { onInfo: st => ui.info(a, st), onPct: (p, st) => ui.pct(a, p, st) });
        active.set(a.tag, { a, r, p: r.promise.then(res => ({ a, res })) });
    };
    launch();

    while (active.size) {
        const racers = [...active.values()].map(x => x.p);
        let tickTimer = null;
        if (!tickFired && next < plan.length) racers.push(new Promise(r => { tickTimer = setTimeout(() => r({ tick: true }), SC_DELAY_MS); }));
        const got = await Promise.race(racers);
        if (tickTimer) clearTimeout(tickTimer);

        if (got.tick) {
            tickFired = true;
            const anyProgress = [...active.values()].some(x => x.r.state.pct > 0);
            if (!anyProgress && next < plan.length) launch();
            continue;
        }
        active.delete(got.a.tag);
        if (got.res.ok) {
            for (const x of active.values()) x.r.kill();
            return { ok: true, ...got.res, source: got.a.label, errors };
        }
        errors.push({ label: got.a.label, stderr: got.res.stderr || got.res.err || '', timedOut: got.res.timedOut });
        console.log(`[اغنية] فشل ${got.a.label}:`, String(got.res.stderr || got.res.err || (got.res.timedOut ? 'timeout' : '')).trim().split('\n').slice(-3).join(' | ').slice(0, 300));
        if (!active.size && next < plan.length) launch();
    }
    return { ok: false, errors };
}

function explain(errors) {
    const all = errors.map(e => (e.timedOut ? 'timeout ' : '') + e.stderr).join('\n').toLowerCase();
    if (/larger than max-filesize|file is larger/.test(all)) return `الأغنية أكبر من ${MAX_MB} ميجا`;
    if (/does not pass filter/.test(all)) return `الأغنية أطول من ${MAX_MIN} دقائق`;
    if (/unsupported url/.test(all)) return 'هذا الرابط غير مدعوم';
    if (/sign in to confirm|not a bot|cookies/.test(all)) return 'يوتيوب يحظر سيرفر البوت حالياً (يحتاج كوكيز YTDLP_COOKIES)، وساوندكلاود لم يعطِ نتيجة';
    if (/private|unavailable|removed|not available in your country|geo/.test(all)) return 'هذا المقطع غير متاح (خاص أو محظور في المنطقة)';
    if (/ffmpeg|ffprobe/.test(all) && /not found|not installed/.test(all)) return 'أداة ffmpeg غير موجودة على السيرفر';
    if (/403|429|too many requests/.test(all)) return 'تم حظر الطلبات مؤقتاً من المصدر، أعد المحاولة بعد قليل';
    if (/timeout/.test(all)) return 'انتهت مهلة التحميل، جرّب أغنية أقصر أو أعد المحاولة';
    return 'لم أجد الأغنية أو تعذّر تحميلها، جرّب اسماً آخر أو أضف اسم المغني';
}

// ───────────── الأمر ─────────────
module.exports.run = async ({ api, event, args, helpers, deco, cfg }) => {
    const threadID0 = String(event.threadID);
    const reply = async t => { const r = await send(api, t, threadID0, event.messageID, 20000); if (r.err) console.log('[اغنية] فشل إرسال رسالة نصية:', r.err && (r.err.error || r.err.message || r.err)); return r; };
    const p = cfg.getPrefix();

    let input = args.join(' ').trim();
    if (!input && event.type === 'message_reply' && event.messageReply) input = String(event.messageReply.body || '').trim();
    input = input.replace(/[\u0000-\u001f]/g, ' ').trim();
    if (!input) return reply(deco.warning(`اكتب اسم الأغنية بعد الأمر\nمثال: ${p}اغنية سيد خليفة`));
    if (input.length > 120) return reply(deco.warning('الاسم طويل جدًا'));
    const url = extractUrl(input);
    if (url && !isSafeUrl(url)) return reply(deco.warning('هذا الرابط غير مسموح'));

    const key = url || input;
    const threadID = String(event.threadID);

    // 1) من الذاكرة المؤقتة: فوري
    const hit = cacheGet(key);
    if (hit) {
        const att = [hit.thumb, hit.file].filter(Boolean).map(f => fs.createReadStream(f));
        const r = await send(api, { body: `🎵 ${hit.title}\n🔎 المصدر: ${hit.source}`, attachment: att }, threadID, event.messageID, SEND_MS);
        if (!r.err) return;
        return reply(deco.errorBox('تعذّر إرسال الملف الصوتي'));
    }

    // 2) الطابور
    const slot = acquireSlot();
    if (!slot) return reply(deco.warning('البوت مشغول جداً الآن، حاول بعد قليل'));
    if (slot.pos > 0) await send(api, `⏳ في الانتظار… أنت رقم ${slot.pos} في الطابور`, threadID, event.messageID, 10000);
    await slot.ready;

    const id = `${Date.now()}-${Math.floor(Math.random() * 1e6)}`;
    let msgID = null, progressOn = true, lastEdit = 0, lastText = '';
    const cleanup = () => { try { for (const f of fs.readdirSync(TMP)) if (f.startsWith(`kira-song-${id}-`)) rmQuiet(path.join(TMP, f)); } catch (e) { /* تجاهل */ } };

    const setProgress = (text, force) => {
        if (!progressOn || !msgID || text === lastText || typeof api.editMessage !== 'function') return;
        const now = Date.now();
        if (!force && now - lastEdit < 3500) return;
        lastEdit = now; lastText = text;
        try { api.editMessage(text, msgID, () => {}); } catch (e) { /* تجاهل */ }
    };
    const dropProgress = () => {
        progressOn = false;
        if (msgID && typeof api.unsendMessage === 'function') { try { api.unsendMessage(String(msgID), () => {}); } catch (e) { /* تجاهل */ } }
    };

    try {
        const first = await send(api, `🔎 جاري البحث عن «${input.slice(0, 60)}»…`, threadID, event.messageID, 15000);
        if (first.info && first.info.messageID) msgID = first.info.messageID;
        if (first.err) console.log('[اغنية] فشل إرسال رسالة الانتظار:', first.err && (first.err.error || first.err.message || first.err));

        const errBox = t => (deco && typeof deco.errorBox === 'function') ? deco.errorBox(t) : '❌ ' + t;
        const warnBox = t => (deco && typeof deco.warning === 'function') ? deco.warning(t) : '⚠️ ' + t;
        // نرسل النتيجة أو الخطأ أولاً ثم نحذف رسالة الانتظار، حتى لا تختفي بلا أثر
        const finish = async text => { await reply(text); dropProgress(); };

        let bin;
        try { bin = await require('../../utils/ytdlp').ensure(); }
        catch (e) { console.log('[اغنية] ytdlp.ensure:', e && e.message); return finish(errBox('تعذّر تجهيز أداة التحميل، حاول لاحقًا')); }

        let curTitle = '';
        const ui = {
            info: (a, st) => { curTitle = st.title || curTitle; setProgress(`🎵 ${curTitle || input}\n📥 جاري التحميل من ${a.label}…`, true); },
            pct: (a, pct, st) => setProgress(`🎵 ${st.title || curTitle || input}\n${bar(pct)} ${Math.floor(pct)}%`)
        };
        const res = await acquire(bin, input, url, id, ui);

        if (!res.ok) return finish(errBox(explain(res.errors)));
        if (fs.statSync(res.file).size > MAX_MB * 1024 * 1024) return finish(warnBox(`الأغنية أكبر من ${MAX_MB} ميجا`));

        const title = res.title || input;
        setProgress(`🎵 ${title}\n▰▰▰▰▰ 100%\n📤 جاري الإرسال…`, true);

        const body = `🎵 ${title}\n🔎 المصدر: ${res.source}`;
        const withCover = res.thumb && fs.existsSync(res.thumb);
        let r = await send(api, { body, attachment: [...(withCover ? [fs.createReadStream(res.thumb)] : []), fs.createReadStream(res.file)] }, threadID, event.messageID, SEND_MS);
        if (r.err && !r.timeout && withCover) {          // فشل الغلاف مع الصوت: أعد إرسال الصوت وحده
            console.log('[اغنية] فشل الإرسال مع الغلاف، أعيد بدونه:', r.err && (r.err.error || r.err.message || r.err));
            r = await send(api, { body, attachment: fs.createReadStream(res.file) }, threadID, event.messageID, SEND_MS);
        }
        if (r.err) {
            const why = String((r.err && (r.err.error || r.err.message)) || r.err).slice(0, 150);
            console.log('[اغنية] فشل الإرسال:', why, r.timeout ? '(مهلة)' : '');
            if (r.timeout) return finish(warnBox('تأخر إرسال الملف، قد يصل بعد قليل'));
            // رفع الملف فشل: نرسل رابط الأغنية بدل الصمت
            const link = res.pageUrl && /^https?:/.test(res.pageUrl) ? `\nهذا رابطها: ${res.pageUrl}` : '';
            return finish(errBox(`وجدت الأغنية لكن تعذّر رفعها إلى ماسنجر.${link}\nالسبب: ${why}`));
        }
        dropProgress();
        cachePut(key, res.file, withCover ? res.thumb : null, title, res.source);
    } catch (e) {
        console.log('[اغنية] خطأ غير متوقع:', e && e.stack || e);
        try { await reply('❌ حدث خطأ غير متوقع: ' + String(e && e.message || e).slice(0, 120)); } catch (e2) { /* تجاهل */ }
        dropProgress();
    } finally {
        progressOn = false;
        cleanup();
        setTimeout(cleanup, 6000);      // يلتقط ما كتبه yt-dlp المقتول متأخراً
        releaseSlot();
    }
};

module.exports._test = { isSafeUrl, extractUrl, explain, bar, cache };
