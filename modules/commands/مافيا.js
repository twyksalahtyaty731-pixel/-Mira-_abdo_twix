const fs = require('fs-extra');
const path = require('path');

const DB_PATH = path.join(__dirname, '..', '..', 'Heba_DB', 'mafia_game.json');

module.exports.config = {
    name: 'مافيا',
    aliases: ['mafia'],
    description: 'لعبة المافيا: عمليات، أسلحة، مناطق، غزو، وحملات',
    usage: 'مافيا [ملفي | عملية | غزو | رشوة | متجر | حملة]',
    category: 'games',
    cooldown: 3,
    adminOnly: false
};

// ═══════════════════════════════════════════════
// ⚙️ إعدادات اللعبة (البيانات الأساسية)
// ═══════════════════════════════════════════════
const OPERATIONS = [
    { id: 'smuggle', name: 'تهريب بضائع', cost: 0, baseChance: 80, reward: 200, rep: 10, heat: 15, minRep: 0 },
    { id: 'extort', name: 'ابتزاز تاجر', cost: 100, baseChance: 70, reward: 450, rep: 20, heat: 20, minRep: 20 },
    { id: 'hitman', name: 'اغتيال هدف', cost: 300, baseChance: 60, reward: 1000, rep: 50, heat: 35, minRep: 100 },
    { id: 'heist', name: 'سرقة بنك', cost: 1000, baseChance: 45, reward: 3500, rep: 150, heat: 50, minRep: 300 },
    { id: 'cartel', name: 'تصفية كارتل', cost: 5000, baseChance: 30, reward: 12000, rep: 400, heat: 70, minRep: 1000 }
];

const WEAPONS = [
    { id: 'knife', name: 'سكين', cost: 500, bonus: 5, minRep: 0 },
    { id: 'pistol', name: 'مسدس', cost: 2000, bonus: 10, minRep: 50 },
    { id: 'smg', name: 'رشاش', cost: 8000, bonus: 20, minRep: 200 },
    { id: 'sniper', name: 'قناصة', cost: 25000, bonus: 35, minRep: 500 },
    { id: 'rpg', name: 'آر بي جي', cost: 60000, bonus: 50, minRep: 1500 }
];

const TERRITORIES = [
    { id: 'slums', name: 'الأحياء الفقيرة', cost: 0, income: 50, defense: 10 },
    { id: 'downtown', name: 'وسط المدينة', cost: 5000, income: 200, defense: 30 },
    { id: 'harbor', name: 'الميناء', cost: 15000, income: 600, defense: 60 },
    { id: 'industrial', name: 'المنطقة الصناعية', cost: 40000, income: 1500, defense: 100 },
    { id: 'capital', name: 'العاصمة', cost: 100000, income: 4000, defense: 250 }
];

// ═══════════════════════════════════════════════
// 💾 إدارة البيانات
// ═══════════════════════════════════════════════
function loadDB() {
    try { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); }
    catch (e) { return {}; }
}

function saveDB(db) {
    fs.ensureDirSync(path.dirname(DB_PATH));
    fs.writeFileSync(DB_PATH, JSON.stringify(db, null, 2));
}

function getUser(db, uid) {
    if (!db[uid]) {
        db[uid] = {
            points: 1000, // رأس المال الافتراضي
            reputation: 0,
            heat: 0,
            weapons: [],
            territories: ['slums'], // يبدأ بمنطقة واحدة
            lastOp: 0,
            lastCampaign: 0,
            lastInvasion: 0
        };
    }
    return db[uid];
}

