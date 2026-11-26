// Calculs purs (série, jokers, XP, niveaux, progression des objectifs).
// Aucune API PocketBase ici : ce fichier est testé tel quel avec Node (npm test)
// et chargé par les hooks via require(). Syntaxe volontairement simple
// (pas de ?. ni ??) pour rester compatible avec le moteur JS de PocketBase.

var FREEZES_PER_WEEK = 2; // jokers : jours manqués "pardonnés" par semaine (lundi → dimanche)
var PRESENCE_XP = 5; // XP gagnés juste pour avoir validé sa journée

function pad(n) {
  return (n < 10 ? "0" : "") + n;
}

// Date locale (fuseau du serveur, TZ=Europe/Paris) → "AAAA-MM-JJ"
function localDayKey(date) {
  return date.getFullYear() + "-" + pad(date.getMonth() + 1) + "-" + pad(date.getDate());
}

function parseDay(s) {
  var p = s.split("-");
  return new Date(Date.UTC(+p[0], +p[1] - 1, +p[2]));
}

function utcKey(d) {
  return d.getUTCFullYear() + "-" + pad(d.getUTCMonth() + 1) + "-" + pad(d.getUTCDate());
}

function isValidDay(s) {
  return typeof s === "string" && /^\d{4}-\d{2}-\d{2}$/.test(s) && utcKey(parseDay(s)) === s;
}

function addDays(s, n) {
  var d = parseDay(s);
  d.setUTCDate(d.getUTCDate() + n);
  return utcKey(d);
}

// Identifiant de semaine = date du lundi
function weekKey(s) {
  var d = parseDay(s);
  var dow = (d.getUTCDay() + 6) % 7; // lundi = 0
  d.setUTCDate(d.getUTCDate() - dow);
  return utcKey(d);
}

// days : liste de jours validés ("AAAA-MM-JJ"), today : jour courant.
// Règles :
//  - un jour validé ajoute 1 à la série ;
//  - aujourd'hui non validé ne casse rien (la journée n'est pas finie) ;
//  - un jour manqué consomme un joker de sa semaine s'il en reste, sinon la série repart à 0 ;
//  - un joker ne sert qu'à protéger une série en cours (pas avant le premier jour).
function computeStreak(days, today, freezesPerWeek) {
  var fpw = freezesPerWeek == null ? FREEZES_PER_WEEK : freezesPerWeek;
  var set = {};
  for (var i = 0; i < days.length; i++) set[days[i]] = true;
  var sorted = Object.keys(set)
    .filter(function (d) {
      return d <= today;
    })
    .sort();

  var result = { current: 0, best: 0, todayDone: !!set[today], freezesLeft: fpw, status: {} };
  if (!sorted.length) return result;

  var used = {};
  var cur = 0;
  var best = 0;
  for (var d = sorted[0]; d <= today; d = addDays(d, 1)) {
    if (set[d]) {
      cur++;
      result.status[d] = "done";
    } else if (d === today) {
      result.status[d] = "pending";
    } else {
      var w = weekKey(d);
      var u = used[w] || 0;
      if (cur > 0 && u < fpw) {
        used[w] = u + 1;
        result.status[d] = "freeze";
      } else {
        cur = 0;
        result.status[d] = "missed";
      }
    }
    if (cur > best) best = cur;
  }
  result.current = cur;
  result.best = best;
  result.freezesLeft = fpw - (used[weekKey(today)] || 0);
  return result;
}

// Les n derniers jours (du plus ancien au plus récent) avec leur statut.
function history(streak, today, n) {
  var out = [];
  for (var i = n - 1; i >= 0; i--) {
    var d = addDays(today, -i);
    out.push({ day: d, status: streak.status[d] || (d === today ? "pending" : "none") });
  }
  return out;
}

// Niveau L atteint à 50 × L × (L − 1) XP : 100, 300, 600, 1000, 1500…
function levelFromXp(xp) {
  var L = 1;
  while (50 * (L + 1) * L <= xp) L++;
  return { level: L, floor: 50 * L * (L - 1), next: 50 * (L + 1) * L };
}

// XP d'une journée : présence + XP de chaque habitude faite.
function checkinXp(doneHabitXps) {
  var total = PRESENCE_XP;
  for (var i = 0; i < doneHabitXps.length; i++) total += doneHabitXps[i] || 0;
  return total;
}

// Progression 0 → 1, dans les deux sens (perdre du poids ou épargner).
function goalProgress(start, target, current) {
  if (current == null || isNaN(current)) return 0;
  if (start === target) return current === target ? 1 : 0;
  var p = (current - start) / (target - start);
  return Math.max(0, Math.min(1, p));
}

module.exports = {
  FREEZES_PER_WEEK: FREEZES_PER_WEEK,
  PRESENCE_XP: PRESENCE_XP,
  localDayKey: localDayKey,
  isValidDay: isValidDay,
  addDays: addDays,
  weekKey: weekKey,
  computeStreak: computeStreak,
  history: history,
  levelFromXp: levelFromXp,
  checkinXp: checkinXp,
  goalProgress: goalProgress,
};
