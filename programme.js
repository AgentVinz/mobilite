'use strict';
// Logique pure du programme : aucune lecture d'écran ni de stockage ici.
const JOURS = ['lundi', 'mardi', 'mercredi', 'jeudi', 'vendredi', 'samedi', 'dimanche'];
const SPORTS = { repos: 'Repos', course: 'Course', ppg: 'PPG', aviron: 'Aviron', velo: 'Vélo', autre: 'Autre sport' };
const EFFORTS = { facile: 'facile', moyen: 'moyen', dur: 'difficile', long: 'sortie longue' };
const MOMENTS = { matin: 'matin', soir: 'soir' };
const ZONES = { ischios: 'ischios', hanches: 'hanches', quadris: 'cuisses', mollets: 'mollets', dos: 'dos', epaules: 'épaules' };
const TYPES = {
  actif: { nom: 'Mobilité active', but: 'réveiller les articulations sans fatiguer les muscles' },
  doux: { nom: 'Récupération douce', but: 'relâcher les muscles sans étirement intense' },
  equilibre: { nom: 'Séance équilibrée', but: 'entretenir ta mobilité' },
  fond: { nom: 'Souplesse en profondeur', but: 'gagner en souplesse' }
};
const ORDRE_ZONES = {
  course: ['ischios', 'hanches', 'mollets', 'quadris', 'ischios', 'hanches', 'dos', 'mollets'],
  aviron: ['ischios', 'dos', 'hanches', 'epaules', 'ischios', 'quadris', 'dos'],
  velo: ['ischios', 'quadris', 'hanches', 'dos', 'ischios', 'epaules', 'mollets'],
  ppg: ['ischios', 'hanches', 'epaules', 'dos', 'ischios', 'quadris', 'mollets'],
  repos: ['ischios', 'hanches', 'ischios', 'quadris', 'mollets', 'dos', 'hanches']
};
const PREP = 12, CHANGE = 6;

const sansAccent = s => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
const cle = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const versDate = c => { const [a, m, j] = c.split('-').map(Number); return new Date(a, m - 1, j, 12); };
const plusJours = (c, n) => { const d = versDate(c); d.setDate(d.getDate() + n); return cle(d); };
const ecartJours = (de, a) => Math.round((versDate(a) - versDate(de)) / 86400000);
const indexJour = c => (versDate(c).getDay() + 6) % 7;
const dateValide = c => typeof c === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(c) && cle(versDate(c)) === c;

function jourPropre(j) {
  if (!j || !Object.hasOwn(SPORTS, j.sport)) return null;
  if (j.sport === 'repos') return { sport: 'repos', effort: 'facile', moment: 'soir' };
  return { sport: j.sport, effort: Object.hasOwn(EFFORTS, j.effort) ? j.effort : 'moyen', moment: Object.hasOwn(MOMENTS, j.moment) ? j.moment : 'soir' };
}
const REPOS = { sport: 'repos', effort: 'facile', moment: 'soir' };
// Le jour de l'objectif compte toujours comme une course longue le matin.
const seanceDu = (plan, c) => c === plan.objectif ? { sport: 'course', effort: 'long', moment: 'matin' } : plan.exceptions[c] || plan.semaine[indexJour(c)] || REPOS;

function lireSemaine(texte) {
  const semaine = Array(7).fill(null); let objectif = null; const erreurs = [];
  for (const brut of texte.split('\n')) {
    const mots = sansAccent(brut).replace(/[:,;]/g, ' ').trim().split(/\s+/).filter(m => m && m !== '-');
    if (!mots.length) continue;
    if (mots[0] === 'objectif') {
      if (dateValide(mots[1])) objectif = mots[1]; else erreurs.push(brut.trim());
      continue;
    }
    const i = JOURS.indexOf(mots[0]);
    const j = i >= 0 && jourPropre({ sport: mots[1], effort: mots.find(m => Object.hasOwn(EFFORTS, m)), moment: mots.find(m => Object.hasOwn(MOMENTS, m)) });
    if (j) semaine[i] = j; else erreurs.push(brut.trim());
  }
  return { semaine, objectif, erreurs };
}

const fatigant = s => s.sport !== 'repos' && (s.effort === 'dur' || s.effort === 'long');
const libelle = s => s.sport === 'repos' ? 'repos' : `${SPORTS[s.sport] === 'PPG' ? 'PPG' : SPORTS[s.sport].toLowerCase()} (${EFFORTS[s.effort]})`;

