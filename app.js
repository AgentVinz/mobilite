'use strict';
const $ = id => document.getElementById(id);
const store = {
  get: k => { try { return localStorage.getItem(k); } catch { return null; } },
  set: (k, v) => { try { localStorage.setItem(k, v); } catch {} },
  del: k => { try { localStorage.removeItem(k); } catch {} }
};
const installed = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const result = { sync: 'non testé', lock: 'non testé', voice: 'non testé', offline: 'non prêt' };

function report() {
  const yes = id => $(id).checked ? 'oui' : 'non';
  $('report').textContent = [
    `Installée : ${installed ? 'oui' : 'non'}`,
    `Entraînements : ${result.sync}`,
    `Voix : ${result.voice} ; entendue : ${yes('heard')}`,
    `Écran : ${result.lock} ; resté allumé : ${yes('stayed')}`,
    `Hors ligne : ${result.offline} ; ouverture en avion : ${yes('offlineOk')}`,
    `iOS / navigateur : ${navigator.userAgent}`
  ].join('\n');
}

$('install').textContent = installed
  ? "L'app est installée. Tu peux faire les trois tests."
  : "Dans Safari, touche Partager, puis « Sur l'écran d'accueil ». Ouvre ensuite l'app depuis son icône.";
for (const id of ['heard', 'stayed', 'offlineOk']) {
  $(id).checked = store.get(id) === '1';
  $(id).addEventListener('change', () => { store.set(id, $(id).checked ? '1' : '0'); report(); });
}

// --- Intervals.icu ---
const localDay = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const TYPES = { Run: 'Course', TrailRun: 'Trail', VirtualRun: 'Course (tapis)', Ride: 'Vélo', VirtualRide: 'Vélo (intérieur)', Rowing: 'Aviron', VirtualRow: 'Aviron (intérieur)', WeightTraining: 'Renforcement', Workout: 'Entraînement' };

function describe(a) {
  const bits = [TYPES[a.type] || a.type || 'Type inconnu'];
  if (a.moving_time) bits.push(`${Math.round(a.moving_time / 60)} min`);
  if (a.distance) bits.push(`${(a.distance / 1000).toFixed(1).replace('.', ',')} km`);
  if (a.average_heartrate) bits.push(`${Math.round(a.average_heartrate)} bpm`);
  if (a.icu_training_load != null) bits.push(`charge ${Math.round(a.icu_training_load)}`);
  const day = a.start_date_local ? new Date(a.start_date_local).toLocaleDateString('fr-FR', { weekday: 'short', day: 'numeric', month: 'short' }) : '';
  return `${day} : ${bits.join(', ')}`;
}

async function sync(key) {
  const button = $('keyForm').querySelector('button');
  button.disabled = true;
  $('activities').replaceChildren();
  $('syncStatus').textContent = 'Récupération…';
  try {
    const oldest = new Date(); oldest.setDate(oldest.getDate() - 14);
    const url = `https://intervals.icu/api/v1/athlete/0/activities?oldest=${localDay(oldest)}&newest=${localDay(new Date())}`;
    const r = await fetch(url, { headers: { Authorization: 'Basic ' + btoa('API_KEY:' + key) }, credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(20000) });
    if (r.status === 401 || r.status === 403) throw new Error('clé refusée');
    if (!r.ok) throw new Error(`erreur ${r.status}`);
    const all = await r.json();
    store.set('key', key); $('forget').hidden = false; $('key').value = '';
    $('key').placeholder = 'Clé enregistrée'; $('key').required = false;
    // Strava interdit à Intervals.icu de retransmettre ses activités : elles arrivent vides.
    const usable = all.filter(a => a.type && a.moving_time);
    const hidden = all.length - usable.length;
    for (const a of usable) { const li = document.createElement('li'); li.textContent = describe(a); $('activities').append(li); }
    result.sync = `${usable.length} lisible(s), ${hidden} vide(s) sur 14 jours`;
    $('syncStatus').textContent = all.length
      ? `Connexion réussie : ${result.sync}.${hidden ? ' Les activités vides viennent sans doute de Strava : connecte Garmin directement.' : ''}`
      : 'Connexion réussie, mais aucune activité sur 14 jours. Vérifie que Garmin est connecté à Intervals.icu.';
  } catch (e) {
    const msg = e.message === 'clé refusée' || /^erreur \d/.test(e.message) ? e.message : 'connexion impossible';
    result.sync = msg;
    $('syncStatus').textContent = msg === 'clé refusée' ? 'Clé refusée. Copie-la de nouveau depuis Intervals.icu.' : `Échec : ${msg}. Réessaie dans un instant.`;
  } finally { button.disabled = false; report(); }
}
$('keyForm').addEventListener('submit', e => {
  e.preventDefault();
  const key = $('key').value.trim() || store.get('key');
  if (key) sync(key);
});
$('forget').addEventListener('click', () => {
  store.del('key'); $('forget').hidden = true; $('key').placeholder = ''; $('key').required = true;
  $('activities').replaceChildren(); $('syncStatus').textContent = 'Clé effacée.'; result.sync = 'non testé'; report();
});
if (store.get('key')) { $('forget').hidden = false; $('key').placeholder = 'Clé enregistrée'; $('key').required = false; }

