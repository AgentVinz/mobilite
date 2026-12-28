'use strict';
const $ = id => document.getElementById(id);
const el = (tag, props = {}, ...enfants) => { const n = Object.assign(document.createElement(tag), props); n.append(...enfants); return n; };
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); return true; } catch { return false; } },
  del: k => { try { localStorage.removeItem(k); } catch {} }
};
const lire = (k, defaut) => { try { return JSON.parse(store.get(k)) ?? defaut; } catch { return defaut; } };

// --- Données ---
function donneesPropres(d) {
  d = d && typeof d === 'object' ? d : {};
  const exceptions = {};
  for (const [c, j] of Object.entries(d.exceptions || {})) if (dateValide(c) && jourPropre(j)) exceptions[c] = jourPropre(j);
  return {
    semaine: Array.from({ length: 7 }, (_, i) => jourPropre(Array.isArray(d.semaine) ? d.semaine[i] : null)),
    exceptions,
    objectif: dateValide(d.objectif) ? d.objectif : null,
    historique: (Array.isArray(d.historique) ? d.historique : []).filter(h => h && dateValide(h.date) && h.minutes > 0).map(h => ({ date: h.date, type: Object.hasOwn(TYPES, h.type) ? h.type : 'equilibre', minutes: Math.round(Number(h.minutes)) }))
  };
}
let plan = donneesPropres(lire('donnees', {}));
const sauver = () => store.set('donnees', JSON.stringify(plan));
const aujourdhui = () => cle(new Date());
const configure = () => plan.semaine.some(Boolean);

// --- Navigation ---
function montrer(vue) {
  for (const v of ['jour', 'semaine', 'reglages']) $('vue-' + v).hidden = v !== vue;
  for (const b of document.querySelectorAll('nav button')) b.dataset.vue === vue ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current');
  scrollTo(0, 0);
}
for (const b of document.querySelectorAll('nav button')) b.addEventListener('click', () => { montrer(b.dataset.vue); if (b.dataset.vue === 'jour') afficherJour(); });
for (const b of document.querySelectorAll('dialog .fermer')) b.addEventListener('click', () => b.closest('dialog').close());

// --- Séance du jour ---
let jour = null; // { date, choix, minutes, items }
const image = (e, seconde) => { const i = el('img', { src: `img/${photo(e)}.jpg`, alt: '' }); if (seconde) i.className = 'seconde'; return i; };
const dureeTexte = x => x.ex.cotes ? `2 × ${x.sec} s` : `${x.sec} s`;

function preparer(minutes) {
  const date = aujourdhui();
  const derniere = plan.historique.filter(h => h.date < date).map(h => h.date).sort().pop();
  const choix = choisir(plan, date, derniere);
  const m = minutes || choix.minutes;
  jour = { date, choix, minutes: m, items: composer(choix, m, date) };
}
function afficherJour(garder) {
  $('date').textContent = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('contenu-jour').hidden = !configure();
  if (!configure()) {
    $('titre').textContent = 'Commence par ta semaine';
    $('raison').textContent = "Dans l'onglet Semaine, indique tes sports habituels. L'app choisira ensuite la séance adaptée à chaque jour.";
    $('fait').hidden = true;
    return;
  }
  if (!garder || !jour) preparer();
  $('titre').textContent = TYPES[jour.choix.type].nom;
  $('raison').textContent = jour.choix.raison;
  const faite = plan.historique.some(h => h.date === jour.date);
  const depuis = plusJours(jour.date, -6);
  const jours7 = new Set(plan.historique.filter(h => h.date >= depuis && h.date <= jour.date).map(h => h.date)).size;
  $('fait').hidden = !jours7;
  $('fait').textContent = `${faite ? "Séance du jour faite. " : ''}${jours7} jour${jours7 > 1 ? 's' : ''} sur les 7 derniers.`;
  $('lancer').textContent = faite ? 'Refaire une séance' : 'Commencer la séance';
  $('minutes').textContent = jour.minutes;
  $('moins').disabled = jour.minutes <= 5; $('plus').disabled = jour.minutes >= 20;
  $('materiel').textContent = jour.items.some(x => x.ex.elastique) ? 'Prépare ton tapis et un élastique.' : 'Prépare ton tapis.';
  $('liste').replaceChildren(...jour.items.map((x, i) => {
    const b = el('button', { type: 'button' }, el('div', { className: 'cadre' }, image(x.ex, x.ex.fin !== 0)), el('div', { className: 'txt' }, el('strong', { textContent: x.ex.nom }), el('small', { textContent: `${ZONES[x.ex.zone]}, ${dureeTexte(x)}` })));
    b.addEventListener('click', () => ouvrirFiche(i));
    return el('li', {}, b);
  }));
}
const regler = d => { preparer(Math.max(5, Math.min(20, jour.minutes + d))); afficherJour(true); };
$('moins').addEventListener('click', () => regler(-1));
$('plus').addEventListener('click', () => regler(1));
$('changer-jour').addEventListener('click', () => ouvrirEdition(aujourdhui()));

