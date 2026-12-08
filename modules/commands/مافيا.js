const fs = require('fs-extra');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', '..', 'Heba_DB', 'mafia_game.json');

module.exports.config = {
    name: 'مافيا',
    aliases: ['mafia'],
    description: 'لعبة المافيا الاحترافية: إمبراطورية الظل',
    usage: 'مافيا [ملفي | عمليات | عملية <رقم> | حملات | حملة <رقم> | رشوة <مبلغ>]',
    category: 'games',
    cooldown: 3,
    adminOnly: false
};

// ═══════════════════════════════════════════════
// 🏅 نظام الرتب (بناءً على السمعة)
// ═══════════════════════════════════════════════
const RANKS = [
    { min: 0, name: 'رصيف الميناء' },
    { min: 100, name: 'قاطع طريق' },
    { min: 500, name: 'زعيم عصابة محلية' },
    { min: 1000, name: 'زعيم إقليمي' },
    { min: 5000, name: 'زعيم قاري' },
    { min: 10000, name: 'إمبراطور الظل' }
];

function getRank(rep) {
    let rank = RANKS[0].name;
    for (const r of RANKS) if (rep >= r.min) rank = r.name;
    return rank;
}

function getStage(rep) {
    if (rep >= 5000) return 'المرحلة الخامسة — إمبراطورية الظل 🌑';
    if (rep >= 1000) return 'المرحلة الرابعة — نخبة العالم 💎';
    if (rep >= 300) return 'المرحلة الثالثة — الجريمة الدولية 🌍';
    if (rep >= 50) return 'المرحلة الثانية — عالم العصابات 🏙';
    return 'المرحلة الأولى — عالم الشوارع 🌆';
}

// ═══════════════════════════════════════════════
// 🔫 العمليات (12 عملية مطابقة للقالب)
// ═══════════════════════════════════════════════
const OPERATIONS = [
    { id: 1, name: 'سرقة الشوارع 🥷', minRep: 0, chance: 90, minLoot: 80, maxLoot: 220, minRepGain: 2, maxRepGain: 4, minHeat: 8, maxHeat: 16, lossMin: 60, lossMax: 160 },
    { id: 2, name: 'سرقة السيارات الفاخرة 🚗', minRep: 0, chance: 90, minLoot: 150, maxLoot: 400, minRepGain: 2, maxRepGain: 5, minHeat: 10, maxHeat: 19, lossMin: 100, lossMax: 260 },
    { id: 3, name: 'تهريب البضائع عبر الحدود 📦', minRep: 0, chance: 90, minLoot: 250, maxLoot: 600, minRepGain: 3, maxRepGain: 6, minHeat: 12, maxHeat: 22, lossMin: 150, lossMax: 380 },
    { id: 4, name: 'سطو مسلح على بنك 🏦', minRep: 50, chance: 83, minLoot: 800, maxLoot: 1700, minRepGain: 5, maxRepGain: 9, minHeat: 18, maxHeat: 30, lossMin: 400, lossMax: 900 },
    { id: 5, name: 'صفقة أسلحة دولية 🔫', minRep: 150, chance: 77, minLoot: 1800, maxLoot: 3800, minRepGain: 8, maxRepGain: 14, minHeat: 25, maxHeat: 40, lossMin: 900, lossMax: 2000 },
    { id: 6, name: 'سطو كازينو لاس فيغاس 🎰', minRep: 300, chance: 73, minLoot: 4000, maxLoot: 8500, minRepGain: 12, maxRepGain: 20, minHeat: 30, maxHeat: 48, lossMin: 2200, lossMax: 4500 },
    { id: 7, name: 'سرقة لوحات متحف اللوفر 🖼', minRep: 500, chance: 70, minLoot: 7000, maxLoot: 13000, minRepGain: 14, maxRepGain: 24, minHeat: 35, maxHeat: 52, lossMin: 3500, lossMax: 6500 },
    { id: 8, name: 'اختراق البنوك الدولية 💻', minRep: 700, chance: 67, minLoot: 11000, maxLoot: 19000, minRepGain: 18, maxRepGain: 30, minHeat: 38, maxHeat: 55, lossMin: 5500, lossMax: 9500 },
    { id: 9, name: 'سطو الماس في أنتويرب 💎', minRep: 1000, chance: 65, minLoot: 16000, maxLoot: 28000, minRepGain: 22, maxRepGain: 36, minHeat: 42, maxHeat: 60, lossMin: 8000, lossMax: 14000 },
    { id: 10, name: 'شحنة كارتل أمريكا اللاتينية 🚢', minRep: 2000, chance: 61, minLoot: 24000, maxLoot: 42000, minRepGain: 28, maxRepGain: 44, minHeat: 48, maxHeat: 66, lossMin: 12000, lossMax: 21000 },
    { id: 11, name: 'ضربة القرن 👑', minRep: 3000, chance: 57, minLoot: 40000, maxLoot: 70000, minRepGain: 35, maxRepGain: 55, minHeat: 55, maxHeat: 75, lossMin: 18000, lossMax: 32000 },
    { id: 12, name: 'اختراق الاحتياطي الفيدرالي 🏛', minRep: 5000, chance: 55, minLoot: 55000, maxLoot: 95000, minRepGain: 60, maxRepGain: 100, minHeat: 58, maxHeat: 78, lossMin: 28000, lossMax: 48000 }
];

