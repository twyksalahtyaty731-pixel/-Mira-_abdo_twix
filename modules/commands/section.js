const axios = require("axios");
const fs = require("fs-extra");
const os = require("os");
const path = require("path");

const base = "https://www.myinstants.com";
const headers = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
    "Accept": "application/json,text/html,*/*",
    "Accept-Language": "en-US,en;q=0.9"
};

// ═══════════════════════════════════════════════
// 🎨 الزخرفة الموحدة (نفس قائمة الأوامر)
// ═══════════════════════════════════════════════
const topBorder = "❛ ━━━━━･ ❪☯❫ ･━━━━━ ❜";
const botName = "        ま MIRA  ᗷOT ま";

// ═══════════════════════════════════════════════
// 🎭 قاعدة الشخصيات
// ═══════════════════════════════════════════════
const NAMES = {
    "ناروتو": "naruto", "ساسكي": "sasuke", "ساكورا": "sakura", "كاكاشي": "kakashi",
    "ميناتو": "minato", "ايتاشي": "itachi", "مادارا": "madara", "اوبيتو": "obito",
    "جيرايا": "jiraiya", "هيناتا": "hinata", "غارا": "gaara", "جارا": "gaara",
    "بين": "pain naruto", "اوروتشيمارو": "orochimaru",
    "غوجو": "gojo", "جوجو": "gojo", "سوكونا": "sukuna", "ايتادوري": "itadori",
    "يوجي": "yuji", "ميغومي": "megumi", "نوبارا": "nobara", "توجي": "toji",
    "غيتو": "geto", "نانامي": "nanami", "تودو": "todo",
    "لوفي": "luffy", "زورو": "zoro", "سانجي": "sanji", "نامي": "nami",
    "ايس": "ace", "شانكس": "shanks", "لو": "trafalgar law", "تشوبر": "chopper", "بروك": "brook",
    "غوكو": "goku", "جوكو": "goku", "فيجيتا": "vegeta", "غوهان": "gohan", "فريزا": "frieza",
    "ايرين": "eren", "ليفاي": "levi", "ميكاسا": "mikasa", "ارمين": "armin",
    "تانجيرو": "tanjiro", "نيزوكو": "nezuko", "زينيتسو": "zenitsu", "اينوسكي": "inosuke",
    "رينغوكو": "rengoku", "موزان": "muzan", "اكازا": "akaza",
    "ايتشيغو": "ichigo", "ايزن": "aizen",
    "لايت": "light yagami", "ريوك": "ryuk",
    "غون": "gon", "كيلوا": "killua", "هيسوكا": "hisoka", "كورابيكا": "kurapika",
    "سايتاما": "saitama", "ديكو": "deku", "باكوغو": "bakugo",
    "اولمايت": "all might", "تودوروكي": "todoroki",
    "جوتارو": "jotaro", "ديو": "dio",
    "ادوارد": "edward elric", "لولوش": "lelouch",
    "انيا": "anya", "لـويد": "loid", "لـويـد": "loid", "يور": "yor",
    "دينجي": "denji", "ماكيما": "makima", "باور": "power", "اكي": "aki",
    "غينتوكي": "gintoki", "كاغورا": "kagura",
    "موب": "mob", "ريغن": "reigen",
    "سوبارو": "subaru", "ريم": "rem", "اميليا": "emilia",
    "ميغومين": "megumin", "كازوما": "kazuma", "اكوا": "aqua", "دارك": "darkness",
    "فيرن": "fern", "فيرين": "frieren", "ستارك": "stark", "هيميل": "himmel",
    "ثورفين": "thorfinn", "اشيلاد": "askeladd",
    "كانيكي": "kaneki", "توكا": "touka",
    "قاتس": "guts", "غريفيث": "griffith",
    "سبايك": "spike", "ميروم": "meruem", "كرولو": "chrollo", "نيتيرو": "netero"
};

