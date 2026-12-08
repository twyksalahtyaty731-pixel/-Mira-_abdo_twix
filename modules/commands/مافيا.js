const fs = require('fs-extra');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', '..', 'Heba_DB', 'mafia_game.json');

module.exports.config = {
    name: 'مافيا',
    aliases: ['mafia'],
    description: 'لعبة المافيا الاحترافية: إمبراطورية الظل',
    usage: 'مافيا [ملفي | عمليات | حملات | غزو | رشوة]',
    category: 'games',
    cooldown: 2,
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
    if (rep >= 999999) return 'المطور الخارق 👑♾️';
    let rank = RANKS[0].name;
    for (const r of RANKS) if (rep >= r.min) rank = r.name;
    return rank;
}

function getStage(rep) {
    if (rep >= 999999) return 'إمبراطورية المطور المطلقة 🌌';
    if (rep >= 5000) return 'المرحلة الخامسة — إمبراطورية الظل 🌑';
    if (rep >= 1000) return 'المرحلة الرابعة — نخبة العالم 💎';
    if (rep >= 300) return 'المرحلة الثالثة — الجريمة الدولية 🌍';
    if (rep >= 50) return 'المرحلة الثانية — عالم العصابات 🏙';
    return 'المرحلة الأولى — عالم الشوارع 🌆';
}

// ═══════════════════════════════════════════════
// 🔫 العمليات (12 عملية)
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
    // العمليات 11 و 12 فقط هي التي تخسر سمعة
    { id: 11, name: 'ضربة القرن 👑', minRep: 3000, chance: 57, minLoot: 40000, maxLoot: 70000, minRepGain: 35, maxRepGain: 55, minHeat: 55, maxHeat: 75, lossMin: 18000, lossMax: 32000, repLoss: 25 },
    { id: 12, name: 'اختراق الاحتياطي الفيدرالي 🏛', minRep: 5000, chance: 55, minLoot: 55000, maxLoot: 95000, minRepGain: 60, maxRepGain: 100, minHeat: 58, maxHeat: 78, lossMin: 28000, lossMax: 48000, repLoss: 50 }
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
// 💾 إدارة البيانات وحساب الدخل
// ═══════════════════════════════════════════════
function loadDB() { try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); } catch (e) { return {}; } }
function saveDB(db) { fs.ensureDirSync(path.dirname(DB_PATH)); fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2)); }

function getUser(db, uid, isDev) {
    if (!db[uid]) {
        db[uid] = {
            points: 50000,
            reputation: 0,
            heat: 0,
            territories: [{ name: 'الأحياء الفقيرة 🇲🇦 الدار البيضاء', level: 1 }],
            allies: ['المحامي شين ⚖'],
            gangs: ['عصابة الشوارع 🥷'],
            equipment: ['مسدس 9 ملم 🔫'],
            effects: [],
            stats: { ops: 0, fails: 0, raids: 0, loot: 0, bribes: 0, campaigns: 0, invasions: 0 },
            lastOp: 0, lastCampaign: 0, lastInvasion: 0,
            lastIncomeTime: Date.now()
        };
    }

    // 🛡️ ميزة المطور: إعطاؤه كل شيء ولا نهائي
    if (isDev) {
        db[uid].points = 999999999999;
        db[uid].reputation = 999999999;
        db[uid].heat = 0;
        db[uid].territories = [
            { name: 'الحي المالي زيورخ 🇨🇭', level: 5 }, { name: 'كازينوهات لاس فيغاس 🇺🇸', level: 5 },
            { name: 'ميناء مرسيليا 🇫🇷', level: 5 }, { name: 'أحياء طوكيو الخلفية 🇯🇵', level: 5 },
            { name: 'الجزيرة الخاصة في الكاريبي 🏝', level: 5 }, { name: 'وسط لندن 🇬🇧', level: 5 }
        ];
        db[uid].allies = ['المحامي شين ⚖', 'فيتو 🔫', 'المفتش موراليس 🕵', 'زيرو 💻', 'ألبرتو 🏛'];
        db[uid].gangs = ['الياكوزا 🇯🇵', 'كوزا نوسترا 🇮🇹', 'البراتفا 🇷🇺'];
        db[uid].equipment = ['بندقية هجومية AK-47 🪖', 'مروحية نقل 🚁', 'غواصة خاصة 🛥', 'حاسوب مشفّر 🔐'];
    }

    return db[uid];
}