let ficheIndex = 0;
function ouvrirFiche(i) {
  ficheIndex = i; const e = jour.items[i].ex;
  $('fiche-nom').textContent = e.nom; $('fiche-texte').textContent = e.texte;
  $('fiche-1').src = $('fiche-2').src = `img/${photo(e)}.jpg`;
  if (!$('fiche').open) $('fiche').showModal();
}
$('fiche-remplacer').addEventListener('click', () => {
  const r = remplacant(jour.items, ficheIndex, jour.choix.type);
  if (r) { jour.items[ficheIndex] = r; afficherJour(true); ouvrirFiche(ficheIndex); }
  else $('fiche-texte').textContent = 'Aucun autre exercice disponible pour cette séance.';
});

// --- Semaine ---
let edition = null;
const options = (id, o) => $(id).replaceChildren(...Object.entries(o).map(([value, textContent]) => el('option', { value, textContent: textContent[0].toUpperCase() + textContent.slice(1) })));
options('ed-sport', SPORTS); options('ed-effort', EFFORTS); options('ed-moment', MOMENTS);
const majEdition = () => { $('ed-details').hidden = $('ed-sport').value === 'repos'; };
$('ed-sport').addEventListener('change', majEdition);
function ouvrirEdition(date) {
  edition = date; const s = seanceDu(plan, date);
  $('edition-titre').textContent = versDate(date).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
  $('ed-sport').value = s.sport; $('ed-effort').value = s.effort; $('ed-moment').value = s.moment;
  majEdition(); $('edition').showModal();
}
function validerEdition(toujours) {
  const j = jourPropre({ sport: $('ed-sport').value, effort: $('ed-effort').value, moment: $('ed-moment').value });
  if (toujours) { plan.semaine[indexJour(edition)] = j; delete plan.exceptions[edition]; } else plan.exceptions[edition] = j;
  const limite = plusJours(aujourdhui(), -14);
  for (const c of Object.keys(plan.exceptions)) if (c < limite) delete plan.exceptions[c];
  sauver(); $('edition').close(); afficherSemaine(); afficherJour();
}
$('ed-date').addEventListener('click', () => validerEdition(false));
$('ed-toujours').addEventListener('click', () => validerEdition(true));

function afficherSemaine() {
  const auj = aujourdhui();
  $('jours').replaceChildren(...Array.from({ length: 8 }, (_, n) => plusJours(auj, n - 1)).map(c => {
    const s = seanceDu(plan, c), d = versDate(c);
    const nom = c === auj ? "Aujourd'hui" : c < auj ? 'Hier' : d.toLocaleDateString('fr-FR', { weekday: 'long' });
    const detail = s.sport === 'repos' ? '' : `${EFFORTS[s.effort]}, ${MOMENTS[s.moment]}`;
    const b = el('button', { type: 'button', className: c === auj ? 'auj' : '' }, el('span', { className: 'jour', textContent: nom[0].toUpperCase() + nom.slice(1) }), el('span', { className: 'txt' }, el('strong', { textContent: SPORTS[s.sport] }), el('small', { textContent: detail + (plan.exceptions[c] ? `${detail ? ', ' : ''}ce jour seulement` : '') })));
    b.addEventListener('click', () => ouvrirEdition(c));
    return el('li', {}, b);
  }));
  $('objectif').value = plan.objectif || '';
  $('bloc-coller').open = !configure();
}
$('objectif').addEventListener('change', () => { plan.objectif = dateValide($('objectif').value) ? $('objectif').value : null; sauver(); afficherJour(); });
$('enregistrer-semaine').addEventListener('click', () => {
  const r = lireSemaine($('texte-semaine').value);
  if (r.erreurs.length) { $('etat-semaine').textContent = `Rien n'a été enregistré. Ligne à corriger : « ${r.erreurs[0]} ».`; return; }
  if (!r.semaine.some(Boolean)) { $('etat-semaine').textContent = 'Colle au moins un jour.'; return; }
  plan.semaine = r.semaine.map(j => j || { ...REPOS }); plan.exceptions = {};
  if (r.objectif) plan.objectif = r.objectif;
  const ok = sauver(); $('texte-semaine').value = '';
  afficherSemaine(); afficherJour();
  $('etat-semaine').textContent = ok ? 'Semaine enregistrée. Ta séance est prête dans Aujourd\'hui.' : "L'enregistrement a échoué sur ce téléphone.";
});