// Choisit le type de séance à partir d'hier, d'aujourd'hui et de l'objectif.
function choisir(plan, c, derniere) {
  const hier = seanceDu(plan, plusJours(c, -1)), auj = seanceDu(plan, c);
  const matin = auj.sport !== 'repos' && auj.moment === 'matin';
  const reste = plan.objectif ? ecartJours(c, plan.objectif) : null;
  const faits = [`Hier : ${libelle(hier)}.`, auj.sport === 'repos' ? "Aujourd'hui : repos." : `${matin ? 'Ce matin' : 'Ce soir'} : ${libelle(auj)}.`];
  const quand = matin ? 'À faire après ton sport.' : '';
  const r = (type, minutes, sport, raison) => ({ type, minutes, sport, raison });

  if (reste === 0) return { type: 'actif', minutes: 5, sport: 'course', raison: "C'est le jour de ta course : quelques mouvements légers, aucun étirement tenu." };
  let choix;
  if (matin && fatigant(auj)) choix = r('doux', 8, auj.sport, "Après un gros effort, on relâche sans étirement intense.");
  else if (fatigant(hier)) choix = r('doux', 8, hier.sport, "Après le gros effort d'hier, on relâche sans étirement intense.");
  else if (!matin && fatigant(auj)) choix = r('actif', 8, auj.sport, "Avant un gros effort, on bouge sans étirement prolongé pour garder des jambes toniques.");
  else if (auj.sport === 'repos') choix = r('fond', 18, 'repos', "C'est le bon jour pour travailler la souplesse en profondeur, surtout les ischios.");
  else {
    const ref = matin ? auj : hier;
    choix = r('equilibre', ref.effort === 'moyen' ? 12 : 15, ref.sport === 'repos' ? auj.sport : ref.sport, "Une séance équilibrée, avec priorité aux ischios.");
  }
  if (reste !== null && reste > 0 && reste <= 7) {
    if (choix.type === 'fond' || choix.type === 'equilibre') choix.type = 'doux';
    choix.minutes = Math.min(choix.minutes, 10);
    choix.raison = `Course dans ${reste} jour${reste > 1 ? 's' : ''} : on reste léger, sans rien forcer.`;
  }
  const pause = derniere ? ecartJours(derniere, c) : 0;
  if (pause >= 5) {
    if (choix.type === 'fond') choix.type = 'equilibre';
    choix.minutes = Math.min(choix.minutes, 10);
    if (reste === null || reste < 1 || reste > 7) choix.raison = `Reprise en douceur après ${pause} jours sans séance.`;
  }
  choix.raison = [...faits, choix.raison, quand].filter(Boolean).join(' ');
  return choix;
}

function hasard(s) { let h = 2166136261; for (const ch of s) { h ^= ch.charCodeAt(0); h = Math.imul(h, 16777619); } h ^= h >>> 15; h = Math.imul(h, 2246822507); return (h ^ (h >>> 13)) >>> 0; }

const DUREES = { actif: [40, 25], doux: [35, 30], equilibre: [45, 35], fond: [60, 45] }; // [sans côté, par côté]
function dureeBase(e, type) {
  if (e.fondSeul) return 48;
  if (e.type === 'a') return e.cotes ? 25 : 40;
  return DUREES[type][e.cotes ? 1 : 0];
}
const travail = x => x.ex.cotes ? 2 * x.sec : x.sec;
const cout = x => PREP + travail(x) + (x.ex.cotes ? CHANGE : 0);
const dureeTotale = items => items.reduce((t, x) => t + cout(x), 0);

function permis(e, type) {
  if (type === 'actif') return e.type === 'a';
  if (type === 'doux') return !!e.doux;
  return !e.fondSeul || type === 'fond';
}
const photo = e => e.img || e.id;

function composer(choix, minutes, graine) {
  const { type, sport } = choix, cible = minutes * 60;
  const zones = ORDRE_ZONES[sport] || ORDRE_ZONES.repos;
  const tirage = EXERCICES.filter(e => permis(e, type)).sort((a, b) => hasard(graine + a.id) - hasard(graine + b.id));
  const pris = [];
  const libre = e => !pris.some(x => photo(x.ex) === photo(e));
  const ajouter = e => pris.push({ ex: e, sec: dureeBase(e, type) });
  const remplir = (genre, limite) => {
    for (let i = 0, vides = 0; vides < zones.length; i++) {
      const dispo = tirage.filter(e => e.type === genre && !e.cloture && e.zone === zones[i % zones.length] && libre(e));
      const e = dispo.find(e => e.fondSeul) || dispo[0];
      if (!e) { vides++; continue; }
      vides = 0;
      const avant = dureeTotale(pris), c = cout({ ex: e, sec: dureeBase(e, type) });
      if (avant + c / 2 > limite) return;
      ajouter(e);
    }
  };
  let fin = null;
  if (type !== 'actif') { fin = tirage.find(e => e.cloture); ajouter(fin); }
  const base = dureeTotale(pris);
  if (type === 'actif') remplir('a', cible);
  else {
    remplir('a', base + (cible - base) * (type === 'equilibre' ? 0.35 : 0.2));
    if (!pris.some(x => x.ex.type === 'a')) ajouter(tirage.find(e => e.type === 'a' && e.zone === 'dos') || tirage.find(e => e.type === 'a'));
    remplir('s', cible);
  }
  const fixe = pris.reduce((t, x) => t + cout(x) - travail(x), 0);
  const facteur = (cible - fixe) / pris.reduce((t, x) => t + travail(x), 0);
  for (const x of pris) x.sec = Math.max(15, Math.min(x.ex.fondSeul ? 63 : 75, Math.round(x.sec * facteur)));
  // Actif d'abord, puis étirements debout, puis au sol, pour limiter les changements de position.
  const rang = x => x.ex === fin ? 9 : (x.ex.type === 'a' ? 0 : 2) + x.ex.pos;
  return pris.map((x, i) => [x, i]).sort((a, b) => rang(a[0]) - rang(b[0]) || a[1] - b[1]).map(p => p[0]);
}

function remplacant(items, i, type) {
  const e = items[i].ex;
  const liste = EXERCICES.filter(x => permis(x, type) && !items.some(y => photo(y.ex) === photo(x)))
    .sort((a, b) => (b.type === e.type) - (a.type === e.type)); // même genre d'abord
  const autre = liste.find(x => x.zone === e.zone && !!x.cotes === !!e.cotes) || liste.find(x => x.zone === e.zone) || liste[0];
  if (!autre) return null;
  const total = travail(items[i]);
  return { ex: autre, sec: Math.max(15, Math.round(autre.cotes ? total / 2 : Math.min(total, 75))) };
}