module.exports.config = {
    name: "مقطع",
    aliases: ["anime_sound", "sound"],
    description: "يرسل مقطعاً صوتياً لشخصية أنمي",
    usage: "مقطع <اسم الشخصية> | مقطع قائمة",
    category: "media",
    cooldown: 5,
    adminOnly: false
};

// ═══════════════════════════════════════════════
// 🔍 البحث (طريقة 1: JSON API)
// ═══════════════════════════════════════════════
async function searchAPI(query) {
    const res = await axios.get(`${base}/api/v1/instants/`, {
        params: { name: query, page: 1 },
        headers,
        timeout: 10000
    });
    const data = res.data || {};
    if (!Array.isArray(data.results)) return [];
    return data.results.slice(0, 8).map(r => ({
        name: r.name || "sound",
        url: r.sound ? (r.sound.startsWith("http") ? r.sound : base + r.sound) : null
    })).filter(r => r.url);
}

// ═══════════════════════════════════════════════
// 🔍 البحث (طريقة 2: Regex Fallback)
// ═══════════════════════════════════════════════
async function searchScrape(query) {
    const url = `${base}/search/?name=${encodeURIComponent(query)}`;
    const { data } = await axios.get(url, { headers, timeout: 10000 });
    const html = String(data || "");
    const results = [];
    const seen = new Set();

    const regex = /play\s*\(\s*['"]([^'"]+\.(?:mp3|wav|ogg))['"]/gi;
    let m;
    while ((m = regex.exec(html)) !== null && results.length < 8) {
        const raw = m[1];
        const fullUrl = raw.startsWith("http") ? raw : base + raw;
        if (seen.has(fullUrl)) continue;
        seen.add(fullUrl);

        const before = html.slice(Math.max(0, m.index - 500), m.index);
        const nameMatch = before.match(/<a[^>]*class="[^"]*instant-link[^"]*"[^>]*>([^<]+)<\/a>/i)
                       || before.match(/<a[^>]*href="\/instant\/[^"]*"[^>]*>([^<]+)<\/a>/i);
        const name = nameMatch ? nameMatch[1].trim() : "sound";
        results.push({ name, url: fullUrl });
    }

    return results;
}

// ═══════════════════════════════════════════════
// 📋 قائمة الشخصيات المزخرفة (نفس ستايل قائمة الأوامر)
// ═══════════════════════════════════════════════
function listMessage(prefix = '.') {
    // إزالة المكررات (مثل: غارا / جارا)
    const seen = new Set();
    const chars = [];
    for (const [ar, en] of Object.entries(NAMES)) {
        const key = en.toLowerCase();
        if (seen.has(key)) continue;
        seen.add(key);
        chars.push(ar);
    }
    chars.sort((a, b) => a.localeCompare(b, 'ar'));

    let msg = `${topBorder}\n${botName}\n${topBorder}\n\n`;
    msg += `🔖 | الـمـطـور : 『 [ تـويـكـس ] 』\n`;
    msg += `🎭 | الأصوات المتاحة : [ ${chars.length} ]\n\n`;
    msg += `${topBorder}\n         🎬 شخصيات الأنمي\n${topBorder}\n\n`;

    // 3 شخصيات في كل سطر
    for (let i = 0; i < chars.length; i += 3) {
        const row = chars.slice(i, i + 3).map(c => `⚡ ${c}`).join('  ');
        msg += `${row}\n`;
    }

    msg += `\n${topBorder}\n`;
    msg += `💡 | للاستخدام :\n`;
    msg += `⚡ ${prefix}مقطع ناروتو\n`;
    msg += `⚡ ${prefix}مقطع غوجو\n`;
    msg += `⚡ ${prefix}مقطع لوفي\n\n`;
    msg += `${topBorder}`;

    return msg;
}

// ═══════════════════════════════════════════════
// 📖 رسالة الشرح المزخرفة
// ═══════════════════════════════════════════════
function helpMessage(prefix = '.') {
    return `${topBorder}\n${botName}\n${topBorder}\n\n` +
        `📖 | شرح أمر "مقطع"\n\n` +
        `${topBorder}\n         🎯 الوظيفة\n${topBorder}\n\n` +
        `يرسل مقطعاً صوتياً عشوائياً لشخصية أنمي\n` +
        `من أشهر مشاهدها وضحكاتها\n\n` +
        `${topBorder}\n         📝 الاستخدام\n${topBorder}\n\n` +
        `⚡ ${prefix}مقطع <اسم الشخصية>\n` +
        `⚡ ${prefix}مقطع قائمة — كل الشخصيات\n` +
        `⚡ ${prefix}مقطع شرح — هذا الشرح\n\n` +
        `${topBorder}\n         📚 أمثلة\n${topBorder}\n\n` +
        `⚡ ${prefix}مقطع ناروتو\n` +
        `⚡ ${prefix}مقطع غوجو\n` +
        `⚡ ${prefix}مقطع لوفي\n\n` +
        `${topBorder}`;
}

// ═══════════════════════════════════════════════
// 🎮 الأمر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const reply = t => helpers.reply(api, event, t);

    // الحصول على البادئة
    let prefix = '.';
    try {
        if (typeof cfg?.getPrefix === 'function') prefix = cfg.getPrefix();
        else if (cfg?.PREFIX) prefix = cfg.PREFIX;
    } catch (e) {}

    const query = args.join(" ").trim().toLowerCase();

    // 1. قائمة الأصوات
    if (
        query === "قائمة" ||
        query === "list" ||
        query === "الاصوات" ||
        query === "الأصوات" ||
        query === "قائمه" ||
        query === "القائمة"
    ) {
        return reply(listMessage(prefix));
    }

    // 2. الشرح / مساعدة
    if (
        !query ||
        query === "شرح" ||
        query === "help" ||
        query === "مساعدة" ||
        query === "؟" ||
        query === "?"
    ) {
        return reply(helpMessage(prefix));
    }

    // 3. البحث عن الشخصية
    const searchTerm = NAMES[query] || query;

    let results = [];
    try {
        results = await searchAPI(searchTerm);
    } catch (e) {
        console.log("[مقطع] API فشل، جرب scrape:", e.message);
    }

    if (!results.length) {
        try {
            results = await searchScrape(searchTerm);
        } catch (e) {
            console.error("[مقطع] scrape فشل:", e.message);
            return reply(`❌ فشل البحث: ${e.message}`);
        }
    }

    if (!results.length) {
        return reply(
            `${topBorder}\n\n` +
            `❌ | لم أجد مقطعاً لـ «${query}»\n\n` +
            `💡 | جرّب :\n` +
            `⚡ ${prefix}مقطع قائمة\n\n` +
            `${topBorder}`
        );
    }

    const pick = results[Math.floor(Math.random() * results.length)];

    try {
        const res = await axios.get(pick.url, {
            responseType: "arraybuffer",
            timeout: 20000,
            headers: { "User-Agent": headers["User-Agent"] },
            maxContentLength: 10 * 1024 * 1024
        });
        const buf = Buffer.from(res.data);
        if (buf.length < 500) return reply("❌ الملف صغير جداً أو تالف.");

        const file = path.join(os.tmpdir(), `anime_${Date.now()}.mp3`);
        fs.writeFileSync(file, buf);

        await new Promise(resolve => {
            api.sendMessage({
                body: `🔊 ${pick.name}\n🎭 ${query}`,
                attachment: fs.createReadStream(file)
            }, event.threadID, () => {
                fs.unlink(file, () => {});
                resolve();
            }, event.messageID);
        });

    } catch (e) {
        console.error("[مقطع] تحميل فشل:", e.message);
        return reply(`❌ فشل التحميل: ${e.message}`);
    }
};