function calcAndCollectIncome(user) {
    const now = Date.now();
    const hoursPassed = (now - user.lastIncomeTime) / (1000 * 60 * 60);
    if (hoursPassed < 0.01) return 0;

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
// 🎮 تنفيذ الأمر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers, cfg }) => {
    const uid = String(event.senderID);
    const reply = t => helpers.reply(api, event, t);
    const sub = (args[0] || '').toLowerCase();

    // 🛡️ التحقق إذا كان المستخدم هو المطور
    const isDev = !!(cfg && typeof cfg.isAdmin === 'function' && cfg.isAdmin(uid));

    const db = loadDB();
    const user = getUser(db, uid, isDev);

    // إذا كان مطوراً، لا نحسب الدخل ونتركه لا نهائي
    let collected = 0;
    if (!isDev) {
        collected = calcAndCollectIncome(user);
        saveDB(db);
    }

    const incomeMsg = collected > 0 ? `\n💵 تم جمع دخل بمقدار ${fmt(collected)} نقطة من مناطقك.` : '';
    
    // دوال مساعدة للعرض
    const showPoints = isDev ? '♾️' : fmt(user.points);
    const showRep = isDev ? '♾️' : fmt(user.reputation);

    // ─────────────────────────────────────────────
    // 🕶 1. ملف الزعيم
    // ─────────────────────────────────────────────
    if (sub === 'ملفي' || sub === 'profile' || sub === 'زعيمي') {
        const rank = getRank(user.reputation);
        const stage = getStage(user.reputation);
        
        let hourly = 0;
        user.territories.forEach(t => hourly += (t.level * 150));
        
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
💰 | الرصيد: ${showPoints}
⭐ | السمعة: ${showRep}
🔥 | الحرارة: ${user.heat}% 
📈 | الدخل: ${isDev ? '♾️' : fmt(hourly)} 💰 / الساعة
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
${user.effects.length > 0 ? user.effects.map(e => `• ${e.name}`).join('\n') : '• لا يوجد'}

${DIV}

📊 | العمليات: ${user.stats.ops} | الفشلات: ${user.stats.fails} | المداهمات: ${user.stats.raids}
💵 | مجموع الغنائم: ${isDev ? '♾️' : fmt(user.stats.loot)} | 💼 رشاوي: ${user.stats.bribes}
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

            const lock = (user.reputation >= op.minRep || isDev) ? '✅' : `🔒 [سمعة ${fmt(op.minRep)}]`;
            msg += `${op.id}. ${op.name} ${lock}\n`;
            msg += `   💰 الغنيمة: ${fmt(op.minLoot)} - ${fmt(op.maxLoot)} | ⭐ +${op.minRepGain}-${op.maxRepGain}\n`;
            msg += `   🔥 حرارة: +${op.minHeat}-${op.maxHeat}% | 🎯 نجاح: ~${op.chance}%\n`;
            msg += `   💥 خسارة الفشل: ${fmt(op.lossMin)} - ${fmt(op.lossMax)}${op.repLoss ? ' و -' + op.repLoss + ' سمعة' : ''}\n\n`;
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

        if (user.reputation < op.minRep && !isDev) return reply(`🔒 سمعتك غير كافية. تحتاج ${fmt(op.minRep)} سمعة.`);
        if (Date.now() - user.lastOp < 30000) {
            const left = Math.ceil((30000 - (Date.now() - user.lastOp)) / 1000);
            return reply(`⏳ يجب أن تنتظر ${left} ثانية قبل تنفيذ عملية جديدة.`);
        }

        let finalChance = op.chance;
        if (user.heat > 30) finalChance -= Math.floor((user.heat - 30) * 0.8);
        finalChance += (user.equipment.length * 2);
        finalChance = Math.max(5, Math.min(95, finalChance));

        const success = rand(1, 100) <= finalChance;
        user.lastOp = Date.now();
        user.stats.ops++;

        if (success) {
            const loot = rand(op.minLoot, op.maxLoot);
            const repGain = rand(op.minRepGain, op.maxRepGain);
            const heatGain = rand(op.minHeat, op.maxHeat);
            
            if (!isDev) {
                user.points += loot;
                user.reputation += repGain;
                user.heat = Math.min(100, user.heat + heatGain);
                user.stats.loot += loot;
                saveDB(db);
            }

            return reply(`✅ | نجحت العملية!
${DIV}
🎯 العملية: ${op.name}
💰 الغنيمة: +${fmt(loot)} نقطة
⭐ السمعة: +${repGain}
🔥 الحرارة: +${heatGain}%

${DIV}
💰 رصيدك الحالي: ${showPoints}`);
        } else {
            const loss = rand(op.lossMin, op.lossMax);
            const heatGain = rand(op.minHeat, op.maxHeat);
            
            if (!isDev) {
                user.points = Math.max(0, user.points - loss);
                user.heat = Math.min(100, user.heat + heatGain);
                user.stats.fails++;
                let repLoss = op.repLoss ? rand(10, op.repLoss) : 0;
                user.reputation = Math.max(0, user.reputation - repLoss);
                saveDB(db);
                return reply(`❌ | فشلت العملية!
${DIV}
🚔 تم إحباط: ${op.name}
💸 خسرت: ${fmt(loss)} نقطة
🔥 الحرارة: +${heatGain}%
${repLoss > 0 ? `⭐ خسرت سمعة: -${repLoss}\n` : ''}
${DIV}
💰 رصيدك الحالي: ${showPoints}`);
            } else {
                return reply(`❌ | فشلت العملية (لكنك المطور لا تخسر شيئاً)!
${DIV}
🚔 تم إحباط: ${op.name}`);
            }
        }
    }

    // ─────────────────────────────────────────────
    // 🗺️ 4. الغزو
    // ─────────────────────────────────────────────
    if (sub === 'غزو') {
        const targetID = helpers.getTarget(event, args);
        if (!targetID) return reply('⚠️ منشن اللاعب أو رد على رسالته لتغزو منطقته.');
        if (targetID === uid) return reply('❌ لا يمكنك غزو نفسك!');

        // 🛡️ حماية المطور
        const targetIsDev = !!(cfg && typeof cfg.isAdmin === 'function' && cfg.isAdmin(targetID));
        if (targetIsDev) return reply('🛡️ لا يمكنك غزو المطور! جيشه لا يُقهر.');

        const target = getUser(db, targetID, false);
        if (!target.territories || target.territories.length === 0) return reply('🤷‍♂️ هذا اللاعب لا يملك أي مناطق لغزوها.');
        
        if (Date.now() - user.lastInvasion < 300000) {
            const left = Math.ceil((300000 - (Date.now() - user.lastInvasion)) / 60000);
            return reply(`⏳ يمكنك الغزو بعد ${left} دقيقة.`);
        }

        const targetRegion = target.territories[Math.floor(Math.random() * target.territories.length)];
        const myPower = 50 + (user.equipment.length * 10) + (user.reputation / 10);
        const theirDefense = 20 + (target.reputation / 20);
        let chance = (myPower / (myPower + theirDefense)) * 100;
        chance = Math.max(10, Math.min(90, chance));

        user.lastInvasion = Date.now();
        const success = Math.random() * 100 < chance;

        if (success) {
            const stolen = Math.floor(target.points * 0.3);
            if (!isDev) {
                user.points += stolen;
                user.reputation += 50;
                user.heat = Math.min(100, user.heat + 40);
                user.stats.invasions++;
            }
            target.points -= stolen;
            target.territories = target.territories.filter(t => t.name !== targetRegion.name);
            user.territories.push(targetRegion);
            saveDB(db);

            return reply(`🏴‍☠️ غزو ناجح!
${DIV}
🎯 استهدفت: ${await helpers.getName(api, targetID)}
🗺️ استوليت على منطقة: ${targetRegion.name}
💰 سرقت: ${fmt(stolen)} نقطة
⭐ سمعة: +50
🔥 حرارة: +40`);
        } else {
            if (!isDev) {
                user.reputation = Math.max(0, user.reputation - 100);
                user.heat = Math.min(100, user.heat + 60);
            }
            saveDB(db);
            return reply(`🛡️ فشل الغزو!
${DIV}
🎯 حاولت غزو: ${await helpers.getName(api, targetID)}
❌ دفاعاته كانت قوية جداً.
${!isDev ? '🌟 خسرت سمعة: -100\n🔥 حرارة: +60' : ''}`);
        }
    }

    // ─────────────────────────────────────────────
    // 💸 5. رشوة
    // ─────────────────────────────────────────────
    if (sub === 'رشوة') {
        const amount = parseInt(args[1]);
        if (!amount || amount < 1000) return reply('⚠️ الحد الأدنى للرشوة هو 1,000 نقطة.');
        if (user.points < amount && !isDev) return reply('❌ لا تملك نقاطاً كافية.');
        
        if (!isDev) {
            user.points -= amount;
            user.stats.bribes++;
            const heatReduction = Math.floor(amount / 1000) * 5; 
            user.heat = Math.max(0, user.heat - heatReduction);
            saveDB(db);
        }

        return reply(`💸 | تم دفع الرشوة بنجاح!
${DIV}
💰 المبلغ: ${isDev ? 'مجاناً' : '-' + fmt(amount) + ' نقطة'}
🌡️ الحرارة انخفضت: ${isDev ? 'إلى 0%' : ''}
🔥 حرارتك الحالية: 0%`);
    }

    // ─────────────────────────────────────────────
    // 📖 القائمة الرئيسية
    // ─────────────────────────────────────────────
    return reply(`🕴️ | مرحباً بك في عالم المافيا
${DIV}
استخدم الأوامر التالية:
💼 .مافيا ملفي — عرض إحصائياتك
🔫 .مافيا عمليات — قائمة العمليات
🗺️ .مافيا غزو @شخص — غزو لاعب
🏴 .مافيا حملات — الحملات الكبرى
💸 .مافيا رشوة <مبلغ> — تقليل الحرارة

${DIV}
💰 رصيدك: ${showPoints} | ⭐ سمعتك: ${showRep} | 🔥 حرارتك: ${user.heat}%
${incomeMsg}`);
};