const fmt = n => String(Math.floor(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
const delay = ms => new Promise(r => setTimeout(r, ms));
const DIV = '──────────';

// ═══════════════════════════════════════════════
// 🎮 الأوامر
// ═══════════════════════════════════════════════
module.exports.run = async ({ api, event, args, helpers, states }) => {
    const uid = String(event.senderID);
    const reply = t => helpers.reply(api, event, t);
    const sub = (args[0] || '').toLowerCase();

    const db = loadDB();
    const player = getUser(db, uid);
    saveDB(db);

    // ─────────────────────────────────────────────
    // 📜 1. الملف الشخصي
    // ─────────────────────────────────────────────
    if (sub === 'ملفي' || sub === 'profile') {
        const myWeapons = player.weapons.map(w => WEAPONS.find(x => x.id === w)?.name).join('، ') || 'لا يوجد';
        const myTerritories = player.territories.map(t => TERRITORIES.find(x => x.id === t)?.name).join('، ') || 'لا يوجد';
        const heatBar = '🔥'.repeat(Math.min(10, Math.floor(player.heat / 10))) || '❄️';

        return reply(
            `💼 الملف الشخصي للمافيا\n${DIV}\n\n` +
            `👤 الاسم: ${await helpers.getName(api, uid)}\n` +
            `💰 النقاط: ${fmt(player.points)}\n` +
            `🌟 السمعة: ${fmt(player.reputation)}\n` +
            `🌡️ الحرارة: ${player.heat}/100 ${heatBar}\n\n` +
            `🔫 الأسلحة: ${myWeapons}\n` +
            `🗺️ المناطق: ${myTerritories}\n\n` +
            `${DIV}\n` +
            `💡 كلما زادت الحرارة، قل نسبة نجاح العمليات!`
        );
    }

    // ─────────────────────────────────────────────
    // ⚔️ 2. تنفيذ عملية
    // ─────────────────────────────────────────────
    if (sub === 'عملية' || sub === 'op') {
        const opId = args[1];
        if (!opId) {
            let list = `⚔️ العمليات المتاحة:\n${DIV}\n`;
            OPERATIONS.forEach((op, i) => {
                const lock = player.reputation < op.minRep ? '🔒' : '✅';
                list += `${i + 1}. ${op.name} ${lock}\n`;
                list += `   💰 ربح: ${fmt(op.reward)} | 🌟 سمعة: +${op.rep}\n`;
                list += `   🌡️ حرارة: +${op.heat} | 📊 نجاح: ${op.baseChance}%\n`;
                if (lock === '🔒') list += `   (يتطلب ${op.minRep} سمعة)\n`;
                list += `\n`;
            });
            list += `${DIV}\nلتنفيذ عملية اكتب: .مافيا عملية [الرقم]`;
            return reply(list);
        }

        const op = OPERATIONS[parseInt(opId) - 1];
        if (!op) return reply('❌ رقم العملية غير صحيح.');
        if (player.reputation < op.minRep) return reply(`🔒 سمعتك ضعيفة! تحتاج ${op.minRep} سمعة.`);
        if (Date.now() - player.lastOp < 60000) {
            const left = Math.ceil((60000 - (Date.now() - player.lastOp)) / 1000);
            return reply(`⏳ انتظر ${left} ثانية قبل العملية القادمة.`);
        }

        // حساب نسبة النجاح
        let chance = op.baseChance;
        // مكافأة الأسلحة
        const bestWeaponBonus = player.weapons.length > 0 
            ? Math.max(...player.weapons.map(w => WEAPONS.find(x => x.id === w)?.bonus || 0)) 
            : 0;
        chance += bestWeaponBonus;
        // عقوبة الحرارة
        if (player.heat > 30) chance -= (player.heat - 30) * 0.5;

        // تنفيذ العملية
        const success = Math.random() * 100 < chance;
        player.lastOp = Date.now();

        if (success) {
            player.points += op.reward;
            player.reputation += op.rep;
            player.heat = Math.min(100, player.heat + op.heat);
            saveDB(db);
            return reply(
                `✅ نجحت العملية!\n${DIV}\n\n` +
                `⚔️ العملية: ${op.name}\n` +
                `💰 المكسب: +${fmt(op.reward)} نقطة\n` +
                `🌟 السمعة: +${op.rep}\n` +
                `🌡️ الحرارة: +${op.heat}\n\n` +
                `${DIV}\n💰 رصيدك: ${fmt(player.points)}\n🌟 سمعتك: ${fmt(player.reputation)}`
            );
        } else {
            player.heat = Math.min(100, player.heat + Math.floor(op.heat * 1.5));
            player.reputation = Math.max(0, player.reputation - Math.floor(op.rep / 2));
            saveDB(db);
            return reply(
                `❌ فشلت العملية!\n${DIV}\n\n` +
                `🚔 تم إحباط العملية: ${op.name}\n` +
                `🌡️ الحرارة ارتفعت: +${Math.floor(op.heat * 1.5)}\n` +
                `🌟 خسرت سمعة: -${Math.floor(op.rep / 2)}\n\n` +
                `${DIV}\n⚠️ راجع أسلحتك وقلل الحرارة لتنجح في المرة القادمة.`
            );
        }
    }

    // ─────────────────────────────────────────────
    // 🗺️ 3. غزو منطقة لاعب آخر
    // ─────────────────────────────────────────────
    if (sub === 'غزو' || sub === 'invade') {
        const targetID = helpers.getTarget(event, args);
        if (!targetID) return reply('⚠️ منشن اللاعب أو رد على رسالته لتغزو منطقته.');
        if (targetID === uid) return reply('❌ لا يمكنك غزو نفسك!');

        const target = getUser(db, targetID);
        if (!target.territories || target.territories.length === 0) return reply('🤷‍♂️ هذا اللاعب لا يملك أي مناطق لغزوها.');
        
        if (Date.now() - player.lastInvasion < 300000) { // 5 دقائق
            const left = Math.ceil((300000 - (Date.now() - player.lastInvasion)) / 60000);
            return reply(`⏳ يمكنك الغزو بعد ${left} دقيقة.`);
        }

        // اختيار منطقة عشوائية من اللاعب المستهدف
        const targetRegionId = target.territories[Math.floor(Math.random() * target.territories.length)];
        const region = TERRITORIES.find(t => t.id === targetRegionId);

        // حساب القوة
        const myWeaponBonus = player.weapons.length > 0 ? Math.max(...player.weapons.map(w => WEAPONS.find(x => x.id === w)?.bonus || 0)) : 0;
        const myPower = 50 + myWeaponBonus + (player.reputation / 10);
        
        const theirDefense = region.defense + (target.reputation / 20);

        // نسبة النجاح (قوتي مقسومة على (قوتي + دفاعهم))
        let chance = (myPower / (myPower + theirDefense)) * 100;
        chance = Math.max(10, Math.min(90, chance)); // الحد الأدنى 10% والأقصى 90%

        player.lastInvasion = Date.now();
        const success = Math.random() * 100 < chance;

        if (success) {
            // سحب الفلوس والمنطقة
            const stolenMoney = Math.floor(target.points * 0.3); // يسرق 30% من فلوسه
            player.points += stolenMoney;
            target.points -= stolenMoney;

            // نقل المنطقة
            target.territories = target.territories.filter(t => t !== targetRegionId);
            if (!player.territories.includes(targetRegionId)) {
                player.territories.push(targetRegionId);
            }

            player.reputation += 50;
            player.heat = Math.min(100, player.heat + 40);
            saveDB(db);

            const targetName = await helpers.getName(api, targetID);
            return reply(
                `🏴‍☠️ غزو ناجح!\n${DIV}\n\n` +
                `🎯 استهدفت: ${targetName}\n` +
                `🗺️ استوليت على منطقة: ${region.name}\n` +
                `💰 سرقت: ${fmt(stolenMoney)} نقطة\n` +
                `🌟 سمعة: +50\n` +
                `🌡️ حرارة: +40`
            );
        } else {
            // فشل الغزو
            player.reputation = Math.max(0, player.reputation - 100);
            player.heat = Math.min(100, player.heat + 60);
            saveDB(db);
            const targetName = await helpers.getName(api, targetID);
            return reply(
                `🛡️ فشل الغزو!\n${DIV}\n\n` +
                `🎯 حاولت غزو: ${targetName}\n` +
                `❌ دفاعاته كانت قوية جداً.\n` +
                `🌟 خسرت سمعة: -100\n` +
                `🌡️ حرارة: +60\n\n` +
                `${DIV}\n⚠️ طور أسلحتك وزد سمعتك قبل المحاولة مجدداً.`
            );
        }
    }

    // ─────────────────────────────────────────────
    // 💸 4. رشوة لتقليل الحرارة
    // ─────────────────────────────────────────────
    if (sub === 'رشوة' || sub === 'bribe') {
        const amount = parseInt(args[1]);
        if (!amount || amount < 500) return reply('⚠️ الحد الأدنى للرشوة هو 500 نقطة.\nمثال: .مافيا رشوة 1000');
        if (player.points < amount) return reply('❌ لا تملك نقاطاً كافية.');
        if (player.heat <= 0) return reply('❄️ حرارتك صفر بالفعل، لا تحتاج رشوة!');

        player.points -= amount;
        // كل 100 نقطة تقلل 5 حرارة
        const heatReduction = Math.floor(amount / 100) * 5;
        player.heat = Math.max(0, player.heat - heatReduction);
        saveDB(db);

        return reply(
            `💸 تم دفع الرشوة للمسؤولين!\n${DIV}\n\n` +
            `💰 المبلغ: -${fmt(amount)} نقطة\n` +
            `🌡️ الحرارة انخفضت: -${heatReduction}\n\n` +
            `${DIV}\n🌡️ حرارتك الحالية: ${player.heat}/100`
        );
    }

    // ─────────────────────────────────────────────
    // 🛒 5. المتجر (أسلحة)
    // ─────────────────────────────────────────────
    if (sub === 'متجر' || sub === 'shop') {
        if (!args[1]) {
            let list = `🛒 السوق السوداء (الأسلحة)\n${DIV}\n`;
            WEAPONS.forEach((w, i) => {
                const owned = player.weapons.includes(w.id) ? '✅ (تملكه)' : '';
                const lock = player.reputation < w.minRep ? '🔒' : '🔓';
                list += `${i + 1}. ${w.name} ${owned} ${lock}\n`;
                list += `   💰 السعر: ${fmt(w.cost)} | ⚔️ زيادة النجاح: +${w.bonus}%\n`;
                if (lock === '🔒') list += `   (يتطلب ${w.minRep} سمعة)\n`;
                list += `\n`;
            });
            list += `${DIV}\nللشراء: .مافيا متجر [الرقم]`;
            return reply(list);
        }

        const wIdx = parseInt(args[1]) - 1;
        const weapon = WEAPONS[wIdx];
        if (!weapon) return reply('❌ رقم غير صحيح.');
        if (player.weapons.includes(weapon.id)) return reply('✅ تملك هذا السلاح بالفعل.');
        if (player.reputation < weapon.minRep) return reply(`🔒 تحتاج ${weapon.minRep} سمعة لشراء هذا السلاح.`);
        if (player.points < weapon.cost) return reply('❌ لا تملك نقاطاً كافية.');

        player.points -= weapon.cost;
        player.weapons.push(weapon.id);
        saveDB(db);

        return reply(
            `🔫 تم شراء السلاح!\n${DIV}\n\n` +
            `🔫 السلاح: ${weapon.name}\n` +
            `💰 التكلفة: -${fmt(weapon.cost)}\n` +
            `⚔️ نسبة نجاح العمليات زادت: +${weapon.bonus}%\n\n` +
            `${DIV}\n💰 رصيدك المتبقي: ${fmt(player.points)}`
        );
    }

    // ─────────────────────────────────────────────
    // 🚁 6. الحملات الكبرى
    // ─────────────────────────────────────────────
    if (sub === 'حملة' || sub === 'campaign') {
        if (Date.now() - player.lastCampaign < 1800000) { // 30 دقيقة
            const left = Math.ceil((1800000 - (Date.now() - player.lastCampaign)) / 60000);
            return reply(`⏳ لا يمكنك بدء حملة جديدة إلا بعد ${left} دقيقة.`);
        }

        const campaignCost = 2000;
        if (player.points < campaignCost) return reply(`❌ تحتاج ${fmt(campaignCost)} نقطة لتمويل الحملة.`);
        if (player.reputation < 200) return reply(`🔒 تحتاج 200 سمعة للقيام بحملة.`);

        player.points -= campaignCost;
        player.lastCampaign = Date.now();
        
        // نسبة النجاح تعتمد على السمعة والأسلحة
        let chance = 40 + (player.reputation / 20) + (player.weapons.length * 5) - (player.heat * 0.3);
        chance = Math.max(15, Math.min(85, chance));

        const success = Math.random() * 100 < chance;

        if (success) {
            const reward = 10000 + (player.reputation * 10);
            const repReward = 300;
            player.points += reward;
            player.reputation += repReward;
            player.heat = Math.min(100, player.heat + 50);
            saveDB(db);
            return reply(
                `🚁 نجحت الحملة الكبرى!\n${DIV}\n\n` +
                `🎯 سيطرت على عمليات ضخمة.\n` +
                `💰 المكافأة: +${fmt(reward)} نقطة\n` +
                `🌟 سمعة: +${repReward}\n` +
                `🌡️ حرارة: +50`
            );
        } else {
            player.reputation = Math.max(0, player.reputation - 150);
            player.heat = Math.min(100, player.heat + 80);
            saveDB(db);
            return reply(
                `🚨 فشلت الحملة!\n${DIV}\n\n` +
                `🚔 تدخلت الشرطة وتم تفكيك الشبكة.\n` +
                `🌟 خسرت سمعة: -150\n` +
                `🌡️ حرارة: +80\n` +
                `💰 خسرت تكلفة الحملة.`
            );
        }
    }

    // ─────────────────────────────────────────────
    // 📖 القائمة الرئيسية
    // ─────────────────────────────────────────────
    return reply(
        `🕴️ عالم المافيا\n${DIV}\n\n` +
        `💼 .مافيا ملفي — عرض إحصائياتك وأموالك\n` +
        `⚔️ .مافيا عملية — تنفيذ عملية إجرامية\n` +
        `🗺️ .مافيا غزو — غزو منطقة لاعب آخر\n` +
        `💸 .مافيا رشوة [مبلغ] — تقليل الحرارة\n` +
        `🛒 .مافيا متجر — شراء أسلحة\n` +
        `🚁 .مافيا حملة — حملة كبرى (ربح ضخم)\n\n` +
        `${DIV}\n💰 نقاطك: ${fmt(player.points)} | 🌟 سمعتك: ${fmt(player.reputation)}`
    );
};