// ═══════════════════════════════════════════════
// 🏴 الحملات الكبرى (متعددة المراحل)
// ═══════════════════════════════════════════════
const CAMPAIGNS = [
    { id: 1, name: 'انقلاب عسكري في دولة صغيرة 🏴', stages: 3, totalChance: 66, cost: 180000, minLoot: 680000, maxLoot: 1100000, minRepGain: 350, maxRepGain: 600, lossRepMin: 150, lossRepMax: 300, reqRep: 0 },
    { id: 2, name: 'اختطاف ناقلة نفط عملاقة 🛢', stages: 3, totalChance: 64, cost: 380000, minLoot: 1400000, maxLoot: 2400000, minRepGain: 900, maxRepGain: 1500, lossRepMin: 350, lossRepMax: 700, reqRep: 1000 },
    { id: 3, name: 'حرب البنوك: تدمير بنك واستغلال سقوطه 📉', stages: 4, totalChance: 48, cost: 790000, minLoot: 3000000, maxLoot: 5000000, minRepGain: 2200, maxRepGain: 3800, lossRepMin: 900, lossRepMax: 1800, reqRep: 6000 }
];

// ═══════════════════════════════════════════════
// 💾 إدارة البيانات
// ═══════════════════════════════════════════════
function loadDB() { try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch (e) { return {}; } }
function saveDB(db) { fs.ensureDirSync(path.dirname(DB_PATH)); fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }

function getUser(db, uid) {
    if (!db[uid]) {
        db[uid] = {
            points: 100000, // رصيد البداية ليتناسب مع الأسعار الجديدة
            reputation: 0,
            heat: 15,
            territories: [{ name: 'الأحياء الفقيرة 🇲🇦 الدار البيضاء', level: 1, baseIncome: 50 }],
            allies: ['المحامي شين ⚖ (محامٍ فاسد)'],
            gangs: ['عصابة الشوارع 🥷'],
            equipment: ['مسدس 9 ملم 🔫'],
            effects: [],
            stats: { ops: 0, fails: 0, raids: 0, loot: 0, bribes: 0, campaigns: 0, invasions: 0 },
            lastOp: 0, lastCampaign: 0, lastInvasion: 0,
            lastIncomeTime: Date.now()
        };
    }
    return db[uid];
}

// ═══════════════════════════════════════════════
// 💰 حساب الدخل التلقائي
// ═══════════════════════════════════════════════
function calcAndCollectIncome(user) {
    const now = Date.now();
    const hoursPassed = (now - user.lastIncomeTime) / (1000 * 60 * 60);
    if (hoursPassed < 0.01) return 0; // لتجنب الأرقام الدقيقة

    let hourlyIncome = 0;
    user.territories.forEach(t => hourlyIncome += (t.level * 150));
    
    let multiplier = 1;
    user.effects.forEach(e => { if (e.multiplier) multiplier *= e.multiplier; });
    
    const earned = Math.floor(hourlyIncome * hoursPassed * multiplier);
    if (earned > 0) {
        user.points += earned;
        user.lastIncomeTime = now;
    }
    return earned;
}

const fmt = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const rand = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const DIV = '━━━━━━━━━━━━━━━━━━━━';