// --- Voix ---
let voixActive = store.get('voix') !== '0', enonce = null;
function parler(texte, force) {
  if (!(voixActive || force) || !('speechSynthesis' in window)) return;
  speechSynthesis.cancel();
  enonce = new SpeechSynthesisUtterance(texte); // référence gardée : sinon certains navigateurs coupent la voix
  enonce.lang = 'fr-FR';
  const voix = speechSynthesis.getVoices().filter(v => /^fr/i.test(v.lang));
  const v = voix.find(v => /^fr.FR$/i.test(v.lang) && v.default) || voix.find(v => /^fr.FR$/i.test(v.lang)) || voix[0];
  if (v) enonce.voice = v;
  speechSynthesis.speak(enonce);
}
const taire = () => { if ('speechSynthesis' in window) speechSynthesis.cancel(); };
function reglerVoix(v) { voixActive = v; store.set('voix', v ? '1' : '0'); $('voix').checked = v; $('son').textContent = v ? 'Voix activée' : 'Voix coupée'; if (!v) taire(); }
$('voix').addEventListener('change', () => reglerVoix($('voix').checked));
$('son').addEventListener('click', () => reglerVoix(!voixActive));
$('essai-voix').addEventListener('click', () => parler('Bonjour ! Ta voix fonctionne.', true));
reglerVoix(voixActive);