// --- Voix, minuteur, écran ---
let lock = null, running = false, endAt = 0, timer = null, said = new Set();
function speak(text) {
  if (!('speechSynthesis' in window)) { result.voice = 'non disponible'; return; }
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'fr-FR';
  const v = speechSynthesis.getVoices().find(v => v.lang.replace('_', '-').startsWith('fr'));
  if (v) u.voice = v;
  u.onstart = () => { result.voice = 'lancée'; report(); };
  u.onerror = e => { result.voice = `erreur ${e.error}`; report(); };
  if (result.voice === 'non testé') result.voice = 'demandée, sans confirmation';
  speechSynthesis.speak(u);
}
async function keepAwake() {
  try {
    if (!('wakeLock' in navigator)) throw new Error('non disponible');
    lock = await navigator.wakeLock.request('screen');
    if (!running) { await lock.release(); return; }
    result.lock = 'maintien actif'; $('lockStatus').textContent = "L'écran devrait rester allumé.";
  } catch (e) {
    result.lock = `échec (${e.name === 'Error' ? e.message : e.name})`;
    $('lockStatus').textContent = "Le maintien de l'écran n'a pas fonctionné.";
  }
  report();
}
function finish(done) {
  running = false; clearInterval(timer);
  if (lock) { lock.release().catch(() => {}); lock = null; }
  $('start').textContent = 'Démarrer'; $('lockStatus').textContent = '';
  if (done) { speak('Terminé. Bravo !'); $('feedback').hidden = false; }
  else { if ('speechSynthesis' in window) speechSynthesis.cancel(); $('clock').textContent = '60'; }
}
function tick() {
  const left = Math.max(0, Math.ceil((endAt - Date.now()) / 1000));
  $('clock').textContent = left;
  const cues = { 30: 'Change de côté.', 10: 'Encore dix secondes.' };
  if (cues[left] && !said.has(left)) { said.add(left); speak(cues[left]); }
  if (left === 0) finish(true);
}
$('start').addEventListener('click', () => {
  if (running) return finish(false);
  running = true; said = new Set(); endAt = Date.now() + 60000;
  $('start').textContent = 'Arrêter';
  speak('Étirement des ischios. Trente secondes par côté. Respire calmement.');
  keepAwake(); tick(); timer = setInterval(tick, 250);
});
document.addEventListener('visibilitychange', () => { if (running && document.visibilityState === 'visible') keepAwake(); });

// --- Hors ligne ---
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('sw.js').then(() => navigator.serviceWorker.ready).then(() => {
    result.offline = 'prêt'; $('offlineStatus').textContent = "Prêt : l'app est enregistrée sur le téléphone."; report();
  }).catch(() => { result.offline = 'échec'; $('offlineStatus').textContent = "L'enregistrement hors ligne a échoué."; report(); });
} else { result.offline = 'non disponible'; $('offlineStatus').textContent = 'Non disponible dans ce navigateur.'; }

$('copy').addEventListener('click', async () => {
  try { await navigator.clipboard.writeText($('report').textContent); $('copy').textContent = 'Résumé copié'; }
  catch { $('copy').textContent = 'Sélectionne le texte pour le copier'; }
});
report();