// ═══════════════════════════════════════════════
// 🎮 الأوامر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers }) => {
    const uid = String(event.senderID);
    const reply = t => helpers.reply(api, event, t);
    const sub = (args[0] || '').toLowerCase();

    const db = loadDB();
    const user = getUser(db, uid);

    // جلب الدخل التلقائي عند استخدام أي أمر
    const collected = calcAndCollectIncome(user);
    saveDB(db);

    const incomeMsg = collected > 0 ? `\n💵 تم جمع دخل بمقدار ${fmt(collected)} نقطة من مناطقك.` : '';

    // ─────────────────────────────────────────────
    // 🕶 1. الملف الشخصي (ملف الزعيم)
    // ─────────────────────────────────────────────
    if (sub === 'ملفي' || sub === 'profile' || sub === 'زعيمي') {
        const rank = getRank(user.reputation);
        const stage = getStage(user.reputation);
        
        let hourly = 0;
        user.territories.forEach(t => hourly += (t.level * 150));
        user.effects.forEach(e => { if (e.multiplier) hourly *= e.multiplier; });

        const terrList = user.territories.map(t => `• ${t.name} (مستوى ${t.level})`).join('\n');
        const allyList = user.allies.join('\n• ') || 'لا يوجد';
        const gangList = user.gangs.join('\n• ') || 'لا يوجد';
        const equipList = user.equipment.join('\n• ') || 'لا يوجد';

        return reply(`●═══════❍═══════●
		〖🕶 ملف الزعيم〗
●═══════❍═══════●

👤 | ${await helpers.getName(api, uid)}
🏅 | الرتبة: ${rank}
🌌 | ${stage}
💰 | الرصيد: ${fmt(user.points)}
⭐ | السمعة: ${fmt(user.reputation)}
🔥 | الحرارة: ${user.heat}% 
📈 | الدخل: ${fmt(hourly)} 💰 / الساعة
${incomeMsg}

${DIV}

🏙 | المناطق (${user.territories.length}):
${terrList}

🤝 | الحلفاء (${user.allies.length}):
• ${allyList}

🌍 | العصابات (${user.gangs.length}):
• ${gangList}

🧰 | المعدات (${user.equipment.length}):
• ${equipList}

✨ | مفعولات نشيطة:
${user.effects.length > 0 ? user.effects.map(e => `• ${e.name} (متبقي ${Math.floor((e.expiresAt - Date.now())/60000)} دقيقة)`).join('\n') : '• لا يوجد'}

${DIV}

📊 | العمليات: ${user.stats.ops} | الفشلات: ${user.stats.fails} | المداهمات: ${user.stats.raids}
💵 | مجموع الغنائم: ${fmt(user.stats.loot)} | 💼 رشاوي: ${user.stats.bribes}
🏴 | الحملات الناجحة: ${user.stats.campaigns} | ⚔ الغزوات الناجحة: ${user.stats.invasions}
●═══════❍═══════●`);
    }

    // ─────────────────────────────────────────────
    // 🔫 2. قائمة العمليات
    // ─────────────────────────────────────────────
    if (sub === 'عمليات') {
        let msg = `●═══════❍═══════●
		〖🔫 قائمة العمليات〗
●═══════❍═══════●\n\n`;
        
        let currentStage = '';
        OPERATIONS.forEach(op => {
            let stageName = '';
            if (op.id <= 3) stageName = 'المرحلة الأولى — عالم الشوارع 🌆';
            else if (op.id <= 5) stageName = 'المرحلة الثانية — عالم العصابات 🏙';
            else if (op.id <= 8) stageName = 'المرحلة الثالثة — الجريمة الدولية 🌍';
            else if (op.id <= 11) stageName = 'المرحلة الرابعة — نخبة العالم 💎';
            else stageName = 'المرحلة الخامسة — إمبراطورية الظل 🌑';

            if (stageName !== currentStage) {
                currentStage = stageName;
                msg += `${DIV}\n${stageName}\n${DIV}\n\n`;
            }

            const lock = user.reputation >= op.minRep ? '✅' : `🔒 [سمعة ${fmt(op.minRep)}]`;
            msg += `${op.id}. ${op.name} ${lock}\n`;
            msg += `   💰 الغنيمة: ${fmt(op.minLoot)} - ${fmt(op.maxLoot)} | ⭐ +${op.minRepGain}-${op.maxRepGain}\n`;
            msg += `   🔥 حرارة: +${op.minHeat}-${op.maxHeat}% | 🎯 نجاح: ~${op.chance}%\n`;
            msg += `   💥 خسارة الفشل: ${fmt(op.lossMin)} - ${fmt(op.lossMax)}\n\n`;
        });

        msg += `━━━━━━━━━━━━━━━━━━━━\n✅ | رد برقم العملية لتنفيذها\n📝 | أو: .مافيا عملية <رقم>\n●═══════❍═══════●`;
        return reply(msg);
    }

    // ─────────────────────────────────────────────
    // ⚔️ 3. تنفيذ عملية
    // ─────────────────────────────────────────────
    if (sub === 'عملية') {
        const opId = parseInt(args[1]);
        const op = OPERATIONS.find(o => o.id === opId);
        if (!op) return reply('⚠️ رقم العملية غير صحيح. اكتب ".مافيا عمليات" لعرض القائمة.');

        if (user.reputation < op.minRep) return reply(`🔒 سمعتك غير كافية. تحتاج ${fmt(op.minRep)} سمعة لتنفيذ هذه العملية.`);
        if (Date.now() - user.lastOp < 45000) {
            const left = Math.ceil((45000 - (Date.now() - user.lastOp)) / 1000);
            return reply(`⏳ يجب أن تنتظر ${left} ثانية قبل تنفيذ عملية جديدة.`);
        }

        // حساب نسبة النجاح (تتأثر بالحرارة والمعدات)
        let finalChance = op.chance;
        if (user.heat > 30) finalChance -= Math.floor((user.heat - 30) * 0.8); // عقوبة الحرارة
        finalChance += (user.equipment.length * 2); // مكافأة المعدات (كل معدة تزيد 2%)
        finalChance = Math.max(5, Math.min(95, finalChance));

        const success = rand(1, 100) <= finalChance;
        user.lastOp = Date.now();
        user.stats.ops++;

        if (success) {
            const loot = rand(op.minLoot, op.maxLoot);
            const repGain = rand(op.minRepGain, op.maxRepGain);
            const heatGain = rand(op.minHeat, op.maxHeat);
            
            user.points += loot;
            user.reputation += repGain;
            user.heat = Math.min(100, user.heat + heatGain);
            user.stats.loot += loot;
            saveDB(db);

            return reply(`✅ | نجحت العملية!
${DIV}
🎯 العملية: ${op.name}
💰 الغنيمة: +${fmt(loot)} نقطة
⭐ السمعة: +${repGain}
🔥 الحرارة: +${heatGain}%

${DIV}
💰 رصيدك الحالي: ${fmt(user.points)}`);
        } else {
            const loss = rand(op.lossMin, op.lossMax);
            const heatGain = rand(op.minHeat, op.maxHeat);
            user.points = Math.max(0, user.points - loss);
            user.heat = Math.min(100, user.heat + heatGain);
            user.stats.fails++;

            // خسارة السمعة فقط من العملية 11 فما فوق (بناءً على طلبك)
            let repLoss = 0;
            if (op.id >= 11) {
                repLoss = rand(10, 25); // خسارة سمعة بسيطة كما في القالب
                user.reputation = Math.max(0, user.reputation - repLoss);
            }
            saveDB(db);

            return reply(`❌ | فشلت العملية!
${DIV}
🚔 تم إحباط: ${op.name}
💸 خسرت: ${fmt(loss)} نقطة
🔥 الحرارة: +${heatGain}%
${repLoss > 0 ? `⭐ خسرت سمعة: -${repLoss}\n` : ''}
${DIV}
💰 رصيدك الحالي: ${fmt(user.points)}`);
        }
    }

    // ─────────────────────────────────────────────
    // 🏴 4. الحملات الكبرى
    // ─────────────────────────────────────────────
    if (sub === 'حملات') {
        let msg = `●═══════❍═══════●
		〖🏴 الحملات الكبرى〗
●═══════❍═══════●

⚠ | تحديات من عدة مراحل: يجب أن تنجح في كل المراحل لتربح، والتجهيز يضيع إذا فشلت!

`;
        CAMPAIGNS.forEach(c => {
            const lock = user.reputation >= c.reqRep ? '✅' : `🔒 [سمعة ${fmt(c.reqRep)}]`;
            msg += `${c.id}. ${c.name} ${lock}\n`;
            msg += `   🧩 المراحل: ${c.stages} | 🎯 نجاح كلي: ~${c.totalChance}%\n`;
            msg += `   💳 التجهيز: ${fmt(c.cost)}\n`;
            msg += `   💰 الغنيمة: ${fmt(c.minLoot)} - ${fmt(c.maxLoot)} | ⭐ +${c.minRepGain}-${c.maxRepGain}\n`;
            msg += `   💥 بالفشل: ⭐ -${c.lossRepMin}-${c.lossRepMax} + خطر السجن\n\n`;
        });
        msg += `━━━━━━━━━━━━━━━━━━━━\n✅ | رد برقم الحملة لبدايتها\n📝 | أو: .مافيا حملة <رقم>\n●═══════❍═══════●`;
        return reply(msg);
    }

    if (sub === 'حملة') {
        const campId = parseInt(args[1]);
        const camp = CAMPAIGNS.find(c => c.id === campId);
        if (!camp) return reply('⚠️ رقم الحملة غير صحيح. اكتب ".مافيا حملات" لعرض القائمة.');

        if (user.reputation < camp.reqRep) return reply(`🔒 تحتاج ${fmt(camp.reqRep)} سمعة لبدء هذه الحملة.`);
        if (user.points < camp.cost) return reply(`❌ لا تملك نقاطاً كافية. تحتاج ${fmt(camp.cost)} نقطة للتجهيز.`);
        if (Date.now() - user.lastCampaign < 1800000) { // 30 دقيقة
            const left = Math.ceil((1800000 - (Date.now() - user.lastCampaign)) / 60000);
            return reply(`⏳ يجب أن تنتظر ${left} دقيقة قبل بدء حملة جديدة.`);
        }

        user.points -= camp.cost;
        user.lastCampaign = Date.now();

        // حساب فرصة النجاح لكل مرحلة
        const stageChance = Math.pow(camp.totalChance / 100, 1 / camp.stages);
        let success = true;
        
        for (let i = 1; i <= camp.stages; i++) {
            if (Math.random() > stageChance) {
                success = false;
                break;
            }
        }

        if (success) {
            const loot = rand(camp.minLoot, camp.maxLoot);
            const repGain = rand(camp.minRepGain, camp.maxRepGain);
            user.points += loot;
            user.reputation += repGain;
            user.heat = Math.min(100, user.heat + 50); // الحملات ترفع الحرارة دائماً
            user.stats.campaigns++;
            saveDB(db);

            return reply(`🏴 | نجحت الحملة الكبرى!
${DIV}
🎯 الحملة: ${camp.name}
✅ نجحت في تخطي جميع المراحل (${camp.stages}/${camp.stages})
💰 الغنيمة: +${fmt(loot)} نقطة
⭐ السمعة: +${fmt(repGain)}
🔥 الحرارة: +50%

${DIV}
💰 رصيدك الحالي: ${fmt(user.points)}`);
        } else {
            const repLoss = rand(camp.lossRepMin, camp.lossRepMax);
            user.reputation = Math.max(0, user.reputation - repLoss);
            user.heat = Math.min(100, user.heat + 80);
            saveDB(db);

            return reply(`🚨 | فشلت الحملة!
${DIV}
💥 تدخلت السلطات وتم تفكيك الشبكة.
💸 خسرت التجهيز: ${fmt(camp.cost)} نقطة
⭐ خسرت سمعة: -${fmt(repLoss)}
🔥 الحرارة ارتفعت: +80%

${DIV}
⚠️ أنت في خطر الآن. يفضل دفع رشوة لتقليل الحرارة.`);
        }
    }

    // ─────────────────────────────────────────────
    // 💸 5. رشوة (لتقليل الحرارة)
    // ─────────────────────────────────────────────
    if (sub === 'رشوة') {
        const amount = parseInt(args[1]);
        if (!amount || amount < 1000) return reply('⚠️ الحد الأدنى للرشوة هو 1,000 نقطة.');
        if (user.points < amount) return reply('❌ لا تملك نقاطاً كافية.');
        if (user.heat <= 0) return reply('❄️ حرارتك صفر بالفعل، لا تحتاج رشوة!');

        user.points -= amount;
        user.stats.bribes++;
        const heatReduction = Math.floor(amount / 1000) * 5; 
        user.heat = Math.max(0, user.heat - heatReduction);
        saveDB(db);

        return reply(`💸 | تم دفع الرشوة بنجاح!
${DIV}
💰 المبلغ: -${fmt(amount)} نقطة
🌡️ الحرارة انخفضت: -${heatReduction}

${DIV}
🔥 حرارتك الحالية: ${user.heat}%`);
    }

    // ─────────────────────────────────────────────
    // 📖 القائمة الرئيسية
    // ─────────────────────────────────────────────
    return reply(`🕴️ | مرحباً بك في عالم المافيا
${DIV}
استخدم الأوامر التالية:
💼 .مافيا ملفي — عرض إحصائياتك وإمبراطوريتك
🔫 .مافيا عمليات — قائمة العمليات المتاحة
🏴 .مافيا حملات — الحملات الكبرى (مكافآت ضخمة)
💸 .مافيا رشوة <مبلغ> — تقليل الحرارة

${DIV}
💰 رصيدك: ${fmt(user.points)} | ⭐ سمعتك: ${fmt(user.reputation)} | 🔥 حرارتك: ${user.heat}%
${incomeMsg}`);
};