// --- Lecteur ---
let L = null, verrou = null, horloge = null;
async function garderEcran() {
  try {
    if (!('wakeLock' in navigator) || (verrou && !verrou.released)) return;
    const w = await navigator.wakeLock.request('screen');
    if (L) verrou = w; else w.release();
  } catch {}
}
function etapesDe(x, i) {
  const e = [{ i, phase: 'prep', sec: PREP }];
  if (x.ex.cotes) e.push({ i, phase: 'travail', sec: x.sec, cote: 1 }, { i, phase: 'change', sec: CHANGE }, { i, phase: 'travail', sec: x.sec, cote: 2 });
  else e.push({ i, phase: 'travail', sec: x.sec });
  return e;
}
const construire = () => { L.etapes = L.items.flatMap(etapesDe); };
function demarrer() {
  if (jour.date !== aujourdhui()) afficherJour();
  L = { date: jour.date, type: jour.choix.type, items: [...jour.items], n: 0, pause: false, reste: 0, fin: 0, travail: 0, dit: '' };
  construire();
  $('app').inert = true; $('lecteur').hidden = false;
  garderEcran(); aller(0);
  horloge = setInterval(battre, 200);
}
function aller(n) {
  if (n >= L.etapes.length) return terminer();
  L.n = Math.max(0, n); const s = L.etapes[L.n], x = L.items[s.i];
  L.reste = s.sec * 1000; L.fin = Date.now() + L.reste; L.dit = '';
  if (s.phase === 'prep') parler(`${x.ex.nom}. ${x.ex.court}`);
  else if (s.phase === 'change') parler('Change de côté.');
  else if (s.cote !== 2) parler("C'est parti.");
  else parler('On y va.');
  dessiner();
}
function dessiner() {
  const s = L.etapes[L.n], x = L.items[s.i], e = x.ex;
  const reste = Math.max(0, Math.ceil(L.reste / 1000));
  const phase = L.pause ? 'En pause' : s.phase === 'prep' ? 'Prépare-toi' : s.phase === 'change' ? 'Change de côté' : s.cote ? `Côté ${s.cote} sur 2` : e.type === 'a' ? 'En mouvement' : 'Tiens la position';
  $('position').textContent = `${s.i + 1} sur ${L.items.length}`;
  if ($('phase').textContent !== phase) $('phase').textContent = phase;
  if ($('nom').textContent !== e.nom) { $('nom').textContent = e.nom; $('consigne').textContent = e.texte; }
  $('compte').textContent = reste;
  const src = `img/${photo(e)}.jpg`;
  if ($('photo').getAttribute('src') !== src) $('photo').src = src;
  const passe = s.sec * 1000 - L.reste, fin = e.fin ?? 1;
  // Mouvement : les deux photos alternent. Étirement : départ pendant la préparation, puis position tenue.
  const seconde = e.type === 'a' || s.phase === 'prep' ? Math.floor(passe / 2000) % 2 === 1 : fin === 1;
  $('photo').classList.toggle('seconde', seconde);
  const total = L.etapes.reduce((t, y) => t + y.sec, 0), fait = L.etapes.slice(0, L.n).reduce((t, y) => t + y.sec, 0) + passe / 1000;
  $('barre').firstElementChild.style.width = `${Math.min(100, 100 * fait / total)}%`;
  $('pause').textContent = L.pause ? 'Reprendre' : 'Pause';
}
function battre() {
  if (!L || L.pause) return;
  const s = L.etapes[L.n];
  L.reste = L.fin - Date.now();
  if (L.reste <= 0) { if (s.phase === 'travail') L.travail += s.sec; return aller(L.n + 1); }
  const r = Math.ceil(L.reste / 1000), e = L.items[s.i].ex;
  const dire = (id, t) => { if (L.dit !== id) { L.dit = id; parler(t); } };
  if (s.phase === 'travail') {
    if (e.fondSeul) { // cycles de 21 s : 6 s de poussée, 15 s de relâchement
      const p = s.sec - L.reste / 1000, k = Math.floor(p / 21), pousse = p % 21 < 6;
      if (r > 8 && p > 2) dire(`${k}${pousse}`, pousse ? 'Pousse doucement.' : 'Relâche, et rapproche un peu.');
    }
    if (r === 5 && s.sec >= 20) dire('5', 'Encore cinq secondes.');
  }
  dessiner();
}
function pauser(p) {
  if (!L || L.pause === p) return;
  if (p) { L.reste = Math.max(1, L.fin - Date.now()); taire(); } else { L.fin = Date.now() + L.reste; garderEcran(); }
  L.pause = p; dessiner();
}
const debutDe = i => L.etapes.findIndex(s => s.i === i);
function sauter(sens) {
  const i = L.etapes[L.n].i; const enCours = L.n > debutDe(i);
  L.pause = false;
  if (sens > 0) return i + 1 < L.items.length ? aller(debutDe(i + 1)) : terminer();
  aller(debutDe(enCours ? i : Math.max(0, i - 1)));
}
function fermerLecteur() {
  clearInterval(horloge); L = null; if (verrou) { verrou.release().catch(() => {}); verrou = null; }
  $('lecteur').hidden = true; $('app').inert = false; $('nom').textContent = '';
}
function terminer() {
  const { date, type, travail, items } = L, prevu = items.reduce((t, x) => t + (x.ex.cotes ? 2 : 1) * x.sec, 0);
  // Une séance surtout passée avec « Suivant » ne compte pas dans la régularité.
  const compte = travail >= prevu * 0.5, minutes = Math.max(1, Math.round(travail / prevu * dureeTotale(items) / 60));
  fermerLecteur();
  let enregistre = true;
  if (compte) { plan.historique.push({ date, type, minutes }); enregistre = sauver(); }
  parler(compte ? 'Séance terminée. Bravo !' : 'Fin de la séance.');
  $('texte-bilan').textContent = !compte ? "Plus de la moitié a été passée, donc elle n'est pas comptée." : enregistre ? `Bravo ! ${minutes} min de mobilité enregistrée${minutes > 1 ? 's' : ''}.` : "Bravo ! L'enregistrement a échoué sur ce téléphone.";
  $('app').inert = true; $('bilan').hidden = false; $('fermer-bilan').focus();
}
$('lancer').addEventListener('click', demarrer);
$('pause').addEventListener('click', () => pauser(!L.pause));
$('suivant').addEventListener('click', () => sauter(1));
$('precedent').addEventListener('click', () => sauter(-1));
$('remplacer').addEventListener('click', () => {
  const i = L.etapes[L.n].i, r = remplacant(L.items, i, L.type);
  if (!r) { $('consigne').textContent = "Aucun autre exercice disponible. Touche Suivant pour passer celui-ci."; return; }
  L.items[i] = r; construire(); L.pause = false; aller(debutDe(i));
});
$('quitter').addEventListener('click', () => { pauser(true); if (confirm('Quitter la séance ? Elle ne sera pas enregistrée.')) { taire(); fermerLecteur(); } else pauser(false); });
$('fermer-bilan').addEventListener('click', () => { $('bilan').hidden = true; $('app').inert = false; afficherJour(); });
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'hidden') pauser(true);
  else if (L) garderEcran();
  else if (jour && jour.date !== aujourdhui()) { afficherJour(); afficherSemaine(); }
});

// --- Sauvegarde ---
$('copier').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText(JSON.stringify(plan)); $('etat-sauvegarde').textContent = 'Sauvegarde copiée.'; }
  catch { $('texte-sauvegarde').value = JSON.stringify(plan); $('texte-sauvegarde').closest('details').open = true; $('etat-sauvegarde').textContent = 'Copie automatique impossible : le texte est dans le champ ci-dessus.'; }
});
$('restaurer').addEventListener('click', () => {
  let d; try { d = JSON.parse($('texte-sauvegarde').value); } catch {}
  if (!d || !Array.isArray(d.semaine)) { $('etat-sauvegarde').textContent = "Ce texte n'est pas une sauvegarde valide. Rien n'a changé."; return; }
  if (!confirm('Remplacer ta semaine et ton historique actuels ?')) return;
  plan = donneesPropres(d); sauver(); $('texte-sauvegarde').value = ''; afficherSemaine(); afficherJour();
  $('etat-sauvegarde').textContent = 'Sauvegarde restaurée.';
});

// --- Intervals.icu ---
const NOMS = { Run: 'Course', TrailRun: 'Trail', VirtualRun: 'Course (tapis)', Ride: 'Vélo', VirtualRide: 'Vélo (intérieur)', Rowing: 'Aviron', VirtualRow: 'Aviron (intérieur)', WeightTraining: 'Renforcement', Workout: 'Entraînement' };
function decrire(a) {
  const t = [NOMS[a.type] || a.type];
  if (a.moving_time) t.push(`${Math.round(a.moving_time / 60)} min`);
  if (a.distance) t.push(`${(a.distance / 1000).toFixed(1).replace('.', ',')} km`);
  if (a.average_heartrate) t.push(`${Math.round(a.average_heartrate)} bpm`);
  const d = a.start_date_local ? new Date(a.start_date_local).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) + ' : ' : '';
  return d + t.join(', ');
}
function cleEnregistree(oui) { $('forget').hidden = !oui; $('key').placeholder = oui ? 'Clé enregistrée' : ''; $('key').required = !oui; }
async function synchroniser(k) {
  const b = $('keyForm').querySelector('button'); b.disabled = true;
  $('activities').replaceChildren(); $('syncStatus').textContent = 'Récupération…';
  try {
    const auj = aujourdhui();
    const r = await fetch(`https://intervals.icu/api/v1/athlete/0/activities?oldest=${plusJours(auj, -14)}&newest=${auj}`, { headers: { Authorization: 'Basic ' + btoa('API_KEY:' + k) }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (r.status === 401 || r.status === 403) { $('syncStatus').textContent = 'Clé refusée. Copie-la de nouveau depuis Intervals.icu.'; return; }
    if (!r.ok) { $('syncStatus').textContent = `Intervals.icu a répondu par une erreur (${r.status}). Réessaie plus tard.`; return; }
    const toutes = await r.json();
    store.set('key', k); $('key').value = ''; cleEnregistree(true);
    const lisibles = toutes.filter(a => a.type && a.moving_time), vides = toutes.length - lisibles.length;
    $('activities').replaceChildren(...lisibles.map(a => el('li', { textContent: decrire(a) })));
    $('syncStatus').textContent = !toutes.length ? "Connexion réussie, mais aucune activité sur 14 jours." : `${lisibles.length} activité${lisibles.length > 1 ? 's' : ''} sur 14 jours.${vides ? ` ${vides} illisible(s), sans doute venues de Strava.` : ''}`;
  } catch { $('syncStatus').textContent = 'Connexion impossible. Vérifie ton réseau, puis réessaie.'; }
  finally { b.disabled = false; }
}
$('keyForm').addEventListener('submit', e => { e.preventDefault(); const k = $('key').value.trim() || store.get('key'); if (k) synchroniser(k); });
$('forget').addEventListener('click', () => { store.del('key'); cleEnregistree(false); $('activities').replaceChildren(); $('syncStatus').textContent = 'Clé effacée.'; });
cleEnregistree(!!store.get('key'));

// --- Hors ligne ---
if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => { $('hors-ligne').textContent = 'Les séances sont disponibles hors ligne.'; }).catch(() => { $('hors-ligne').textContent = "L'enregistrement hors ligne a échoué. Rouvre l'app avec Internet."; });
navigator.storage?.persist?.().catch(() => {});

afficherSemaine(); afficherJour();
