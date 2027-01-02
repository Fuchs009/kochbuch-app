{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const klon = o => JSON.parse(JSON.stringify(o));
const klein = s => String(s).trim().toLocaleLowerCase('de');
const kennung = s => klein(s).replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').slice(0, 80).replace(/^-|-$/g,'') || 'x' + Date.now();
const RUBRIKEN = [['obst','Obst'],['gemuese','Gemüse & Kräuter'],['fleisch','Fleisch & Fisch'],['back','Brot & Brötchen'],['kuehl','Milch, Eier & Käse'],['vorrat','Nudeln, Reis & Vorrat'],['suess','Süßes'],['gewuerz','Gewürze'],['tk','Tiefkühl'],['trinken','Getränke'],['haushalt','Haushalt'],['sonst','Verschiedenes']];
const ZEITEN = [[15,'15'],[30,'30'],[45,'45'],[60,'60'],[999,'Über 60']];
const STANDARD = {personen:[{id:'papa',name:'Papa'},{id:'mama',name:'Mama'},{id:'tochter',name:'Tochter'},{id:'sohn',name:'Sohn'}], laeden:['Aldi','Marktkauf','NP','Lidl','Baugeschäft']};

/* ---------- Speicher: nur dieses Gerät ---------- */
const daten = {rezepte:{}, waren:{}, einstellungen:{}, wochenplan:{}};
const sicher = {rezepte:{}, waren:{}, einstellungen:{}, wochenplan:{}};
let bereit = false, hinweis = '';
const ketten = {};
const TEST = location.pathname.endsWith('/test/'), ENDE = TEST ? '.test' : '', UIKEY = 'kochbuch.ansicht2' + ENDE;
const lokalLesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lokalSchreiben = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// Die Daten liegen in der Datenbank des Browsers, ein Eintrag je Rezept, Sache oder Tag
let platte = null;
const funk = 'BroadcastChannel' in window ? new BroadcastChannel('kochbuch' + ENDE) : null;
// Handys trennen die Verbindung zur Datenbank manchmal im Hintergrund. Dann einmal neu verbinden und noch einmal versuchen.
async function aufPlatte(art, f) {
  const lauf = () => new Promise((ja, nein) => { const t = platte.transaction('daten', art), q = f(t.objectStore('daten')); t.oncomplete = () => ja(q?.result); t.onerror = t.onabort = () => nein(t.error); });
  try { return await lauf(); } catch (e) { if (e?.name === 'QuotaExceededError') throw e; platte = await oeffneDb('kochbuch' + ENDE); return lauf(); }
}
const oeffneDb = name => new Promise((ja, nein) => { const q = indexedDB.open(name, 1); q.onupgradeneeded = () => q.result.createObjectStore('daten'); q.onsuccess = () => ja(q.result); q.onerror = () => nein(q.error); });
async function lokalStarten() {
  try {
    platte = await oeffneDb('kochbuch' + ENDE);
    if (!await aufPlatte('readonly', s => s.get('angelegt'))) {
      const d = await (await fetch('daten/start.json')).json();
      await aufPlatte('readwrite', s => { for (const c in daten) for (const [id, x] of Object.entries(d[c] || {})) s.put(x, c + '/' + id); s.put(1, 'angelegt'); });
    }
    const namen = await aufPlatte('readonly', s => s.getAllKeys()), werte = await aufPlatte('readonly', s => s.getAll());
    namen.forEach((n, i) => { const [c, id] = n.split('/'); if (id) { daten[c][id] = werte[i]; sicher[c][id] = werte[i]; } });
    navigator.storage?.persist?.().catch(() => {});
  } catch { platte = null; hinweis = 'Die App kommt gerade nicht an den Speicher dieses Geräts. Bitte ganz schließen und neu öffnen. Hilft das nicht, ist vielleicht ein privates Fenster offen. Bis dahin wird nichts gespeichert.'; }
  bereit = true; zeichnen(); geteiltesHolen();
  // Schon vor dem Laden „Essen eintragen“ geöffnet: Rezepte nachreichen
  if ($('#pl-suche')) blatt.querySelector('.rezwahl').innerHTML = planRezepte($('#pl-suche').value);
}
funk?.addEventListener('message', e => { const {c, id, wert} = e.data; if (!platte) return; daten[c] = {...daten[c]}; if (wert === null) { delete daten[c][id]; delete sicher[c][id]; } else daten[c][id] = sicher[c][id] = wert; const frisch = c === 'einstellungen' && !hausGeaendert(); if (frisch) hausEntwurf = null; zeichnen(!frisch || ort() !== 'mehr'); });
async function lokalSichern(c, id, wert) {
  if (!platte) throw Error('Kein Speicher'); // nie „Gespeichert“ melden, wenn es nicht stimmt
  await aufPlatte('readwrite', s => wert === null ? s.delete(c + '/' + id) : s.put(wert, c + '/' + id));
  if (wert === null) delete sicher[c][id]; else sicher[c][id] = wert;
  funk?.postMessage({c, id, wert});
}
// Für die Fuchs-Zentrale: Die Testversion arbeitet mit einer Kopie in einer eigenen Datenbank
async function testSchreiben(f) { const d = await oeffneDb('kochbuch.test'); try { await new Promise((ja, nein) => { const t = d.transaction('daten', 'readwrite'); f(t.objectStore('daten')); t.oncomplete = ja; t.onerror = t.onabort = () => nein(t.error); }); } finally { d.close(); } }
const testLeeren = () => { localStorage.removeItem('kochbuch.entwurf.test'); return testSchreiben(s => s.clear()); };
const testKopie = () => testSchreiben(s => { s.clear(); s.put(1, 'angelegt'); for (const c in daten) for (const [id, x] of Object.entries(daten[c])) s.put(x, c + '/' + id); });
// teil = nur diese Felder ändern, sonst ganzes Dokument ersetzen; null = löschen
function speichern(c, id, wert, teil) {
  if (!bereit) { melden('Einen Moment, die Daten werden noch geladen.'); return false; }
  const alt = daten[c][id];
  daten[c] = {...daten[c]};
  if (wert === null) delete daten[c][id]; else daten[c][id] = teil ? {...alt, ...wert} : wert;
  const ganz = wert && klon(daten[c][id]);
  const k = c + '/' + id;
  ketten[k] = (ketten[k] || Promise.resolve()).then(() => lokalSichern(c, id, ganz))
    .then(() => true, () => {
      daten[c] = {...daten[c]};
      if (sicher[c][id]) daten[c][id] = sicher[c][id]; else delete daten[c][id];
      melden('Das konnte nicht gespeichert werden.'); zeichnen(true); return false;
    });
  return true;
}
const haus = () => ({...STANDARD, ...daten.einstellungen.haushalt});

/* ---------- Zustand der Ansicht ---------- */
const ui = {wer:[], werNur:[], geraete:[], geraeteNur:[], zeit:0, zutaten:[], favorit:false, arten:[], artenNur:[], stand:'', suche:'', fach:'', korb:'wagen', laden:'', eilig:false, auf:[], warensuche:'', ...lokalLesen(UIKEY)};
// Bis 1.5.0 gab es nur den Filter Vegetarisch
if (ui.vegetarisch) ui.arten = ['vegetarisch'];
delete ui.vegetarisch; ui.arten = ui.arten.filter(a => ART[a]);
// Portionen und abgehakte Schritte überstehen einen Neustart beim Kochen, am nächsten Tag fängt alles frisch an
const KKEY = 'kochbuch.kochen' + ENDE, kochen = lokalLesen(KKEY), frisch = kochen && Date.now() - kochen.am < 12 * 36e5;
let portionen = frisch && kochen.portionen || {}, erledigt = frisch && kochen.erledigt || {}, zutatSuche = '';
let gekocht = JSON.stringify([portionen, erledigt]);
function kochenMerken() { const neu = JSON.stringify([portionen, erledigt]); if (neu !== gekocht) { gekocht = neu; lokalSchreiben(KKEY, {am:Date.now(), portionen, erledigt}); } }
// Ein angefangenes Rezept liegt auch auf dem Gerät. urstand = Stand beim Öffnen, daran sieht man, ob etwas geändert wurde.
const EKEY = 'kochbuch.entwurf' + ENDE;
let {entwurf = null, urstand = ''} = lokalLesen(EKEY) || {};
// Ist das Kochbuch zweimal offen, gehört der gemerkte Entwurf vielleicht dem anderen Fenster. Gelöscht wird nur der eigene.
const entwurfRoh = () => { try { return localStorage.getItem(EKEY); } catch { return null; } };
let gemerkt = entwurfRoh();
function entwurfMerken() {
  const neu = entwurf ? JSON.stringify({entwurf, urstand}) : null, da = entwurfRoh(); if (neu === gemerkt) return;
  if (da !== null && da !== gemerkt && !angefangen()) return;
  if (neu) lokalSchreiben(EKEY, {entwurf, urstand}); else try { localStorage.removeItem(EKEY); } catch {}
  gemerkt = neu;
}
const angefangen = () => !!entwurf && JSON.stringify(entwurf) !== urstand;
const entwurfName = () => entwurf.titel.trim() ? `„${entwurf.titel.trim()}“` : 'Ein neues Rezept';
const merken = () => lokalSchreiben(UIKEY, {...ui, suche:'', warensuche:'', fach:'', aendern:false});
const umschalten = (liste, v) => liste.includes(v) ? liste.filter(x => x !== v) : [...liste, v];
// Filter mit zwei Stufen (wer, geraete, arten): 1. Tipp hell = ist dabei, 2. Tipp dunkel = nur das, 3. Tipp = aus
function stufe(n, v) {
  const nur = n + 'Nur';
  if (ui[n].includes(v) && !ui[nur].includes(v)) ui[nur] = [...ui[nur], v];
  else { ui[n] = umschalten(ui[n], v); ui[nur] = ui[nur].filter(x => x !== v); }
}
const stufeAn = (n, v) => `${gedrueckt(ui[n].includes(v))}${ui[n + 'Nur'].includes(v) ? ' data-stufe="nur"' : ui[n].includes(v) ? ' data-stufe="dabei"' : ''}`;
const stufeName = (n, v, name) => ` aria-label="${esc(name)}${ui[n + 'Nur'].includes(v) ? ', nur das' : ui[n].includes(v) ? ', ist dabei' : ''}"`;
// Ist etwas dunkel, zählen genau die Ausgewählten und sonst nichts
const genau = (gewaehlt, alle, hat) => alle.every(x => gewaehlt.includes(x) === !!hat(x));
// Fleisch und Fisch sind immer auch nicht vegetarisch. Das schließt sich bei „nur“ nicht aus.
const artGenau = r => ui.arten.every(a => r[a]) && ARTEN.every(a => !r[a] || ui.arten.includes(a) || a === 'nichtvegetarisch' && !ui.arten.includes('vegetarisch') || ['fleisch', 'fisch'].includes(a) && ui.arten.every(x => x === 'nichtvegetarisch'));
const werAufraeumen = l => { for (const n of ['wer', 'werNur']) ui[n] = ui[n].filter(id => l.some(p => p.id === id)); };

/* ---------- Mengen ---------- */
const MEHRZAHL = {Dose:'Dosen', Packung:'Packungen', Prise:'Prisen', Scheibe:'Scheiben', Zehe:'Zehen', Glas:'Gläser', Tasse:'Tassen', Flasche:'Flaschen', Tüte:'Tüten', Tafel:'Tafeln', Stange:'Stangen', Knolle:'Knollen', Kugel:'Kugeln', Rolle:'Rollen', Blatt:'Blätter', Zweig:'Zweige', Stiel:'Stiele', Kopf:'Köpfe', Messerspitze:'Messerspitzen'};
const EINZAHL = Object.fromEntries(Object.entries(MEHRZAHL).map(([e, m]) => [m, e]));
const BRUCH = {0.25:'¼', 0.5:'½', 0.75:'¾'};
// 1 oder 2, wenn genau ein oder zwei Drittel übrig sind, sonst 0
const drittel = n => [1, 2].find(d => Math.abs(n % 1 - d / 3) < 1e-6) || 0;
// Menge fürs Eingabefeld: 1/3 statt 0,3333333333333333
const mengeFeld = n => drittel(n) ? `${Math.floor(n) ? Math.floor(n) + ' ' : ''}${drittel(n)}/3` : String(+n.toFixed(4)).replace('.', ',');
function zahl(n) {
  const g = Math.floor(n), r = Math.round((n - g) * 100) / 100, d = drittel(n);
  if (d) return (g || '') + '⅓⅔'[d - 1];
  return BRUCH[r] ? (g || '') + BRUCH[r] : n.toLocaleString('de', {maximumFractionDigits:2});
}
function rund(n, einheit) {
  if (['g','ml'].includes(einheit)) return n >= 100 ? Math.round(n / 5) * 5 : n >= 5 ? Math.round(n) : Math.max(.25, Math.round(n * 4) / 4);
  return n >= 10 ? Math.round(n) : Math.max(.25, Math.round(n * 4) / 4);
}
// kg und l rechnen als g und ml, damit beim Umrechnen nichts grob gerundet wird und sich Mengen zusammenzählen lassen
const kleinMass = (n, e) => e === 'kg' ? [n * 1000, 'g'] : e === 'l' ? [n * 1000, 'ml'] : [n, Object.hasOwn(EINZAHL, e) ? EINZAHL[e] : e];
function menge(n, einheit, faktor = 1) {
  if (n === null || n === undefined || n === '') return /^(g|kg|ml|l|(gehäufter )?[TE]L)$/.test(einheit || '') ? '' : einheit || ''; // „Salz“, nicht „g Salz“
  [n, einheit] = kleinMass(n, einheit); n *= faktor; if (faktor !== 1) n = rund(n, einheit);
  if (n > 1) einheit = (Object.hasOwn(MEHRZAHL, einheit) ? MEHRZAHL[einheit] : einheit || '').replace(/^gehäufter /, 'gehäufte ');
  if (n >= 1000 && einheit === 'g') return zahl(n / 1000) + ' kg';
  if (n >= 1000 && einheit === 'ml') return zahl(n / 1000) + ' l';
  return zahl(n) + (einheit ? ' ' + einheit : '');
}
const faktorVon = (x, f) => x.fest ? 1 : f;
function nameVon(x, n, f) {
  if (!x.eins || n === null || n === undefined) return x.name;
  return (f === 1 ? n : rund(n * f, x.einheit)) <= 1 ? x.eins : x.name;
}
// Versteht auch ½, 1½, 1/2, 1 1/2 und 1.500 (tausendfünfhundert)
function zahlLesen(s) {
  let t = String(s ?? '').trim(); if (!t) return null;
  t = t.replace(/[¼½¾⅓⅔]/, b => ({'¼':' 1/4', '½':' 1/2', '¾':' 3/4', '⅓':' 1/3', '⅔':' 2/3'})[b]).trim();
  const b = t.match(/^(?:(\d+)\s+)?(\d+)\/(\d+)$/); if (b) { const n = +(b[1] || 0) + b[2] / b[3]; return n > 0 && Number.isFinite(n) ? n : NaN; }
  if (/^[1-9]\d{0,2}(\.\d{3})+(,\d+)?$/.test(t)) t = t.replace(/\./g, '');
  const n = Number(t.replace(',', '.')); return n > 0 && Number.isFinite(n) ? n : NaN;
}
const TEILMENGE = /^(.+?)\s+([\d.,/¼½¾⅓⅔]+)(?:\s*(kg|g|ml|l|TL|EL))?$/;
function marke(innen, zutaten) {
  const finde = n => zutaten.find(x => x.name && klein(x.name) === klein(n));
  let m = innen.match(/^=\s*([\d.,]+)\s*(\S*)\s*(.*)$/);
  if (m && zahlLesen(m[1])) return {frei:true, n:zahlLesen(m[1]), einheit:m[2], text:m[3]};
  const ganz = finde(innen); if (ganz) return {x:ganz, n:ganz.menge};
  m = innen.match(TEILMENGE);
  const x = m && finde(m[1]), n = x && zahlLesen(m[2]); if (!n) return null;
  // Steht die Zutat in Kilo oder Liter da, sind Zahlen ab 10 Gramm oder Milliliter: [Mehl 500] bei 1 kg Mehl
  return {x, n, einheit:m[3] || (n >= 10 && n > x.menge && {kg:'g', l:'ml'}[x.einheit]) || x.einheit};
}
// Eine Klammer, in der auch „Mehl [Type 405]“ stehen darf
const KLAMMER = /\[((?:[^[\]]|\[[^[\]]*\])+)\]/g;
const schrittText = (s, zutaten, f) => String(s).split(KLAMMER).map((t, i) => {
  if (!(i % 2)) return esc(t);
  const m = marke(t, zutaten); if (!m) return esc(`[${t}]`);
  if (m.frei) return `<span class="m">${esc(menge(m.n, m.einheit, f))}</span> ${esc(m.text)}`;
  const g = faktorVon(m.x, f);
  return `<span class="m">${esc(menge(m.n, m.einheit ?? m.x.einheit, g))} ${esc(nameVon(m.x, m.n, g))}</span>`;
}).join('');

/* ---------- Bausteine ---------- */
const k = (a, v, inhalt, klasse = '', mehr = '') => `<button type="button" data-a="${a}" data-v="${esc(v)}" class="${klasse}" ${mehr}>${inhalt}</button>`;
const gedrueckt = b => `aria-pressed="${!!b}"`;
const kopf = id => { const p = haus().personen, i = p.findIndex(x => x.id === id); return svg48(anfang(i < 0 ? '?' : p[i].name, i)); };
const personName = id => haus().personen.find(p => p.id === id)?.name || id;
const liste = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l.at(-1);

/* ---------- Rezepte ---------- */
// Favoriten zuerst, danach alles nach dem ABC. Neue aus einer Datei stehen ganz unten, bis sie bearbeitet oder geprüft sind.
const abc = new Intl.Collator('de').compare;
const rezepte = () => Object.entries(daten.rezepte).map(([id, r]) => ({zutaten:[], schritte:[], geraete:[], ...r, fuer:(r.fuer || []).filter(p => haus().personen.some(x => x.id === p)), id})).sort((a, b) => !!a.neu - !!b.neu || !!b.favorit - !!a.favorit || abc(a.titel, b.titel));
const passt = r => {
  const s = klein(ui.suche);
  return sucht(r, s)
    && (!ui.wer.length || (r.geprueft && (ui.werNur.length ? genau(ui.wer, haus().personen.map(p => p.id), x => r.fuer.includes(x)) : ui.wer.every(x => r.fuer.includes(x)))))
    && (!ui.favorit || r.favorit) && (!ui.arten.length || (ui.artenNur.length ? artGenau(r) : ui.arten.some(a => r[a]))) && (!ui.stand || (ui.stand === 'ja') === !!r.geprueft)
    && (ui.geraeteNur.length ? genau(ui.geraete, Object.keys(GERAET), g => r.geraete.includes(g)) : ui.geraete.every(g => r.geraete.includes(g))) // nur was im Rezept hinterlegt ist, bei mehreren alle
    && (!ui.zeit || (ui.zeit === 999 ? r.zeit > 60 : r.zeit <= ui.zeit))
    && ui.zutaten.every(n => r.zutaten.some(x => klein(x.name) === n));
};
const status = r => r.geprueft ? `<span class="status ja">${z('ok')}Geprüft</span>` : `<span class="status nein">${z('uhr')}Nicht geprüft</span>`;
const stern = r => k('favorit', r.id, z('stern'), 'rund stern', `${gedrueckt(r.favorit)} aria-label="${esc(r.titel)} ist ein Favorit"`);
const artBild = a => `<span class="art art-${a}">${z(ART[a].i)}</span>`;
// Zeigt, was angekreuzt ist. Ohne Angabe ein blasses Blatt.
const artzeichen = r => { const l = ARTEN.filter(a => r[a]); return k('art-wahl', r.id, l.length ? l.map(artBild).join('') : z('blatt'), 'rund arten' + (l.length > 1 ? ' viele' : ''), `aria-label="${esc(r.titel)}: ${l.length ? l.map(a => ART[a].name).join(', ') : 'Vegetarisch, Fleisch oder Fisch angeben'}"`); };
const artKacheln = r => `<div class="kacheln artwahl">${ARTEN.map(a => k('art', r.id + '|' + a, artBild(a) + ART[a].name, 'kachel', gedrueckt(r[a]))).join('')}</div>`;
// Untereinander auf jeder Karte: geprüft, Favorit, Kennzeichen. Antippen ändert es.
const zeichen = r => `<div class="zeichen">${k('pruefen', r.id, `<i class="${r.geprueft ? 'ja' : 'nein'}">${z(r.geprueft ? 'ok' : 'uhr')}</i>`, 'rund', `aria-label="${esc(r.titel)}: ${r.geprueft ? 'Geprüft' : 'Nicht geprüft'}"`)}${stern(r)}${artzeichen(r)}</div>`;
const meta = r => `<div class="meta"><span>${z('uhr')}${r.geprueft ? '' : 'ca. '}${esc(r.zeit)} Min.</span>${r.geraete.filter(g => GERAET[g]).map(g => `<span>${svg48(GERAET[g].bild)}${GERAET[g].name}</span>`).join('')}</div>`;
const koepfe = r => r.geprueft && r.fuer.length ? `<div class="koepfe" role="img" aria-label="Mögen: ${esc(liste(r.fuer.map(personName)))}">${r.fuer.map(kopf).join('')}</div>` : '';
const FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
// Jedes Foto wird nur einmal geprüft und umgewandelt. Die Seite bekommt eine kurze Adresse, sonst wird sie mit vielen Fotos träge.
const fotoOrte = new Map();
function fotoAdresse(f) {
  if (!f) return '';
  if (!fotoOrte.has(f)) { let u = ''; if (FOTO.test(f)) try { u = URL.createObjectURL(alsBlob(f)); } catch {} fotoOrte.set(f, u); }
  return fotoOrte.get(f);
}
const bildVon = r => fotoAdresse(r.foto) ? `<img class="foto" src="${fotoAdresse(r.foto)}" alt="" loading="lazy" decoding="async">` : gericht();
const kurz = r => `<div class="meta"><span>${z('uhr')}${esc(r.zeit)} Min.</span><span role="img" aria-label="${esc(r.geraete.map(g => GERAET[g]?.name).join(', '))}">${r.geraete.filter(g => GERAET[g]).map(g => svg48(GERAET[g].bild)).join('')}</span></div>`;
// Karten außerhalb des Bildschirms werden nicht gezeichnet (content-visibility). Damit beim Neuzeichnen nichts springt, merkt sich die App ihre Höhe.
const kartenHoehe = new Map();
const hoehenMerken = () => document.querySelectorAll('.kartebox').forEach(e => kartenHoehe.set(e.dataset.id, e.offsetHeight));
const karte = r => `<div class="kartebox" data-id="${esc(r.id)}"${kartenHoehe.has(r.id) ? ` style="contain-intrinsic-height:auto ${kartenHoehe.get(r.id)}px"` : ''}><a class="karte" href="#rezept-${esc(r.id)}"><div class="bild">${bildVon(r)}</div><div class="text"><h3>${esc(r.titel)}</h3>${kurz(r)}${koepfe(r)}</div></a>${zeichen(r)}</div>`;

function zutatenListe() {
  const m = new Map();
  rezepte().forEach(r => r.zutaten.forEach(x => m.has(klein(x.name)) || m.set(klein(x.name), x)));
  return [...m.values()].sort((a, b) => abc(a.name, b.name));
}
const zutatChips = () => zutatenListe().filter(x => klein(x.name).includes(klein(zutatSuche)))
  .map(x => k('f-zutat', klein(x.name), wareBild(x.name, x.kat) + esc(x.name), 'chip', gedrueckt(ui.zutaten.includes(klein(x.name))))).join('') || '<p class="hinweis">Diese Zutat kommt in keinem Rezept vor.</p>';

function filterFach() {
  if (ui.fach === 'wer') return `<div class="kacheln">${haus().personen.map(p => k('f-wer', p.id, kopf(p.id) + esc(p.name), 'kachel', stufeAn('wer', p.id) + stufeName('wer', p.id, p.name))).join('')}</div>`;
  if (ui.fach === 'geraete') return `<div class="kacheln drei">${Object.entries(GERAET).map(([id, g]) => k('f-geraet', id, svg48(g.bild) + g.name, 'kachel', stufeAn('geraete', id) + stufeName('geraete', id, g.name))).join('')}</div>`;
  if (ui.fach === 'art') return `<div class="kacheln artwahl">${ARTEN.map(a => k('f-art', a, artBild(a) + ART[a].name, 'kachel', stufeAn('arten', a) + stufeName('arten', a, ART[a].name))).join('')}</div>`;
  if (ui.fach === 'zeit') return `<div class="chips">${ZEITEN.map(([n, t]) => k('f-zeit', n, (n === 999 ? t : 'bis ' + t) + ' Min.', 'chip', gedrueckt(ui.zeit === n))).join('')}</div>`;
  if (ui.fach === 'zutaten') return `<input id="zutat-suche" type="search" placeholder="Zutat suchen" aria-label="Zutat suchen" value="${esc(zutatSuche)}"><div class="chips zutfach" id="zutatchips">${zutatChips()}</div>`;
  return '';
}
function rezepteOben() {
  // Ist ein Filter an, steht im Knopf statt des Namens die Auswahl
  const g = ui.geraete.length, n = ui.zutaten.length, nur = (x, t) => ui[x + 'Nur'].length ? 'nur ' + t : t;
  const p = [['wer','leute','Wer?',nur('wer', ui.wer.map(personName).join(', '))], ['geraete','topf','Geräte',nur('geraete', g > 1 ? g + ' Geräte' : ui.geraete.map(x => GERAET[x].name).join(''))],
    ['zeit','uhr','Zeit',ui.zeit ? (ui.zeit === 999 ? 'über 60' : 'bis ' + ui.zeit) : ''], ['zutaten','zutat','Zutaten',n ? n + (n > 1 ? ' Zutaten' : ' Zutat') : '']];
  return `<div class="suche"><input id="suche" type="search" placeholder="${matchMedia('(max-width:759px) and (max-height:760px)').matches ? 'Suchen' : 'Rezept oder Zutat'}" aria-label="Rezept oder Zutat suchen" value="${esc(ui.suche)}">${k('neu','',z('plus'),'knopf','aria-label="Neues Rezept"')}</div>
  <div class="filter"><div class="pillen">${p.map(([id, i, t, an]) => k('fach', id, an ? `<span>${esc(an)}</span>` : z(i) + `<span>${t}</span>`, 'pille' + (an ? ' aktiv' : ''), `aria-expanded="${ui.fach === id}" aria-label="${esc(t + (an ? ' ' + an : ''))}"`)).join('')}</div>
  <div class="stande">${k('f-stand', 'ja', 'Geprüft', 'chip', gedrueckt(ui.stand === 'ja'))}${k('f-stand', 'nein', 'Nicht geprüft', 'chip', gedrueckt(ui.stand === 'nein'))}${k('f-favorit', '', z('stern') + 'Favoriten', 'chip', gedrueckt(ui.favorit))}${k('fach', 'art', ui.arten.length ? nur('arten', ui.arten.map(artBild).join('')) : z('blatt') + 'Art', 'chip', `${gedrueckt(ui.arten.length)} aria-expanded="${ui.fach === 'art'}" aria-label="Art: ${ui.arten.length ? nur('arten', ui.arten.map(a => ART[a].name).join(', ')) : 'alle'}"`)}</div></div>${ui.fach ? `<div class="fach">${filterFach()}</div>` : ''}`;
}
function rezepteListe() {
  const alle = rezepte();
  if (!alle.length) return bereit && !platte ? '' : bereit ? `<div class="leer"><h2>Noch keine Rezepte</h2><p>Tippt oben auf das Plus und tragt euer erstes Rezept ein.</p></div>` : `<p class="leer">${esc(hinweis || 'Die Rezepte werden geladen …')}</p>`;
  const passend = alle.filter(passt), da = passend.filter(r => !r.neu), neue = passend.filter(r => r.neu);
  const filter = ui.wer.length || ui.geraete.length || ui.zeit || ui.zutaten.length || ui.favorit || ui.arten.length || ui.stand || ui.suche;
  const offen = ui.wer.length && !ui.stand ? alle.filter(r => !r.geprueft).length : 0;
  return `${hinweisVorn()}<div class="zeile"><h2>${filter ? (passend.length === 1 ? '1 Rezept passt' : passend.length + ' Rezepte passen') : 'Alle Rezepte'}</h2>${filter ? k('f-weg','','Filter löschen','link') : ''}</div>
  ${offen ? `<p class="hinweis">${offen} noch nicht ${offen === 1 ? 'geprüftes Rezept' : 'geprüfte Rezepte'} ausgeblendet.</p>` : ''}
  ${da.length ? `<div class="karten">${da.map(karte).join('')}</div>` : neue.length ? '' : '<p class="leer">Mit dieser Auswahl gibt es noch kein Rezept.</p>'}
  ${alle.some(r => r.beispiel) ? '<p class="hinweis gruppe">Beispiele: Wer was mag, ist erfunden, bis ihr es selbst prüft.</p>' : ''}
  ${neue.length ? `<section class="gruppe" id="neue"><h2>Neue Rezepte</h2><p class="hinweis">Anschauen, anpassen und speichern. Danach stehen sie oben bei den anderen.</p><div class="karten">${neue.map(karte).join('')}</div></section>` : ''}`;
}

// Zeitangaben im Schritt finden. Bei „1 bis 2 Minuten“ klingelt es nach der kürzeren Zeit.
const ZAHLWORT = {eine:1, zwei:2, zweieinhalb:'2,5', drei:3, dreieinhalb:'3,5', vier:4, fünf:5, sechs:6, sieben:7, acht:8, neun:9, zehn:10, elf:11, zwölf:12, fünfzehn:15, zwanzig:20, fünfundzwanzig:25, dreißig:30, vierzig:40, fünfundvierzig:45, sechzig:60, neunzig:90};
const ZAHLWORTE = new RegExp(`\\b(${Object.keys(ZAHLWORT).join('|')})(?=\\s+(?:(?:bis|oder)\\s+\\S+\\s+)?(?:Sekunden|Minuten|Stunden|Min\\b|Std\\b))`, 'gi');
function dauern(text) {
  const l = new Map(), komma = n => String(n).replace('.', ',');
  const klar = text.replace(KLAMMER, '').replace(/(\d)\.(\d)/g, '$1,$2')
    .replace(/(?:(\d+)\s?)?([¼½¾])/g, (_, g, b) => `${g || 0},${{'¼':25, '½':5, '¾':75}[b]}`)
    .replace(/(?:\b(\d+)\s+)?\b([1-9])\/([1-9])\b/g, (_, g, a, b) => komma(+(g || 0) + a / b))
    .replace(/\b(?:einer?\s+)?(dreiviertel|viertel|halben?)\s*(?=stunde)/gi, (_, w) => ({d:'0,75 ', v:'0,25 ', h:'0,5 '})[w[0].toLowerCase()])
    .replace(/\b(?:anderthalb|eineinhalb)\s+(?=stunden)/gi, '1,5 ').replace(/\beiner?\s+(?=(?:stunde|minute)\b)/gi, '1 ')
    .replace(ZAHLWORTE, w => ZAHLWORT[w.toLowerCase()]);
  // Erst „1 Stunde 30 Minuten“ als eine Zeit, sonst einzelne Angaben
  for (const m of klar.matchAll(/(\d+)\s*(?:Stunden?|Std\b\.?|h\b)\s*(?:und\s+)?(\d+)\s*(?:Minuten?|Min\b)|(\d+(?:,\d+)?)(?:\s*(?:bis|-|–)\s*\d+(?:,\d+)?)?\s*(Sekunden|Sek\b|Minuten?|Min\b|Stunden?|Std\b|h\b)/gi)) {
    const e = !m[4] ? 1 : /^m/i.test(m[4]) ? 60 : /^se/i.test(m[4]) ? 1 : 3600, sek = m[4] ? Math.round(Number(m[3].replace(',', '.')) * e) : m[1] * 3600 + m[2] * 60;
    if (sek >= 30 && sek <= 86400) l.set(sek, e === 60 || e === 1 && m[4] ? `${zahl(sek / e)} ${e === 60 ? 'Min.' : 'Sek.'}` : dauerName(sek));
  }
  return [...l];
}
function dauerName(s) {
  const h = s / 3600; if (Number.isInteger(h * 4)) return zahl(h) + ' Std.';
  if (h < 1) return zahl(Math.round(s / 60)) + ' Min.';
  return `${Math.floor(h)} Std. ${zahl(Math.round(s % 3600 / 60))} Min.`;
}
// Zutaten mit gleicher gruppe („Für den Teig“) stehen zusammen: [[Überschrift, Zutaten], ...]
function gruppen(zutaten) {
  const l = []; for (const x of zutaten) { const g = x.gruppe || ''; if (!l.length || l.at(-1)[0] !== g) l.push([g, []]); l.at(-1)[1].push(x); }
  return l.length ? l : [['', []]];
}
const zielPortionen = r => portionen[r.id] || ui.werNur.length && ui.wer.length || r.portionen;
// Der Link darf auch mit www. anfangen oder in einem Text stehen
function quelleZeigen(q) {
  if (!q) return ''; const l = q.match(/(?:https?:\/\/|www\.)[^\s<>"]+/i)?.[0].replace(/[.,;:!?)]+$/, '');
  return (l && l === q.trim() ? '' : `<p class="hinweis" style="margin-top:12px">Quelle: ${esc(q)}</p>`) + (l ? `<p style="margin-top:12px"><a class="link" href="${esc(/^www/i.test(l) ? 'https://' + l : l)}" target="_blank" rel="noopener">Original-Rezept ansehen</a></p>` : '');
}
function rezeptSeite(id) {
  const r = rezepte().find(x => x.id === id);
  if (!r) return `<p class="leer">${bereit ? 'Dieses Rezept gibt es nicht mehr.' : 'Das Rezept wird geladen …'}</p>`;
  const n = zielPortionen(r), f = n / r.portionen, fertig = erledigt[id] || [];
  return `<div class="zeile"><a class="link" href="#rezepte" style="display:inline-flex;align-items:center;gap:4px">${z('zurueck')}Rezepte</a><div class="oben-rechts">${stern(r)}${k('rezept-schicken', id, z('senden'), 'rund', 'aria-label="Rezept verschicken"')}${k('kopieren', id, z('kopie'), 'rund', 'aria-label="Rezept kopieren" title="Rezept kopieren"')}${k('bearbeiten', id, z('stift'), 'rund', 'aria-label="Rezept bearbeiten"')}</div></div>
  <article class="rezept"><div class="oben-sp"><div class="gross">${bildVon(r)}<div class="aufbild"><label class="rund" title="Vorhandenes Bild auswählen">${z('galerie')}<input type="file" id="foto-wahl" accept="image/*" data-id="${esc(id)}" aria-label="Vorhandenes Bild auswählen"></label>${r.foto ? k('foto-weg', id, z('muell'), 'rund', 'aria-label="Foto entfernen"') : ''}<label class="rund" title="Foto machen">${z('kamera')}<input type="file" id="foto" accept="image/*" capture="environment" data-id="${esc(id)}" aria-label="Foto vom Gericht machen"></label></div></div><div class="kopfinfo"><h2>${esc(r.titel)}</h2>${meta(r)}
  ${r.geprueft ? `${status(r)}${r.fuer.length ? `<div class="meta">${koepfe(r)}${k('pruefen', id, 'Ändern', 'link', 'aria-label="Angaben ändern"')}</div>` : k('pruefen', id, 'Wer mag es?', 'link')}`
    : `${status(r)}${k('pruefen', id, z('ok') + 'Gekocht und geprüft', 'knopf')}`}${artKacheln(r)}
  </div></div>
  <div class="zwei-sp"><section><h2>Zutaten</h2>
  <div class="portion"><span>Für wie viele?</span><div>${k('weniger', id, z('minus'), 'rund', `aria-label="Eine Person weniger" ${n <= 1 ? 'disabled style="opacity:.35"' : ''}`)}<b>${n}</b>${k('mehr', id, z('plus'), 'rund', 'aria-label="Eine Person mehr"')}</div>
  <div class="schnell${haus().personen.length > 4 ? ' sechs' : ''}">${Array.from({length:Math.max(4, haus().personen.length)}, (_, i) => i + 1).map(x => k('fuer-n', id + '|' + x, x, '', `${gedrueckt(n === x)} aria-label="Für ${x} ${x === 1 ? 'Person' : 'Personen'}"`)).join('')}</div></div>
  ${gruppen(r.zutaten).map(([t, l]) => `${t ? `<h3 class="zgruppe">${esc(t)}</h3>` : ''}<ul class="zut">${l.map(x => { const g = faktorVon(x, f); return `<li>${wareBild(x.name, x.kat)}<b>${esc(menge(x.menge, x.einheit, g))}</b><span>${esc(nameVon(x, x.menge, g))}</span></li>`; }).join('')}</ul>`).join('')}
  <div style="margin-top:16px">${k('einkaufen', id, z('wagen') + 'Fehlt etwas?', 'knopf breit')}</div><div style="margin-top:8px">${k('einplanen', id, z('kalender') + 'In den Wochenplan', 'knopf zwei breit')}</div></section>
  <section><div class="zeile"><h2>So geht’s</h2>${k('timer-eigen', id, 'Eigener Timer', 'link')}</div>${f !== 1 ? `<p class="hinweis" style="margin-top:8px">Mengen sind umgerechnet. Die Garzeit kann abweichen.</p>` : ''}
  <ol class="schritte">${r.schritte.map((s, i) => `<li>${k('schritt', i, `<i>${fertig.includes(i) ? z('ok') : i + 1}</i><span>${schrittText(s, r.zutaten, f)}</span>`, '', gedrueckt(fertig.includes(i)))}${dauern(s).map(([sek, t]) => k('timer', sek + '|' + i, z('uhr') + t, 'chip timerknopf', `aria-label="Timer ${t} starten"`)).join('')}</li>`).join('')}</ol>
  ${r.notiz ? `<p class="notiz" style="margin-top:14px">${esc(r.notiz)}</p>` : ''}${quelleZeigen(r.quelle)}</section></div></article>`;
}

/* ---------- Einkauf ---------- */
const waren = () => Object.entries(daten.waren).map(([id, w]) => ({mengen:[], laeden:[], ...w, id})).sort((a, b) => abc(a.name, b.name));
// Ein Laden, den es in den Einstellungen nicht mehr gibt, zählt nicht. Sonst fände man die Sache bei keinem Laden.
const imLaden = w => !ui.laden || w.laeden.includes(ui.laden) || !w.laeden.some(l => haus().laeden.includes(l));
// anzahl und notiz (Größe) sind die übliche Menge und bleiben immer. diesmal und extra gelten nur für diesen Einkauf.
const LEER = {diesmal:0, extra:'', mengen:[]}, stueck = w => w.diesmal || w.anzahl || 0;
const nurDiesmal = (w, n) => n === (w.anzahl || 1) ? 0 : n;
// Küchenmaße wie EL oder Prise kauft niemand, sie kommen nicht in den Wagen
const KAUFBAR = /^(|g|kg|ml|l|liter|stück|bund|dosen?|packung(en)?|gl[aä]s(er)?|becher|flaschen?|tüten?|beutel|k[oö]pfe?|knollen?)$/i;
const kaufMenge = m => KAUFBAR.test(m.einheit || '') ? m : {...m, menge:null, einheit:''};
const uebliche = w => [w.anzahl ? w.anzahl + '×' : '', w.notiz].filter(Boolean).join(' ');
// Mit Anzahl für Nachrichten, ohne für die Liste in der App, dort steht sie im Knopf
function warenMenge(w, ohne) {
  const s = {}; if (!w.anzahl && !w.notiz) w.mengen.map(kaufMenge).forEach(m => { if (m.menge) s[m.einheit || ''] = (s[m.einheit || ''] || 0) + m.menge; });
  const bedarf = Object.entries(s).map(([e, n]) => menge(n, e)).join(' + '), vorn = [!ohne && stueck(w) ? stueck(w) + '×' : '', w.notiz].filter(Boolean).join(' ');
  return [vorn, w.extra, bedarf && 'gebraucht: ' + bedarf].filter(Boolean).join(' + ');
}
const wareSicht = w => fotoAdresse(w.foto) ? `<img class="wfoto" src="${fotoAdresse(w.foto)}" data-name="${esc(w.name)}" data-kat="${esc(w.kat)}" alt="">` : wareBild(w.name, w.kat);
function einkaufOben() {
  const l = haus().laeden;
  return `<div class="umschalt">${k('korb','wagen',z('wagen') + 'Einkaufswagen','chip',gedrueckt(ui.korb === 'wagen'))}${k('korb','regal',z('plus') + 'Auswählen','chip',gedrueckt(ui.korb === 'regal'))}</div>
  ${ui.korb === 'wagen' ? `<div class="fach"><div class="chips">${k('laden','','Alle','chip',gedrueckt(!ui.laden))}${l.map(x => k('laden', x, esc(x), 'chip', gedrueckt(ui.laden === x))).join('')}${k('eilig','',z('eile') + 'Nur Eiliges','chip',gedrueckt(ui.eilig))}</div></div>`
    : `<div class="suche" style="margin-top:10px"><input id="warensuche" type="search" placeholder="Sache suchen" aria-label="Sache suchen" value="${esc(ui.warensuche)}">${k('ware-neu','',z('plus') + 'Neu','knopf')}</div>`}`;
}
const zeileKorb = w => {
  const unten = [warenMenge(w, true), ui.laden ? '' : w.laeden.join(', ')].filter(Boolean).join(' · ');
  return `<li class="${w.erledigt ? 'fertig' : ''}">${k('haken', w.id, `<span class="kreis">${w.erledigt ? z('ok') : ''}</span>${wareSicht(w)}<span><b>${esc(w.name)}</b>${unten ? `<small>${esc(unten)}</small>` : ''}</span>`, 'nimm', gedrueckt(w.erledigt))}${fotoAdresse(w.foto) ? k('foto-gross', w.id, '', 'fotoknopf', `aria-label="Foto von ${esc(w.name)} groß zeigen"`) : ''}${k('anzahl', w.id, (stueck(w) || 1) + '×', 'anzahl' + (stueck(w) ? '' : ' leise'), `aria-label="Anzahl von ${esc(w.name)}: ${stueck(w) || 1}"`)}${w.erledigt ? '<span></span>' : k('dringend', w.id, z('eile'), 'rund blitz', `${gedrueckt(w.dringend)} aria-label="${esc(w.name)} ist eilig"`)}${k('ware', w.id, z('stift'), 'rund leise', `aria-label="${esc(w.name)} ändern"`)}</li>`;
};
function einkaufListe() {
  const alle = waren();
  if (!alle.length && !bereit) return `<p class="leer">${esc(hinweis || 'Die Einkaufsliste wird geladen …')}</p>`;
  if (ui.korb === 'regal') return regal(alle);
  const wagen = alle.filter(w => w.imWagen), offen = wagen.filter(w => !w.erledigt), hier = offen.filter(imLaden);
  const sicht = hier.filter(w => !ui.eilig || w.dringend), eil = sicht.filter(w => w.dringend), rest = sicht.filter(w => !w.dringend), fertig = wagen.filter(w => w.erledigt);
  const versteckt = offen.length - sicht.length;
  return `<div class="zeile"><h2>${sicht.length ? `Noch ${sicht.length} ${sicht.length === 1 ? 'Sache' : 'Sachen'}${ui.laden ? ' bei ' + esc(ui.laden) : ''}` : wagen.length && !offen.length ? 'Alles eingekauft' : 'Hier ist gerade nichts zu holen'}</h2></div><div class="paar" style="margin-top:12px">${k('schicken', '', z('senden') + 'Verschicken', 'knopf zwei', sicht.length ? '' : 'disabled')}<label class="knopf zwei dateiwahl">${z('hochladen')}Liste holen<input type="file" id="liste" accept=".html,.htm,.json,text/html,application/json"></label></div>
  ${versteckt ? `<p class="hinweis" style="margin-top:6px">${versteckt} weitere ausgeblendet</p>` : ''}
  ${!wagen.length ? `<div class="leer"><p>Der Einkaufswagen ist leer.</p><p style="margin-top:14px">${k('korb','regal','Sachen auswählen','knopf')}</p></div>` : ''}
  ${eil.length ? `<section class="gruppe"><h3>Eilig</h3><ul class="korb">${eil.map(zeileKorb).join('')}</ul></section>` : ''}
  ${rest.length ? `<section class="gruppe">${eil.length ? '<h3>Hat noch Zeit</h3>' : ''}<ul class="korb">${rest.map(zeileKorb).join('')}</ul></section>` : ''}
  ${fertig.length ? `<section class="gruppe"><div class="zeile"><h3>Schon eingepackt</h3>${k('abschliessen','','Wegräumen','link')}</div><ul class="korb">${fertig.map(zeileKorb).join('')}</ul></section>` : ''}`;
}
function regal(alle) {
  const s = klein(ui.warensuche), da = alle.filter(w => klein(w.name).includes(s));
  const g = RUBRIKEN.map(([id, name]) => [id, name, da.filter(w => (RUBRIKEN.some(r => r[0] === w.kat) ? w.kat : 'sonst') === id)]).filter(x => x[2].length || !s && !ui.aendern && bereit);
  return `<div class="zeile"><h2>${ui.aendern ? 'Was wollt ihr ändern?' : 'Was braucht ihr?'}</h2>${k('aendern','',ui.aendern ? 'Fertig' : 'Ändern','link')}</div>${ui.aendern ? '<p class="hinweis">Sache antippen und eintragen, wie viel ihr normalerweise kauft.</p>' : ''}
  ${g.map(([id, name, l]) => { const n = l.filter(w => w.imWagen).length; return `<details data-rubrik="${id}" ${s || ui.auf.includes(id) ? 'open' : ''}><summary>${svg48(WARE[KATBILD[id]])}<span>${name}</span>${n ? `<span class="zahl">${n}</span>` : ''}<span class="pfeil">${z('runter')}</span></summary>
  ${l.length ? '' : `<p class="leererubrik"><span class="hinweis">Hier ist noch nichts.</span>${k('ware-neu-in', id, z('plus') + 'Neu', 'knopf zwei')}</p>`}<div class="kacheln">${l.map(w => `<div class="warebox">${k(ui.aendern ? 'ware' : 'rein', w.id, `${wareSicht(w)}<span>${esc(w.name)}${(m => m ? `<small>${esc(m)}</small>` : '')(w.imWagen && !ui.aendern ? [stueck(w) ? stueck(w) + '×' : '', w.notiz].filter(Boolean).join(' ') : uebliche(w))}</span>${ui.aendern ? `<span class="hak">${z('stift')}</span>` : w.imWagen ? `<span class="hak">${z('ok')}</span>` : ''}`, 'kachel ware', ui.aendern ? '' : gedrueckt(w.imWagen))}${w.imWagen && !ui.aendern ? k('dringend', w.id, z('eile'), 'rund blitz', `${gedrueckt(w.dringend)} aria-label="${esc(w.name)} ist eilig"`) : ''}</div>`).join('')}</div></details>`; }).join('')}
  ${s && !da.some(w => klein(w.name) === s) ? `<p class="leer">${k('ware-neu', ui.warensuche.trim(), z('plus') + `„${esc(ui.warensuche.trim())}“ neu anlegen`, 'knopf')}</p>` : ''}`;
}

/* ---------- Rezept bearbeiten ---------- */
// Stück wird leer gespeichert, im Rezept steht dann „3 Eier“.
const einheitRein = e => /^stück$/i.test((e || '').trim()) ? '' : (e || '').trim();
// Einheiten zur Auswahl. Selbst eingetippte aus euren Rezepten kommen von allein dazu.
const EINHEITEN = [['g','Gramm (g)'],['kg','Kilo (kg)'],['ml','Milliliter (ml)'],['l','Liter (l)'],['TL','TL'],['gehäufter TL','gehäufter TL'],['EL','EL'],['gehäufter EL','gehäufter EL'],['','Stück'],['Prise','Prise'],['Bund','Bund'],['Dose','Dose'],['Packung','Packung']];
function einheitFeld(x, i) {
  if (x.frei) return `<div class="frei"><input id="e-ze${i}" data-f="zutaten.${i}.einheit" value="${esc(x.einheit)}" placeholder="Einheit" aria-label="Eigene Einheit">${k('e-liste', i, z('runter'), 'rund', 'aria-label="Zurück zur Auswahl"')}</div>`;
  const eigene = [...new Set([...rezepte(), entwurf].flatMap(r => nurZutaten(r.zutaten).filter(y => !y.frei).map(y => y.einheit || '')))].filter(e => !EINHEITEN.some(y => y[0] === e) && !/^stück$/i.test(e) && (e !== 'etwas' || x.einheit === e)).sort((a, b) => a.localeCompare(b, 'de'));
  return `<select id="e-ze${i}" data-f="zutaten.${i}.einheit" aria-label="Einheit">${[...EINHEITEN, ...eigene.map(e => [e, e])].map(([v, n]) => `<option value="${esc(v)}" ${(x.einheit || '') === v ? 'selected' : ''}>${esc(n)}</option>`).join('')}<option value="*">Andere eintippen …</option></select>`;
}
// Im Entwurf ist eine Überschrift eine eigene Zeile {kopf:'Für den Teig'}, gespeichert steht sie als gruppe bei jeder Zutat.
const istKopf = x => x.kopf !== undefined, nurZutaten = l => l.filter(x => !istKopf(x));
const leererEntwurf = () => ({id:null, titel:'', zeit:'30', portionen:'4', geraete:[], quelle:'', notiz:'', zutaten:[{name:'',menge:'',einheit:'g',kat:'sonst',vorrat:false}], schritte:['']});
let kopie = null; // {id, von}: gerade angelegt und noch nicht gespeichert. „Abbrechen“ nimmt sie wieder weg.
function bearbeitenStart(id) {
  kopie = null;
  const {foto, fuer, geprueft, favorit, bild, ...r} = daten.rezepte[id] || {}; for (const a of ARTEN) delete r[a];
  entwurf = r.titel ? {...leererEntwurf(), ...klon(r), id} : leererEntwurf();
  // Gleiche Form wie nach dem Tippen, sonst gilt ein zurückgestellter Wert als Änderung
  entwurf.zeit = String(entwurf.zeit); entwurf.portionen = String(entwurf.portionen); entwurf.geraete = Object.keys(GERAET).filter(g => entwurf.geraete.includes(g));
  entwurf.zutaten = gruppen(entwurf.zutaten).flatMap(([t, l], i) => [...(t || i ? [{kopf:t}] : []), ...l.map(({gruppe, ...x}) => ({...x, vorrat:!!x.vorrat, einheit:einheitRein(x.einheit), menge: x.menge ? mengeFeld(+x.menge) : ''}))]);
  urstand = JSON.stringify(entwurf);
}
// Felder zeigen immer den ganzen Text. Die Höhe des Rahmens steht beim Messen fest, sonst springt die Seite.
function wachsen(t) {
  const e = t.parentElement; e.style.minHeight = e.offsetHeight + 'px';
  t.style.height = 'auto'; t.style.height = t.scrollHeight + t.offsetHeight - t.clientHeight + 'px'; t.scrollTop = 0;
  e.style.minHeight = '';
}
const alleWachsen = () => document.querySelectorAll('#inhalt textarea').forEach(wachsen);
// Einzeilig gedacht, bricht aber um, wenn der Text länger wird
const zeilenfeld = (id, wert, mehr = '') => `<textarea class="eine" rows="1" id="${id}" enterkeyhint="done" ${mehr}>${esc(wert)}</textarea>`;
const langfeld = (f, name, wert) => `<label><span>${name}</span>${zeilenfeld('e-' + f, wert, `data-f="${f}"`)}</label>`;
function bearbeitenGehen(id) {
  if (angefangen() && (entwurf.id || '') !== id || angefangen() && !id) return oeffnen('Noch nicht gespeichert', `<p>${esc(entwurfName())} ist angefangen, aber noch nicht gespeichert.</p>`, k('entwurf-neu', id, 'Verwerfen', 'knopf zwei') + k('entwurf-auf', '', 'Weiterschreiben', 'knopf'));
  if (angefangen()) melden('Eure angefangene Änderung ist noch da.'); else bearbeitenStart(id);
  herkunft = ort(); location.hash = 'bearbeiten';
}
// Das Formular soll nicht im Verlauf stehen bleiben, sonst führt die Zurück-Taste nach dem Speichern dorthin.
let herkunft = '';
const verlassen = ziel => { if (herkunft === ziel) history.back(); else location.replace('#' + ziel); };
// Die Kopie ist sofort gespeichert und öffnet sich zum Umbenennen. Das Original bleibt, wie es ist.
function kopieren(id) {
  const r = daten.rezepte[id]; if (!r) return;
  if (angefangen()) return oeffnen('Noch nicht gespeichert', `<p>${esc(entwurfName())} ist angefangen, aber noch nicht gespeichert.</p>`, k('kopie-neu', id, 'Verwerfen und kopieren', 'knopf zwei') + k('entwurf-auf', '', 'Weiterschreiben', 'knopf'));
  const {neu, favorit, ...rein} = klon(r), titel = kopieTitel(r.titel), neueId = freieRezeptId(titel);
  if (!speichern('rezepte', neueId, {...rein, titel, geprueft:false, beispiel:false, fuer:[]})) return;
  bearbeitenStart(neueId); kopie = {id:neueId, von:id, stand:JSON.stringify(daten.rezepte[neueId])}; herkunft = ort(); location.hash = 'bearbeiten'; melden('Das ist die Kopie. Gebt ihr einen eigenen Namen.');
  addEventListener('hashchange', () => $('#e-titel')?.select(), {once:true});
}
// Verlassen ohne „Speichern“: Die frische Kopie geht wieder weg, außer an ihr wurde schon etwas gespeichert (Foto, geprüft)
function kopieLoeschen() {
  const x = kopie, r = x && daten.rezepte[x.id]; kopie = null;
  if (!r || JSON.stringify(r) !== x.stand) return;
  const alt = klon(r); if (speichern('rezepte', x.id, null)) return () => speichern('rezepte', x.id, alt) && (kopie = x);
}
function kopieWeg() {
  const {id, von} = kopie, r = klon(daten.rezepte[id]), alt = angefangen() && [entwurf, urstand]; if (!speichern('rezepte', id, null)) return 1;
  entwurf = kopie = null; entwurfMerken(); verlassen('rezept-' + von);
  melden('Kopie verworfen.', 'Rückgängig', () => { speichern('rezepte', id, r); if (alt && !entwurf) { [entwurf, urstand] = alt; entwurfMerken(); } location.hash = alt ? 'bearbeiten' : 'rezept-' + id; });
  return 1;
}
const kopieTitel = titel => { const t = titel.replace(/ \(\d+\)$/, ''); let n = 2; while (nameVergeben(`${t} (${n})`)) n++; return `${t} (${n})`; };
const nameVergeben = (titel, id) => { const g = s => klein(s).replace(/\s+/g, ' '); return !!g(titel) && rezepte().some(x => x.id !== id && g(x.titel) === g(titel)); };
const DOPPELT = 'Ein Rezept mit diesem Namen habt ihr schon.';
function entwurfWeg() {
  const alt = [entwurf, urstand], war = angefangen(), zurueck = kopieLoeschen(); entwurf = null; entwurfMerken();
  if (war) melden('Verworfen.', 'Rückgängig', () => { zurueck?.(); [entwurf, urstand] = alt; entwurfMerken(); location.hash = 'bearbeiten'; });
}
// Zutat, Überschrift oder Schritt löschen. Leere Zeilen gehen ohne Meldung weg (was ist dann leer).
function zeileWeg(art, i, was) {
  const e = entwurf, [x] = e[art].splice(i, 1);
  if (was) melden(`${was} gelöscht.`, 'Rückgängig', () => { if (entwurf === e) { e[art].splice(i, 0, x); entwurfMerken(); } });
}
const feld = (f, name, wert, mehr = '') => `<label><span>${name}</span><input id="e-${f}" data-f="${f}" value="${esc(wert)}" ${mehr}></label>`;
function bearbeitenSeite() {
  const e = entwurf;
  return `<div class="form"><div class="zeile"><h2>${e.id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h2>${k('e-abbruch','','Abbrechen','link')}</div>
  ${e.id ? '' : `<label class="knopf zwei breit dateiwahl">${z('hochladen')}Rezept aus Datei holen<input type="file" id="rezept-datei" accept=".html,.htm,.json,text/html,application/json"></label>`}
  <div>${langfeld('titel','Wie heißt das Gericht?',e.titel)}<p id="e-doppelt" class="doppelt" role="status">${nameVergeben(e.titel, e.id) ? DOPPELT : ''}</p></div>
  <div class="paar">${feld('zeit','Minuten',e.zeit,'inputmode="numeric"')}${feld('portionen','Für wie viele Personen?',e.portionen,'inputmode="numeric"')}</div>
  <div><span class="lab">Welche Geräte braucht ihr?</span><div class="kacheln drei">${Object.entries(GERAET).map(([id, g]) => k('e-geraet', id, svg48(g.bild) + g.name, 'kachel', gedrueckt(e.geraete.includes(id)))).join('')}</div></div>
  <div><h3>Zutaten</h3>${e.zutaten.map((x, i) => istKopf(x) ? `${i ? zutatDazu(i) : ''}<div class="zedit kopfzeile">${zeilenfeld('e-zk-' + i, x.kopf, `data-f="zutaten.${i}.kopf" placeholder="zum Beispiel Für den Teig" aria-label="Überschrift"`)}<div>${i ? k('e-kopf-hoch', i, z('hoch'), 'rund', 'aria-label="Überschrift nach oben"') : ''}${k('e-zut-weg', i, z('muell'), 'rund', 'aria-label="Überschrift löschen"')}</div></div>` : `<div class="zedit">${zeilenfeld('e-zn' + i, x.name, `data-f="zutaten.${i}.name" placeholder="Zutat" aria-label="Zutat"`)}${k('e-zut-weg', i, z('muell'), 'rund', 'aria-label="Zutat löschen"')}
   <div class="reihe"><input id="e-zm${i}" data-f="zutaten.${i}.menge" value="${esc(x.menge)}" placeholder="Menge" aria-label="Menge" inputmode="decimal">${einheitFeld(x, i)}<select id="e-zk${i}" data-f="zutaten.${i}.kat" aria-label="Rubrik">${RUBRIKEN.map(([id, n]) => `<option value="${id}" ${x.kat === id ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <label class="haken"><input type="checkbox" id="e-zv${i}" data-f="zutaten.${i}.vorrat" ${x.vorrat ? 'checked' : ''}><span>Haben wir meistens zu Hause</span></label></div>`).join('')}
   <div class="zeile" style="margin-top:10px">${k('e-zut-neu', e.zutaten.length, z('plus') + 'Zutat dazu', 'knopf zwei')}${k('e-kopf-neu', '', 'Überschrift dazu', 'link')}</div></div>
  <div><h3>Schritte</h3><p class="hinweis" style="margin-top:6px">[Milch] zeigt die ganze Menge, [Milch 100] nur einen Teil.</p>
   ${e.schritte.map((s, i) => `<div class="zedit"><textarea id="e-s${i}" data-f="schritte.${i}" aria-label="Schritt ${i + 1}" placeholder="Schritt ${i + 1}">${esc(s)}</textarea><div>${i ? k('e-s-hoch', i, z('hoch'), 'rund', 'aria-label="Schritt nach oben"') : ''}${k('e-s-weg', i, z('muell'), 'rund', 'aria-label="Schritt löschen"')}</div>
   <details class="klein"><summary>Zutat mit Menge einfügen</summary><div class="chips">${markenChips(i)}</div></details></div>`).join('')}
   <p style="margin-top:10px">${k('e-s-neu','',z('plus') + 'Schritt dazu','knopf zwei')}</p></div>
  <label><span>Tipp oder Notiz</span><textarea id="e-notiz" data-f="notiz">${esc(e.notiz)}</textarea></label>
  ${langfeld('quelle','Woher ist das Rezept? (Link oder Name)',e.quelle)}
  <div class="zeile">${k('e-sichern','',z('ok') + 'Rezept speichern','knopf')}${e.id ? k('e-loeschen', e.id, 'Rezept löschen', 'link') : ''}</div></div>`;
}
// Kommt eine Zutat zweimal vor, steht beim zweiten Mal die Menge mit in der Klammer: [Zucker 50 g]
function markenChips(i) {
  const schon = new Set();
  return nurZutaten(entwurf.zutaten).filter(x => x.name.trim()).map(x => {
    const n = x.name.trim(), zwei = schon.has(klein(n)), v = zwei && zahlLesen(x.menge) ? `${n} ${zahl(zahlLesen(x.menge))}${/^(kg|g|ml|l|TL|EL)$/.test(x.einheit) ? ' ' + x.einheit : ''}` : n;
    schon.add(klein(n)); return k('e-marke', i + '|' + v, esc(v), 'chip');
  }).join('');
}
const zutatDazu = i => `<p style="margin-top:10px">${k('e-zut-neu', i, z('plus') + 'Zutat dazu', 'knopf zwei')}</p>`;
const freieRezeptId = titel => { const x = kennung(titel); let n = x, i = 2; while (daten.rezepte[n]) n = x + '-' + i++; return n; };
let schreibt = false;
async function entwurfSichern(trotzdem) {
  if (schreibt) return;
  const e = klon(entwurf), id = e.id || freieRezeptId(e.titel);
  e.titel = e.titel.trim();
  if (!e.titel) return melden('Das Rezept braucht noch einen Namen.');
  // Wer schon zwei gleiche Namen hat, darf sie weiter bearbeiten
  if (e.titel !== daten.rezepte[id]?.titel && nameVergeben(e.titel, e.id)) { $('#e-titel')?.focus(); return melden(DOPPELT + ' Bitte einen anderen wählen.'); }
  e.zeit = Math.round(zahlLesen(e.zeit)); e.portionen = Math.round(zahlLesen(e.portionen));
  if (!e.zeit || !e.portionen) return melden('Bitte Minuten und Personen als Zahl eintragen.');
  const ohne = e.zutaten.findIndex(x => !istKopf(x) && !x.name.trim() && String(x.menge ?? '').trim());
  if (ohne >= 0) { $('#e-zn' + ohne)?.focus(); return melden('Bei einer Zutat fehlt noch der Name.'); }
  let gruppe = '';
  e.zutaten = e.zutaten.flatMap(({frei, ...x}) => {
    if (istKopf(x)) { gruppe = x.kopf.trim().slice(0, 80); return []; }
    return x.name.trim() ? [{...x, name:x.name.trim(), einheit:einheitRein(x.einheit), menge:zahlLesen(x.menge), ...(gruppe ? {gruppe} : {})}] : [];
  });
  const falsch = e.zutaten.find(x => Number.isNaN(x.menge));
  if (falsch) return melden(`Die Menge bei „${falsch.name}“ ist keine einzelne Zahl.`);
  e.schritte = e.schritte.map(s => s.trim()).filter(Boolean);
  for (const [i, s] of e.schritte.entries()) for (const m of s.matchAll(KLAMMER))
    if (!trotzdem && !marke(m[1], e.zutaten)) return melden(`In Schritt ${i + 1} steht [${m[1]}]. Das fehlt bei den Zutaten.`, 'Trotzdem speichern', () => { if (entwurf) entwurfSichern(true); });
  // Foto, Stern und Geprüft können sich inzwischen geändert haben, es zählt der jetzige Stand
  Object.assign(e, {geprueft:false, fuer:[]}, nurFelder(daten.rezepte[id] || {}, ['geprueft','fuer','favorit',...ARTEN,'foto','beispiel']));
  delete e.id; delete e.neu;
  // Erst wenn es wirklich gespeichert ist, darf der getippte Text weg
  schreibt = true;
  try {
    if (!speichern('rezepte', id, e)) return;
    if (!await ketten['rezepte/' + id]) return melden('Das konnte nicht gespeichert werden. Euer Text steht noch hier.' + (platte ? ' Ist der Speicher vom Handy voll?' : ''));
  } finally { schreibt = false; }
  entwurf = null; kopie = null; entwurfMerken(); delete portionen[id]; delete erledigt[id]; verlassen('rezept-' + id); melden('Gespeichert.');
}

/* ---------- Fenster ---------- */
const MELDUNG = $('#meldung');
const blatt = $('#blatt');
const oeffnen = (titel, inhalt, fuss) => {
  document.body.append(MELDUNG); // sonst verschwindet sie mit dem alten Inhalt des Fensters
  blattNeu = false; blatt.innerHTML = `<div class="bl"><div class="zeile" style="flex-wrap:nowrap"><h2 id="blatt-titel">${titel}</h2>${k('zu','',z('zu'),'rund','aria-label="Schließen"')}</div>${inhalt}<div class="fuss">${fuss}</div></div>`;
  if (!blatt.open) blatt.showModal(); blatt.scrollTop = 0;
};
let bl = {};
// Daneben getippt oder „Zurück“ am Handy: Was schon eingetragen ist, geht nicht ohne Nachfrage verloren
let blattNeu = false;
const blattFragen = () => blattNeu && (melden('Noch nicht gespeichert.', 'Verwerfen', () => blatt.close()), true);
blatt.addEventListener('input', e => { if (!e.target.matches('.pin,[type=search],[type=file]')) blattNeu = true; });
blatt.addEventListener('click', e => { if (e.target.closest('[data-a="bl-wahl"],[data-a="w-n"],[data-a="w-foto-weg"],[data-a="pl-wer"],[data-a="bl-n"]')) blattNeu = true; });
blatt.addEventListener('cancel', e => { if (e.target === blatt && blattFragen()) e.preventDefault(); });
const chipWahl = (name, werte) => `<div class="chips">${werte.map(([v, t]) => k('bl-wahl', name + '|' + v, t, 'chip', gedrueckt(bl[name].includes(v)))).join('')}</div>`;

function pruefenFenster(id) {
  const r = daten.rezepte[id]; bl = {id, fuer:[...(r.fuer || [])]};
  oeffnen(r.geprueft ? 'Angaben ändern' : 'Rezept prüfen', `<div><span class="lab">Wer mag es?</span><div class="kacheln">${haus().personen.map(p => k('bl-wahl', 'fuer|' + p.id, kopf(p.id) + esc(p.name), 'kachel', gedrueckt(bl.fuer.includes(p.id)))).join('')}</div></div>
  <label><span>Wie viele Minuten hat es gedauert?</span><input id="p-zeit" inputmode="numeric" value="${esc(r.zeit)}"></label>
  <label><span>Für wie viele Personen reichen die Mengen im Rezept?</span><input id="p-port" inputmode="numeric" value="${esc(r.portionen)}"></label>
  ${r.geprueft ? `<div>${k('p-zurueck', id, 'Doch noch nicht geprüft', 'link')}</div>` : ''}`, k('p-sichern', id, z('ok') + (r.geprueft ? 'Speichern' : 'Als geprüft speichern'), 'knopf'));
}
// Stücke, Dosen, Gläser und Ähnliches kauft man nur ganz
const kaufen = (n, einheit) => KAUFBAR.test(einheit || '') && !/^(g|ml|liter)$/i.test(einheit) ? Math.ceil(n - .01) : rund(n, einheit);
const wareNamens = name => waren().find(w => klein(w.name) === klein(name));
// teile: [{r, f}] = Rezepte mit ihrem Faktor. Gleiche Zutaten werden zusammengezählt.
// Im Plan hat jedes Gericht ein key. Was dafür schon gekauft ist, zählt nicht noch einmal mit.
function sammeln(teile, q) {
  const m = new Map(), noch = new Map();
  for (const {r, key} of teile) for (const x of r.zutaten) if (!key || !gekauft(x.name, q).includes(key)) noch.set(klein(x.name), true);
  for (const {r, f, key} of teile) for (const x of r.zutaten) {
    const offen = noch.has(klein(x.name)); if (offen && key && gekauft(x.name, q).includes(key)) continue;
    const [anz, e] = kleinMass(x.menge || 0, x.einheit || ''), p = m.get(klein(x.name)) || {name:x.name, kat:x.kat || 'sonst', vorrat:true, mengen:{}, essen:[], geholt:!offen};
    if (key && !p.essen.includes(key)) p.essen.push(key);
    p.vorrat &&= !!x.vorrat;
    p.mengen[e] = anz ? (p.mengen[e] || 0) + anz * faktorVon(x, f) : p.mengen[e] || null;
    m.set(klein(x.name), p);
  }
  return [...m.values()].map(p => ({...p, mengen:Object.entries(p.mengen).map(([einheit, n]) => ({menge:n ? kaufen(n, einheit) : null, einheit}))}));
}
// Gerichte aus dem Plan q, für die eine Sache schon eingepackt oder weggeräumt ist
const geholtMit = w => { const l = (w.geholt || []).map(g => ({...g})); for (const m of w.mengen || []) if (m.essen?.length) { const g = l.find(x => x.q === m.q); if (g) g.essen = [...new Set([...g.essen, ...m.essen])]; else l.push({q:m.q, essen:m.essen}); } return l.slice(-3); };
const gekauft = (name, q) => { const w = q && wareNamens(name); return w ? (w.erledigt ? geholtMit(w) : w.geholt || []).find(g => g.q === q)?.essen || [] : []; };
const gehoert = (m, q, von) => m.q ? m.q === q : m.von === von;
function kaufFenster(unter, posten, q, von) {
  bl = {posten, q, von};
  const schonDa = p => { if (p.geholt) return true; const w = wareNamens(p.name); return w && w.erledigt && w.mengen.some(m => gehoert(m, q, von) && !m.essen); };
  // Was aus diesem Rezept oder Plan schon im Wagen liegt, bleibt angehakt. Sonst flöge es beim zweiten Mal wieder heraus.
  const liegtDa = p => { const w = wareNamens(p.name); return w && w.imWagen && !w.erledigt && w.mengen.some(m => gehoert(m, q, von)); };
  oeffnen('Was fehlt euch?', `<p class="hinweis">${unter} Hakt an, was ihr braucht. Rechts steht, was das Rezept braucht. In den Wagen kommt eure übliche Menge.</p>
  <div class="wahl">${posten.map((p, i) => `<label><input type="checkbox" id="k-${i}" value="${i}" ${liegtDa(p) || !p.vorrat && !schonDa(p) ? 'checked' : ''}>${wareBild(p.name, p.kat)}<span>${esc(p.name)}${p.geholt ? '<small>schon gekauft</small>' : ''}</span><span>${esc(p.mengen.map(m => menge(m.menge, m.einheit)).filter(Boolean).join(' + '))}</span></label>`).join('')}</div>
  <label class="haken"><input type="checkbox" id="k-eil"><span>Das ist eilig</span></label>`, k('k-rein', '', z('wagen') + 'In den Einkaufswagen', 'knopf'));
}
function einkaufenFenster(id) {
  const r = rezepte().find(x => x.id === id), n = zielPortionen(r);
  kaufFenster(`Für ${n} ${n === 1 ? 'Person' : 'Personen'}.`, sammeln([{r, f:n / r.portionen}]), 'r:' + id, r.titel);
}
// Nimmt heraus, was nur wegen dieses Plans oder Rezepts im Wagen liegt. Gibt zurück, was sich geändert hat, für „Rückgängig“.
function planAusWagen(q, behalten = new Set(), von) {
  const alt = waren().filter(w => w.imWagen && !w.erledigt && !behalten.has(klein(w.name)) && w.mengen.some(m => gehoert(m, q, von)));
  for (const w of alt) { const mengen = w.mengen.filter(m => !gehoert(m, q, von)); speichern('waren', w.id, {mengen, imWagen:!!(mengen.length || w.selbst || w.diesmal || w.extra)}, true); }
  return alt;
}
// Ein Gericht ist aus dem Plan: Was die übrigen nicht brauchen, kommt aus dem Wagen. Beim Rest stimmt danach die Menge wieder.
function planNachziehen() {
  const q = planWoche(), noch = new Map(sammeln(offenePlanung(), q).filter(p => !p.geholt).map(p => [klein(p.name), p]));
  const bleibt = waren().filter(w => w.imWagen && !w.erledigt && noch.has(klein(w.name)) && w.mengen.some(m => m.q === q)), weg = planAusWagen(q, new Set(noch.keys()));
  for (const w of bleibt) speichern('waren', w.id, {mengen:[...w.mengen.filter(m => m.q !== q), ...planMengen(noch.get(klein(w.name)), q, 'Wochenplan')]}, true);
  return [...weg, ...bleibt];
}
const planMengen = (p, q, von) => p.mengen.map(m => ({...kaufMenge(m), von, q, ...(p.essen.length ? {essen:p.essen} : {})}));
function einkaufenTun() {
  const {posten, q, von} = bl, eil = $('#k-eil').checked;
  const wahl = [...blatt.querySelectorAll('.wahl input:checked')].map(x => posten[x.value]), namen = new Set(wahl.map(p => klein(p.name)));
  // Was abgehakt wurde oder im Plan nicht mehr gebraucht wird, kommt wieder heraus
  const raus = planAusWagen(q, namen, von);
  if (!wahl.length) { if (!raus.length) return melden('Es ist noch nichts ausgewählt.'); blatt.close(); zeichnen(); return melden('Aus dem Wagen genommen.'); }
  for (const p of wahl) {
    const neu = planMengen(p, q, von), w = wareNamens(p.name);
    if (w) { const aktiv = w.imWagen && !w.erledigt;
      if (!speichern('waren', w.id, {imWagen:true, erledigt:false, ...(w.erledigt ? {geholt:geholtMit(w)} : {}), selbst:aktiv && (!!w.selbst || !w.mengen.length), dringend:eil || (aktiv && !!w.dringend), diesmal:aktiv ? w.diesmal || 0 : 0, extra:aktiv ? w.extra || '' : '', mengen:[...(aktiv ? w.mengen.filter(m => !gehoert(m, q, von)) : []), ...neu]}, true)) return;
    } else if (!speichern('waren', freieKennung(p.name), {name:p.name, kat:p.kat, laeden:[], imWagen:true, dringend:eil, erledigt:false, notiz:'', mengen:neu})) return;
  }
  blatt.close(); zeichnen(); melden(`${wahl.length} ${wahl.length === 1 ? 'Sache liegt' : 'Sachen liegen'} im Einkaufswagen.`, 'Ansehen', () => { ui.korb = 'wagen'; ui.laden = ''; ui.eilig = false; merken(); location.hash = 'einkauf'; });
}
const freieKennung = name => { const x = kennung(name); let n = x, i = 2; while (daten.waren[n]) n = x + '-' + i++; return n; };
const wareBildFeld = () => `${wareSicht(bl)}<label class="knopf zwei dateiwahl">${z('kamera')}${bl.foto ? 'Neues Foto' : 'Foto machen'}<input type="file" id="w-foto" accept="image/*" capture="environment"></label><label class="rund dateiwahl" title="Vorhandenes Bild auswählen">${z('galerie')}<input type="file" id="w-foto-wahl" accept="image/*" aria-label="Vorhandenes Bild auswählen"></label>${bl.foto ? k('w-foto-weg', '', z('muell'), 'rund', 'aria-label="Foto entfernen"') : ''}`;
function anzahlFenster(id) {
  const w = daten.waren[id], n = stueck(w) || 1;
  oeffnen('Wie viele?', `<p class="hinweis"><b>${esc(w.name)}</b>${w.notiz ? ', ' + esc(w.notiz) : ''}. Gilt nur für diesen Einkauf${w.anzahl ? `, üblich ${w.anzahl === 1 ? 'ist' : 'sind'} ${w.anzahl}` : ''}.</p><div class="zahlen">${Array.from({length:12}, (_, i) => i + 1).map(x => k('anzahl-nimm', id + '|' + x, x, '', gedrueckt(n === x))).join('')}</div>
  <label><span>Oder eine andere Zahl</span><input id="a-zahl" inputmode="numeric" maxlength="3" value="${n > 12 ? n : ''}"></label>`, k('anzahl-zahl', id, z('ok') + 'Übernehmen', 'knopf'));
}
function wareFenster(id, name = '', kat = 'sonst') {
  const w = id ? waren().find(x => x.id === id) : {name, kat, laeden:[], notiz:'', dringend:false};
  bl = {id, name:w.name, kat:w.kat, laeden:[...w.laeden], foto:w.foto || '', anzahl:w.anzahl || 0};
  const von = [...new Set((w.mengen || []).map(m => m.von).filter(Boolean))];
  oeffnen(id ? 'Sache ändern' : 'Neue Sache', `<label><span>Name</span><input id="w-name" value="${esc(w.name)}"></label>
  <div class="wbild" id="w-bild">${wareBildFeld()}</div>
  <div class="ueblich"><span class="lab">Das kauft ihr normalerweise</span><div class="portion"><span>Anzahl</span><div>${k('w-n', -1, z('minus'), 'rund', 'aria-label="Eins weniger"')}<b id="w-n">${bl.anzahl || 1}</b>${k('w-n', 1, z('plus'), 'rund', 'aria-label="Eins mehr"')}</div></div>
  <label><span>Größe oder Einheit</span><input id="w-notiz" value="${esc(w.notiz || '')}" placeholder="zum Beispiel 1 Liter, 500 g oder Packung"></label>
  ${w.imWagen && w.diesmal ? `<p class="hinweis">Diesmal im Wagen: ${w.diesmal}×</p>` : ''}</div>
  <label><span>Rubrik</span><select id="w-kat">${RUBRIKEN.map(([v, n]) => `<option value="${v}" ${v === w.kat ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div><span class="lab">Wo gibt es das?</span>${chipWahl('laeden', [...new Set([...haus().laeden, ...w.laeden])].map(l => [l, esc(l)]))}<p class="hinweis" style="margin-top:6px">Nichts gewählt heißt: egal wo.</p></div>
  ${von.length ? `<p class="hinweis">Gebraucht für: ${esc(von.join(', '))}</p>` : ''}
  ${!id || w.imWagen ? `<label class="haken"><input type="checkbox" id="w-eil" ${w.dringend ? 'checked' : ''}><span>Eilig</span></label>` : ''}
  ${id ? `<div class="zeile">${w.imWagen ? k('w-raus', id, 'Aus dem Wagen nehmen', 'link') : '<span></span>'}${k('w-loeschen', id, 'Ganz löschen', 'link')}</div>` : ''}`, (id ? '' : k('w-sichern', 'liste', 'Nur in die Liste', 'knopf zwei')) + k('w-sichern', '', z('ok') + (id ? 'Speichern' : 'In den Wagen'), 'knopf'));
}

/* ---------- Einkaufsliste verschicken ---------- */
const zuSchicken = () => waren().filter(w => w.imWagen && !w.erledigt && imLaden(w) && (!ui.eilig || w.dringend));
const listenName = () => 'Einkaufsliste' + (ui.laden ? ' ' + ui.laden : '');
const zusatz = w => [warenMenge(w), ui.laden ? '' : w.laeden.join(', ')].filter(Boolean).join(' · ');
function listenTeile() { const l = zuSchicken(), eil = l.filter(w => w.dringend), rest = l.filter(w => !w.dringend); return [['Eilig', eil], [eil.length ? 'Hat noch Zeit' : '', rest]].filter(x => x[1].length); }
const listeText = () => `*${listenName()}*\n` + listenTeile().map(([t, l]) => (t ? `\n${t}:\n` : '\n') + l.map(w => '▢ ' + w.name + (zusatz(w) ? ` (${zusatz(w)})` : '')).join('\n')).join('\n');
// Eine Datei für beides: öffnen und abhaken, oder in der App einlesen. Kommt ohne Skript aus.
async function listenFotos() {
  const f = {};
  for (const w of zuSchicken()) { const d = await fotoText(w.foto).catch(() => ''); if (d) f[w.id] = d; }
  return f;
}
const dateiKopf = titel => `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(titel)}</title><style>
body{margin:0;background:#fff;color:#17211f;font:19px/1.3 system-ui,sans-serif}h1{margin:0;padding:20px 16px;background:#12383a;color:#fff;font-size:28px}h2{font-size:20px;margin:22px 16px 8px}
label{display:flex;align-items:center;gap:14px;margin:8px 16px;padding:12px;border-radius:10px;background:#f1f4f3}input{width:28px;height:28px;flex:none;accent-color:#2c6e2f}svg{width:42px;height:42px;flex:none}img{width:84px;height:84px;object-fit:cover;border-radius:8px;flex:none}small{display:block;color:#5c6966;font-size:16px}
input:checked~span{text-decoration:line-through;opacity:.55}p{margin:24px 16px;color:#5c6966;font-size:15px}
.rezept{max-width:700px;margin:auto}.rezept>svg,.rezept>img{display:block;width:100%;height:auto;border-radius:0}.rezept li{margin:8px 16px 8px 0}</style></head><body>`;
const dateiDaten = (id, inhalt) => `<script type="application/json" id="${id}">${JSON.stringify(inhalt).replace(/</g, '\\u003c')}</scr` + `ipt></body></html>`;
function listeDatei(fotos = {}) {
  const inhalt = {app:'kochbuch', version:1, art:'einkaufsliste', waren:zuSchicken().map(w => ({...nurFelder(w, ['name','kat','laeden','dringend']), notiz:[w.notiz, w.extra].filter(Boolean).join(' + '), anzahl:stueck(w), ueblich:w.anzahl || 0, mengen:w.mengen.map(({essen, ...m}) => kaufMenge(m))}))};
  return dateiKopf(listenName()) + `<h1>${esc(listenName())}</h1>${listenTeile().map(([t, l]) => (t ? `<h2>${t}</h2>` : '') + l.map(w => `<label><input type="checkbox">${fotos[w.id] ? `<img data-i="${zuSchicken().findIndex(x => x.id === w.id)}" src="${fotos[w.id]}" alt="">` : wareBild(w.name, w.kat)}<span><b>${esc(w.name)}</b>${zusatz(w) ? `<small>${esc(zusatz(w))}</small>` : ''}</span></label>`).join('')).join('')}
<p>Zum Abhaken antippen. Im Kochbuch geht es unter Einkauf mit „Liste holen“ in den Einkaufswagen.</p>` + dateiDaten('kochbuch-liste', inhalt);
}
function schickenFenster() {
  const n = zuSchicken().length;
  oeffnen('Liste verschicken', `<p class="hinweis">${n} ${n === 1 ? 'Sache' : 'Sachen'}${ui.laden ? ' für ' + esc(ui.laden) : ''}${ui.eilig ? ', nur Eiliges' : ''}</p>
  <a class="knopf breit" data-a="v-wa" data-v="" href="https://wa.me/?text=${encodeURIComponent(listeText())}" target="_blank" rel="noopener">${z('senden')}WhatsApp-Nachricht</a>
  ${k('v-datei', '', z('runterladen') + 'Datei zum Abhaken', 'knopf zwei breit')}${k('v-kopie', '', 'Nur Text kopieren', 'link')}`, '');
}
// Ein einzelnes Rezept: als Nachricht zum Lesen oder als Datei, die ein anderes Kochbuch übernimmt
const mengenName = x => [menge(x.menge, x.einheit), nameVon(x, x.menge, 1)].filter(Boolean).join(' ');
const schrittKlar = (s, r) => { const d = document.createElement('div'); d.innerHTML = schrittText(s, r.zutaten, 1); return d.textContent; };
const rezeptKurz = r => `${r.portionen} ${r.portionen === 1 ? 'Person' : 'Personen'}, ${r.geprueft ? '' : 'ca. '}${r.zeit} Minuten`;
const rezeptText = r => [`*${r.titel}*\n${rezeptKurz(r)}`, r.zutaten.length && 'Zutaten:\n' + gruppen(r.zutaten).map(([t, l]) => (t ? `_${t}_\n` : '') + l.map(x => '• ' + mengenName(x)).join('\n')).join('\n'), r.schritte.length && 'So geht’s:\n' + r.schritte.map((s, i) => `${i + 1}. ${schrittKlar(s, r)}`).join('\n'), r.notiz, r.quelle && 'Quelle: ' + r.quelle].filter(Boolean).join('\n\n');
function rezeptDatei(r, foto) {
  const {id, foto:_, fuer, geprueft, favorit, beispiel, neu, bild, ...rein} = r;
  return dateiKopf(r.titel) + `<h1>${esc(r.titel)}</h1><div class="rezept">${foto ? `<img id="bild" src="${foto}" alt="">` : gericht()}<p>${esc(rezeptKurz(r))}</p><h2>Zutaten</h2>${gruppen(r.zutaten).map(([t, l]) => `${t ? `<p><b>${esc(t)}</b></p>` : ''}<ul>${l.map(x => `<li>${esc(mengenName(x))}</li>`).join('')}</ul>`).join('')}<h2>So geht’s</h2><ol>${r.schritte.map(s => `<li>${esc(schrittKlar(s, r))}</li>`).join('')}</ol>${r.notiz ? `<p>${esc(r.notiz)}</p>` : ''}${r.quelle ? `<p>Quelle: ${esc(r.quelle)}</p>` : ''}<p>Ins eigene Kochbuch kommt das Rezept über das Plus bei den Rezepten und „Rezept aus Datei holen“.</p></div>` + dateiDaten('kochbuch-rezept', {app:'kochbuch', version:1, art:'rezept', rezept:rein});
}
function rezeptSchicken(id) {
  const r = rezepte().find(x => x.id === id);
  oeffnen('Rezept verschicken', `<p class="hinweis">${esc(r.titel)}</p>
  <a class="knopf breit" data-a="v-wa" data-v="" href="https://wa.me/?text=${encodeURIComponent(rezeptText(r))}" target="_blank" rel="noopener">${z('senden')}WhatsApp-Nachricht</a>
  ${k('v-rezept', id, z('runterladen') + 'Datei fürs Kochbuch', 'knopf zwei breit')}<p class="hinweis">Die Nachricht ist zum Lesen. Die Datei kann ein anderes Kochbuch mit Foto übernehmen.</p>`, '');
}
// Ein geschicktes Rezept ersetzt nie von allein ein eigenes
let ankunft = null;
function rezeptAnkunft(r, foto) {
  ankunft = {r, foto}; const da = rezepte().find(x => klein(x.titel) === klein(r.titel));
  oeffnen('Rezept übernehmen?', `<div class="mini gast">${foto ? `<img class="foto" src="${foto}" alt="">` : gericht()}</div><p><b>${esc(r.titel)}</b><br>${esc(rezeptKurz(r))}</p>${da ? '<p class="hinweis">Ein Rezept mit diesem Namen habt ihr schon.</p>' : ''}`,
    (da ? k('ankunft', da.id, 'Meins ersetzen', 'knopf zwei') : '') + k('ankunft', '', z('ok') + (da ? 'Zusätzlich speichern' : 'Übernehmen'), 'knopf'));
}
const freierTitel = titel => { const da = rezepte().map(x => klein(x.titel)); let t = titel, n = 2; while (da.includes(klein(t))) t = `${titel} (${n++})`; return t; };
// Mehrere Rezepte in einer Datei, zum Beispiel aus dem Chat. Es kommt nur etwas dazu, Eigenes wird nie ersetzt.
function rezepteAnkunft(l) {
  bl = {l}; const da = rezepte().map(x => klein(x.titel)), schon = l.map(x => da.includes(klein(x.titel)));
  oeffnen('Rezepte übernehmen?', `<p class="hinweis">Sie kommen unten zu „Neue Rezepte“. Eure eigenen bleiben, wie sie sind.</p><div class="wahl rezepte">${l.map((x, i) => `<label><input type="checkbox" value="${i}" ${schon[i] ? '' : 'checked'}><span>${esc(x.titel)}</span><span>${schon[i] ? 'habt ihr schon' : ''}</span></label>`).join('')}</div>`, k('ankunft-alle', '', z('ok') + 'Übernehmen', 'knopf'));
}
async function rezepteNehmen() {
  if (!bl.l) return; const wahl = [...blatt.querySelectorAll('.wahl input:checked')].map(x => bl.l[x.value]), neu = [];
  if (!wahl.length) return melden('Es ist noch nichts ausgewählt.');
  bl = {};
  for (const {foto, ...r} of wahl) {
    const titel = freierTitel(r.titel), id = freieRezeptId(titel); let bild;
    if (foto) try { bild = await fotoAblegen(alsBlob(foto)); } catch {}
    if (!speichern('rezepte', id, {...r, titel, beispiel:false, geprueft:false, fuer:[], neu:true, ...(bild ? {foto:bild} : {})})) break;
    neu.push(id);
  }
  blatt.close(); tun['f-weg'](); ui.fach = ''; merken(); if (!angefangen()) { entwurf = null; entwurfMerken(); }
  if (ort() !== 'rezepte') history.pushState(null, '', '#rezepte');
  zeichnen(); $('#neue')?.scrollIntoView();
  melden(neu.length === 1 ? 'Ein neues Rezept ist da.' : `${neu.length} neue Rezepte sind da.`, 'Rückgängig', () => neu.forEach(id => speichern('rezepte', id, null)));
}
async function ankunftNehmen(ziel) {
  if (!ankunft) return; const {r, foto} = ankunft; ankunft = null;
  if (!ziel) r.titel = freierTitel(r.titel); const id = ziel || freieRezeptId(r.titel);
  const alt = daten.rezepte[id], neu = {...nurFelder(alt || {}, ARTEN), ...r, beispiel:false, geprueft:false, fuer:[], neu:!alt || !!alt.neu, ...nurFelder(alt || {}, ['favorit', 'foto'])};
  if (foto) try { neu.foto = await fotoAblegen(alsBlob(foto)); } catch {}
  if (!speichern('rezepte', id, neu)) return;
  delete erledigt[id]; delete portionen[id]; if (blatt.open) blatt.close();
  if (ort() === 'rezept-' + id) zeichnen(); else location.hash = 'rezept-' + id;
  melden('Das Rezept ist in eurem Kochbuch.', alt ? 'Rückgängig' : '', () => speichern('rezepte', id, alt));
}
async function rezeptDateiSchicken(id) { const r = rezepte().find(x => x.id === id); dateiSchicken(`rezept-${id}.html`, rezeptDatei(r, await fotoText(r.foto).catch(() => ''))); }
async function dateiSchicken(name, text) {
  try {
    const f = new File([text], name, {type:'text/html'});
    if (navigator.canShare?.({files:[f]})) { await navigator.share({files:[f]}); blatt.close(); return; }
    herunterladen(name, text, 'text/html'); blatt.close(); melden('Datei gespeichert. Jetzt in WhatsApp als Dokument anhängen.');
  } catch (e) { if (e?.name !== 'AbortError') melden('Das hat nicht geklappt. Bitte die WhatsApp-Nachricht nehmen.'); }
}
function herunterladen(name, text, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:typ})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
// Geschickte Liste: es kommt nur etwas dazu, nichts geht verloren. Zweimal einlesen verdoppelt nichts.
const liste2 = l => l.slice(0, 4).join(', ') + (l.length > 4 ? ` und ${l.length - 4} mehr` : '');
async function listeHolen(liste) {
  const vorher = [], neu = [], gepackt = [], gleich = (a, b) => (a.q || a.von || '') === (b.q || b.von || '') && a.einheit === b.einheit;
  for (const x of liste) if (x.foto) try { if (wareNamens(x.name)?.foto) throw 0; x.foto = await fotoAblegen(alsBlob(x.foto)); } catch { delete x.foto; }
  for (const x of liste) {
    const w = wareNamens(x.name);
    if (!w) { const id = freieKennung(x.name); if (!speichern('waren', id, {...x, erledigt:false, selbst:!x.mengen.length || !!x.notiz || !!x.anzahl})) return; vorher.push([id, null]); neu.push(x.name); continue; }
    if (w.imWagen && w.erledigt) { gepackt.push(w); continue; }
    const alt = klon(daten.waren[w.id]), da = w.imWagen;
    // Die eigene übliche Menge bleibt. Ist noch keine da, kommt sie aus der Liste. Was abweicht, gilt nur für diesen Einkauf.
    const eigen = w.anzahl || w.notiz ? {anzahl:w.anzahl || 0, notiz:w.notiz || ''} : {anzahl:x.anzahl, notiz:x.notiz}, schon = da && w.extra || '';
    const extra = !x.notiz || [eigen.notiz, schon, [eigen.notiz, schon].filter(Boolean).join(' + '), ...schon.split(' + ')].includes(x.notiz) ? schon : [schon, x.notiz].filter(Boolean).join(' + ');
    const soll = Math.max(stueck(x), da ? stueck(w) : 0), diesmal = soll ? nurDiesmal(eigen, soll) : 0;
    const mengen = da ? [...w.mengen, ...x.mengen.filter(m => !w.mengen.some(n => gleich(m, n)))] : x.mengen;
    const teil = {imWagen:true, erledigt:false, selbst:(da && (!!w.selbst || !w.mengen.length)) || !x.mengen.length, dringend:x.dringend || (da && !!w.dringend), ...eigen, diesmal, extra, mengen, ...(x.foto ? {foto:x.foto} : {})};
    if (da && !!w.dringend === teil.dringend && (w.notiz || '') === eigen.notiz && (w.anzahl || 0) === eigen.anzahl && (w.diesmal || 0) === diesmal && (w.extra || '') === extra && mengen.length === w.mengen.length && !x.foto) continue;
    if (!speichern('waren', w.id, teil, true)) return;
    vorher.push([w.id, alt]); neu.push(w.name);
  }
  ui.korb = 'wagen'; ui.laden = ''; ui.eilig = false; merken();
  if (einkaufsort()) zeichnen(); else location.hash = 'einkauf';
  const schonRein = gepackt.length ? `Schon eingepackt: ${liste2(gepackt.map(w => w.name))}.` : '';
  if (!neu.length) return gepackt.length ? melden((gepackt.length < liste.length ? 'Alles andere habt ihr schon auf der Liste. ' : '') + schonRein, 'Noch einmal kaufen', () => gepackt.forEach(w => speichern('waren', w.id, {erledigt:false}, true))) : melden('Alles davon habt ihr schon auf der Liste.');
  melden(`Neu dazu: ${liste2(neu)}${schonRein && '. ' + schonRein}`, 'Rückgängig', () => vorher.forEach(([id, a]) => speichern('waren', id, a)));
}

/* ---------- Wochenplan ---------- */
let woche = 0;
const iso = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const tagPlus = (d, n) => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);
const vonIso = t => { const [j, m, d] = t.split('-').map(Number); return new Date(j, m - 1, d); };
const montag = () => { const h = new Date(); return tagPlus(h, -((h.getDay() + 6) % 7) + woche * 7); };
const tage = () => Array.from({length:7}, (_, i) => iso(tagPlus(montag(), i)));
const tagName = (t, lang) => t === iso(new Date()) ? 'Heute' : vonIso(t).toLocaleDateString('de', {weekday:lang ? 'long' : 'short'});
const kurzDatum = t => { const d = vonIso(t); return `${d.getDate()}.${d.getMonth() + 1}.`; };
const essen = t => daten.wochenplan[t]?.essen || [];
const planSpeichern = (t, l) => speichern('wochenplan', t, l.length ? {essen:l} : null);
const personen = n => `${n} ${n === 1 ? 'Person' : 'Personen'}`;
// Für wen ein Essen ist: ['alle'] oder Kennungen. Einträge bis 1.1.0 haben nur die Anzahl.
const ALLE = 'alle', esser = l => { const p = haus().personen.map(x => x.id), da = p.filter(x => (l || []).includes(x)); return (l || []).includes(ALLE) || da.length === p.length ? [ALLE] : da; };
const wieViele = l => l.includes(ALLE) ? haus().personen.length : l.length;
function fuerWen(e) {
  const l = esser(e.fuer); if (!l.length) return e.rezept ? personen(e.personen) : '';
  const wer = l.includes(ALLE) ? 'Für alle' : 'Für ' + liste(l.map(personName));
  return wer + (e.rezept && e.personen !== wieViele(l) ? `, ${e.personen} ${e.personen === 1 ? 'Portion' : 'Portionen'}` : '');
}
// Hat ein Teil der Familie an dem Tag schon etwas, sind die Übrigen dran
function nochOhne(t) {
  const l = essen(t).map(e => esser(e.fuer)), rest = haus().personen.map(p => p.id).filter(p => !l.flat().includes(p));
  return !l.length || !rest.length || l.some(x => !x.length || x.includes(ALLE)) ? [ALLE] : rest;
}
// Nur was noch kommt: vergangene Tage braucht man nicht mehr einzukaufen
// key: dasselbe Gericht bleibt dasselbe, auch wenn es auf einen anderen Tag rückt. Kommt es zweimal vor, zählt es zweimal.
const planWoche = () => 'plan:' + tage()[0];
function offenePlanung() {
  const zahl = {}, heute = iso(new Date()), alle = rezepte(), q = planWoche();
  const l = tage().flatMap(t => essen(t).filter(e => e.rezept).map(e => { const k = e.rezept + '|' + e.personen; zahl[k] = (zahl[k] || 0) + 1; return {t, id:e.rezept, r:alle.find(r => r.id === e.rezept), n:e.personen, key:k + '|' + zahl[k]}; }));
  // Portionen geändert: Das Gericht übernimmt den key, unter dem dafür schon eingekauft wurde
  const da = [...new Set(waren().flatMap(w => [...w.mengen, ...(w.geholt || [])].filter(x => x.q === q).flatMap(x => x.essen || [])))], frei = da.filter(x => !l.some(y => y.key === x));
  for (const x of l) if (!da.includes(x.key)) { const i = frei.findIndex(y => y.split('|').slice(0, -2).join('|') === x.id); if (i >= 0) [x.key] = frei.splice(i, 1); }
  return l.filter(x => x.r && x.t >= heute).map(x => ({r:x.r, f:x.n / x.r.portionen, key:x.key}));
}
function planOben() {
  const t = tage();
  return `<div class="wochenwahl">${k('woche', -1, z('zurueck'), 'rund', 'aria-label="Woche davor"')}<button type="button" data-a="woche" data-v="0"><b>${woche === 0 ? 'Diese Woche' : woche === 1 ? 'Nächste Woche' : woche === -1 ? 'Letzte Woche' : 'Woche'}</b><small>${kurzDatum(t[0])} bis ${kurzDatum(t[6])}</small></button>${k('woche', 1, z('vor'), 'rund', 'aria-label="Woche danach"')}</div>`;
}
function planSeite() {
  const heute = iso(new Date());
  return `<ul class="plan">${tage().map(t => `<li class="${t === heute ? 'heute' : t < heute ? 'vorbei' : ''}"><div class="tag"><b>${tagName(t, true)}</b><small>${kurzDatum(t)}</small></div><div class="mahl">${essen(t).map((e, i) => {
    const r = rezepte().find(x => x.id === e.rezept);
    return `<div class="gang">${k('plan-auf', t + '|' + i, `${r ? `<span class="mini">${bildVon(r)}</span>` : ''}<span><b>${esc(r ? r.titel : e.text || 'Gelöschtes Rezept')}</b>${(t => t ? `<small>${esc(t)}</small>` : '')([fuerWen(e), !r && e.rezept && bereit ? 'Rezept gelöscht' : ''].filter(Boolean).join(' · '))}</span>`, 'gangname', r ? '' : 'disabled')}${k('plan-aendern', t + '|' + i, z('stift'), 'rund leise', `aria-label="${esc(r ? r.titel : e.text)} ändern"`)}</div>`;
  }).join('')}</div>${k('plan-neu', t, z('plus'), 'rund', `aria-label="Essen für ${tagName(t, true)} eintragen"`)}</li>`).join('')}</ul>
  ${offenePlanung().length ? `<p class="gruppe">${k('plan-kaufen', '', z('wagen') + 'Einkaufsliste füllen', 'knopf breit')}</p>` : ''}`;
}
const werWahl = () => `<div><span class="lab">Für wen?</span><div class="chips" id="pl-wer">${[{id:ALLE, name:'Alle'}, ...haus().personen].map(p => k('pl-wer', p.id, esc(p.name), 'chip', gedrueckt(bl.fuer.includes(p.id)))).join('')}</div></div>`;
const stufen = () => `<div class="portion"><span>Portionen</span><div>${k('bl-n', -1, z('minus'), 'rund', 'aria-label="Eine Portion weniger"')}<b id="bl-n">${bl.n}</b>${k('bl-n', 1, z('plus'), 'rund', 'aria-label="Eine Portion mehr"')}</div></div>`;
// Jedes Wort muss vorkommen, im Namen oder bei den Zutaten: „Nudeln Tomate“
const sucht = (r, s) => s.split(/\s+/).every(w => klein(r.titel).includes(w) || r.zutaten.some(x => klein(x.name).includes(w)));
const planRezepte = s => rezepte().filter(r => sucht(r, klein(s))).map(r => k('plan-nimm', r.id, `<span class="mini">${bildVon(r)}</span><b>${esc(r.titel)}</b>`, 'gangname')).join('') || '<p class="hinweis">Kein Rezept gefunden.</p>';
function planNeu(t) {
  const fuer = nochOhne(t); bl = {tag:t, fuer, n:wieViele(fuer)};
  oeffnen(`${tagName(t, true)}, ${kurzDatum(t)}`, `${werWahl()}${stufen()}<input id="pl-suche" type="search" placeholder="Rezept oder Zutat" aria-label="Rezept oder Zutat suchen"><div class="rezwahl">${planRezepte('')}</div>
  <label><span>Oder etwas anderes</span><input id="pl-text" placeholder="zum Beispiel Essen gehen" maxlength="80"></label>`, k('plan-text', '', z('ok') + 'Eintragen', 'knopf'));
}
function planAendern(v) {
  const [t, i] = v.split('|'), e = essen(t)[i], r = rezepte().find(x => x.id === e.rezept); const l = esser(e.fuer); bl = {tag:t, i:+i, fuer:l.length ? l : [ALLE], n:e.personen || 1, alt:JSON.stringify(e), text:!r};
  oeffnen(esc(r ? r.titel : e.text || 'Gelöschtes Rezept'), `${werWahl()}${r ? stufen() : ''}<label><span>Tag</span><select id="pl-tag">${[...new Set([t, ...tage()])].sort().map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${tagName(x, true)}, ${kurzDatum(x)}</option>`).join('')}</select></label>`,
    k('plan-weg', '', 'Entfernen', 'knopf zwei') + k('plan-sichern', '', z('ok') + 'Speichern', 'knopf'));
}
// Findet den Eintrag wieder, auch wenn inzwischen auf einem anderen Gerät geändert wurde
const planOhne = () => { const l = [...essen(bl.tag)], i = JSON.stringify(l[bl.i]) === bl.alt ? bl.i : l.findIndex(e => JSON.stringify(e) === bl.alt); if (i < 0) return null; return [l.splice(i, 1)[0], l, i]; };
function einplanenFenster(id) {
  const r = rezepte().find(x => x.id === id); bl = {id, n:portionen[id] || haus().personen.length}; bl.fuer = bl.n !== haus().personen.length && r.fuer.length === bl.n ? esser(r.fuer) : [ALLE];
  oeffnen('Wann gibt es das?', `${werWahl()}${stufen()}<div><span class="lab">Welcher Tag?</span><div class="chips">${Array.from({length:10}, (_, i) => iso(tagPlus(new Date(), i))).map(t => k('plan-tag', t, `${tagName(t)} ${kurzDatum(t)}`, 'chip')).join('')}</div></div>`, '');
}

/* ---------- Timer ---------- */
const TKEY = 'kochbuch.timer' + ENDE;
let timer = (lokalLesen(TKEY) || []).filter(t => t && (t.rest || t.ende > Date.now() - 3600000)), ton = null, wach = null, klingel = 0;
const uhrzeit = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
// Ton geht erst nach einer Berührung. Nach einem Neuladen holt ihn der nächste Tipp zurück.
const tonAn = () => { try { ton ||= new (window.AudioContext || window.webkitAudioContext)(); if (ton.state !== 'running') ton.resume()?.catch(() => {}); } catch {} };
function timerStart(sek, name, einmal) {
  tonAn();
  // Derselbe Timer im selben Schritt läuft nur einmal. Ist er abgelaufen, fängt er neu an.
  const da = einmal && timer.filter(t => t.name === name && t.sek === sek) || [];
  if (da.some(t => t.rest || t.ende > Date.now())) return melden('Dieser Timer läuft schon.');
  timer = timer.filter(t => !da.includes(t));
  timer.push({id:Date.now() + '' + timer.length, name, sek, ende:Date.now() + sek * 1000}); timerZeigen();
}
function piepen() {
  navigator.vibrate?.([300, 150, 300]);
  if (ton?.state !== 'running') return tonAn();
  [0, .25, .5].forEach(v => { const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime + v; o.frequency.value = 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .2); o.connect(g).connect(ton.destination); o.start(t); o.stop(t + .22); });
}
function timerZeigen() {
  lokalSchreiben(TKEY, timer);
  const box = $('#timer');
  box.innerHTML = timer.map(t => `<div data-t="${esc(t.id)}"><span><b></b><small>${esc(t.name)}</small></span>${k('t-pause', t.id, t.rest ? 'Weiter' : 'Pause', 'tk')}${k('t-weg', t.id, z('zu'), 'rund', 'aria-label="Timer beenden"')}</div>`).join('');
  document.documentElement.style.setProperty('--timer', (timer.length ? box.offsetHeight + 8 : 0) + 'px');
  timerTick();
  wachHalten();
}
// Bei laufendem Timer und auf einer Rezeptseite bleibt der Bildschirm an. Liegt das Rezept 45 Minuten unberührt da, darf er wieder ausgehen.
let wachFragt = false, beruehrt = Date.now();
const sollWach = () => !document.hidden && (timer.some(t => !t.rest) || ort().startsWith('rezept-') && Date.now() - beruehrt < 2700000);
async function wachHalten() {
  if (!sollWach()) return wach?.release();
  if (wach || wachFragt || !navigator.wakeLock) return;
  wachFragt = true;
  try { const w = await navigator.wakeLock.request('screen'); wach = w; w.addEventListener('release', () => { if (wach === w) wach = null; }); } catch {}
  wachFragt = false; if (!sollWach()) wach?.release();
}
document.addEventListener('pointerdown', () => { beruehrt = Date.now(); wachHalten(); });
document.addEventListener('click', () => { if (timer.length) tonAn(); }, true);
setInterval(wachHalten, 60000);
function timerTick() {
  let laut = false;
  for (const t of timer) {
    const e = $(`[data-t="${t.id}"]`), rest = t.rest || t.ende - Date.now(), aus = rest <= 0; if (!e) continue;
    e.querySelector('b').textContent = aus ? 'Fertig!' : uhrzeit(rest); e.classList.toggle('aus', aus); e.querySelector('.tk').hidden = aus;
    if (aus && rest > -60000) laut = true;
  }
  if (laut && Date.now() - klingel > 2000) { klingel = Date.now(); piepen(); }
}
setInterval(() => timer.length && timerTick(), 500);
function timerFenster(id) {
  bl = {name:daten.rezepte[id].titel};
  oeffnen('Eigener Timer', `<div class="chips">${[3, 5, 10, 15, 20, 30, 45, 60].map(n => k('t-min', n, n + ' Min.', 'chip')).join('')}</div><label><span>Andere Zeit in Minuten</span><input id="t-min" inputmode="numeric"></label>`, k('t-los', '', z('uhr') + 'Starten', 'knopf'));
}

/* ---------- Fotos ---------- */
// Foto zuschneiden. Ein Rahmen liegt auf dem Bild: schieben oder an den Ecken ziehen. verh = festes Seitenverhältnis, 0 = frei.
// Ergebnis: Ausschnitt in Anteilen vom Bild, null bei Abbruch.
const schnitt = document.createElement('dialog'); schnitt.id = 'schnitt'; schnitt.setAttribute('aria-labelledby', 'schnitt-titel'); document.body.append(schnitt);
async function zuschneiden(datei, verh) {
  const u = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.alt = 'Dein Foto'; b.src = u; await b.decode();
    const q = verh ? b.naturalWidth / b.naturalHeight / verh : 0, r = !q ? {x:0, y:0, w:1, h:1} : q <= 1 ? {x:0, y:(1 - q) / 2, w:1, h:q} : {x:(1 - 1 / q) / 2, y:0, w:1 / q, h:1};
    schnitt.innerHTML = `<div class="bl"><div class="zeile"><h2 id="schnitt-titel">Foto zuschneiden</h2>${k('schnitt-nein', '', z('zu'), 'rund', 'aria-label="Abbrechen"')}</div><p class="hinweis">Rahmen schieben oder an den Ecken ziehen.</p><div class="buehne"><div class="rahmen"><i data-e="no"></i><i data-e="nw"></i><i data-e="so"></i><i data-e="sw"></i></div></div><div class="fuss">${k('schnitt-ja', '', z('ok') + 'Übernehmen', 'knopf')}</div></div>`;
    const buehne = schnitt.querySelector('.buehne'), rahmen = schnitt.querySelector('.rahmen'), zwischen = (n, a, c) => Math.min(Math.max(a, c), Math.max(a, n));
    buehne.prepend(b);
    const legen = () => Object.assign(rahmen.style, {left:r.x * 100 + '%', top:r.y * 100 + '%', width:r.w * 100 + '%', height:r.h * 100 + '%'}); legen();
    let g = null;
    rahmen.onpointerdown = e => { if (g) return; e.preventDefault(); rahmen.setPointerCapture(e.pointerId); const m = buehne.getBoundingClientRect(); g = {id:e.pointerId, e:e.target.dataset.e || '', x:e.clientX, y:e.clientY, m, r:{...r}}; };
    rahmen.onpointerup = rahmen.onpointercancel = e => { if (g?.id === e.pointerId) g = null; };
    rahmen.onpointermove = e => {
      if (g?.id !== e.pointerId) return;
      const a = g.r, dx = (e.clientX - g.x) / g.m.width, dy = (e.clientY - g.y) / g.m.height;
      if (!g.e) { r.x = zwischen(a.x + dx, 0, 1 - a.w); r.y = zwischen(a.y + dy, 0, 1 - a.h); return legen(); }
      const rechts = g.e[1] === 'o', unten = g.e[0] === 's', platzW = rechts ? 1 - a.x : a.x + a.w, platzH = unten ? 1 - a.y : a.y + a.h, minW = Math.min(a.w, 88 / g.m.width), minH = Math.min(a.h, 88 / g.m.height);
      const zw = rechts ? dx : -dx, zh = unten ? dy : -dy;
      if (q) { r.w = zwischen(a.w + (Math.abs(zw) >= Math.abs(zh / q) ? zw : zh / q), minW, Math.min(platzW, platzH / q)); r.h = r.w * q; }
      else { r.w = zwischen(a.w + zw, minW, platzW); r.h = zwischen(a.h + zh, minH, platzH); }
      r.x = rechts ? a.x : a.x + a.w - r.w; r.y = unten ? a.y : a.y + a.h - r.h; legen();
    };
    schnitt.returnValue = ''; schnitt.showModal();
    await new Promise(ja => schnitt.addEventListener('close', ja, {once:true}));
    return schnitt.returnValue === 'ja' ? r : null;
  } finally { schnitt.innerHTML = ''; URL.revokeObjectURL(u); }
}
async function verkleinern(datei, max, guete, r = {x:0, y:0, w:1, h:1}) {
  const u = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = u; await b.decode();
    const w = b.naturalWidth * r.w, h = b.naturalHeight * r.h, f = Math.min(1, max / Math.max(w, h)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(w * f)); c.height = Math.max(1, Math.round(h * f));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, b.naturalWidth * r.x, b.naturalHeight * r.y, w, h, 0, 0, c.width, c.height);
    return await new Promise((ja, nein) => c.toBlob(y => y ? ja(y) : nein(new Error('Bild')), 'image/jpeg', guete));
  } finally { URL.revokeObjectURL(u); }
}
const alsText = blob => new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(l.result); l.onerror = nein; l.readAsDataURL(blob); });
// Gespeichertes Foto als Text mit Bilddaten, für Dateien zum Mitnehmen
async function fotoText(f) {
  return fotoAdresse(f) ? f : '';
}
const alsBlob = d => { const b = atob(d.slice(d.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], {type:d.slice(5, d.indexOf(';'))}); };
// Gibt den Wert zurück, der im Rezept gespeichert wird
const fotoAblegen = blob => alsText(blob);
const fotoZurueck = (id, foto) => daten.rezepte[id] && speichern('rezepte', id, {foto}, true);
async function fotoNehmen(id, datei) {
  if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
  let blob; try { const teil = await zuschneiden(datei, 8 / 5); if (!teil) return; melden('Das Foto wird gespeichert …'); blob = await verkleinern(datei, 1400, .8, teil); } catch { return melden('Dieses Bild lässt sich nicht öffnen. Bitte ein anderes nehmen.'); }
  try {
    const foto = await fotoAblegen(blob), alt = daten.rezepte[id]?.foto;
    if (!daten.rezepte[id] || !speichern('rezepte', id, {foto}, true)) return;
    zeichnen(true); melden('Foto gespeichert.', alt && 'Rückgängig', () => fotoZurueck(id, alt));
  } catch { melden(FOTOFEHLER); }
}
const FOTOFEHLER = 'Das Foto konnte nicht gespeichert werden. Bitte noch einmal versuchen.';
// Foto einer Einkaufssache: klein reicht, damit Speicher und verschickte Listen klein bleiben
async function wareFoto(datei) {
  const b = bl;
  try { const teil = await zuschneiden(datei, 0); if (!teil) return; const blob = await verkleinern(datei, 560, .65, teil), bild = await alsText(blob); if (bl !== b || !$('#w-bild')) return; b.neu = blob; b.foto = bild; blattNeu = true; $('#w-bild').innerHTML = wareBildFeld(); }
  catch { melden('Dieses Bild lässt sich nicht öffnen. Bitte ein anderes nehmen.'); }
}
let sichertGerade = false;
async function wareSichern(w, rein) {
  const b = bl, alt = b.id ? daten.waren[b.id]?.foto || '' : ''; if (sichertGerade) return;
  if (b.neu) {
    sichertGerade = true; try { w.foto = await fotoAblegen(b.neu); } catch { return melden(FOTOFEHLER); } finally { sichertGerade = false; }
  } else if (b.foto !== alt) w.foto = '';
  const ok = b.id ? speichern('waren', b.id, w, true) : speichern('waren', freieKennung(w.name), {...w, imWagen:rein, selbst:rein, dringend:rein && w.dringend, erledigt:false, ...LEER});
  if (!ok) return;
  if (!b.id) { ui.warensuche = ''; ui.auf = [...new Set([...ui.auf, w.kat])]; }
  if (blatt.open) blatt.close(); zeichnen(); merken(); melden(b.id ? 'Gespeichert.' : `${rein ? 'In den Wagen gelegt' : 'In der Liste gespeichert'}: ${w.name}`);
}

/* ---------- Mehr: Namen, Läden, Sicherung ---------- */
const TEILE = [['rezepte','Rezepte','Zutaten, Schritte, Zeit und Geräte'],['fotos','Fotos','Eure Bilder der Gerichte'],['angaben','Wer mag was','Auch Favoriten und was geprüft ist'],['sachen','Einkaufssachen','Mit Menge, Rubrik, Laden und Foto'],['wagen','Einkaufswagen','Was gerade drinliegt'],['wochenplan','Wochenplan',''],['einstellungen','Läden und Namen','']];
let sichern = TEILE.map(t => t[0]), datei = null, holen = [];
const teilWahl = (a, liste, gewaehlt, zahl) => `<div class="teile">${liste.map(([id, n, t]) => `<label><input type="checkbox" id="${a}-${id}" data-teil="${a}" value="${id}" ${gewaehlt.includes(id) ? 'checked' : ''}><span><b>${n}${zahl ? ` (${zahl(id)})` : ''}</b>${t ? `<small>${t}</small>` : ''}</span></label>`).join('')}</div>`;
// App installieren: Android fragt direkt, das iPhone erlaubt nur eine Anleitung. Ist die App schon da, erscheint nichts.
let einbau = null, appDa = false;
const APPKEY = 'kochbuch.installiert', APFEL = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const istApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
const einbauen = () => !TEST && !istApp() && !appDa && !lokalLesen(APPKEY) && (einbau || APFEL || /Android/.test(navigator.userAgent));
const einbauKnopf = () => k('einbauen', '', z('runterladen') + 'App installieren', 'knopf');
const installTeil = () => einbauen() ? `<section><h2>Als App aufs Handy</h2>${einbauKnopf()}</section>` : '';
const installVorn = () => einbauen() ? `<div class="einbau"><p>${APFEL ? 'Erst installieren, dann Rezepte eintragen' : 'Das Kochbuch als App auf dem Startbildschirm'}</p>${einbauKnopf()}</div>` : '';
// Höchstens ein Hinweis über den Rezepten: erst Angefangenes, dann die Sicherung, dann das Installieren
const hinweisVorn = () => angefangen() ? `<div class="einbau"><p>${esc(entwurfName())} ist noch nicht gespeichert</p>${k('entwurf-auf', '', 'Weiter', 'knopf')}${k('entwurf-weg', '', z('zu'), 'rund', 'aria-label="Angefangenes verwerfen"')}</div>`
  : sichernFaellig() ? `<div class="einbau"><p>Zeit für eine Datensicherung</p><a class="knopf" href="#mehr">Sichern</a>${k('sichern-spaeter', '', z('zu'), 'rund', 'aria-label="In einer Woche wieder erinnern"')}</div>` : installVorn();
// 30 Tage nach der letzten Sicherung (oder dem ersten Start) wird erinnert, „später“ heißt eine Woche
const SKEY = 'kochbuch.sicherung', TAG = 864e5, sicherung = () => lokalLesen(SKEY) || {};
if (!sicherung().ab) lokalSchreiben(SKEY, {...sicherung(), ab:Date.now() + 30 * TAG});
const sichernFaellig = () => !TEST && bereit && sicherung().ab < Date.now();
const sichernText = () => { const d = sicherung().zuletzt; return `${d ? 'Zuletzt gesichert am ' + new Date(d).toLocaleDateString('de') + '. ' : ''}Bewahrt die Datei auch außerhalb dieses Geräts auf.`; };
function installHilfe() {
  oeffnen('App installieren', `<ol class="weg">${(APFEL ? ['Diese Seite in Safari öffnen.', 'Auf „Teilen“ tippen, das Viereck mit dem Pfeil nach oben. Ist es nicht zu sehen, zuerst auf die drei Punkte tippen.', '„Zum Home-Bildschirm“ wählen. Dafür eventuell nach unten wischen.', 'Oben rechts auf „Hinzufügen“ tippen.']
    : ['Diese Seite in Chrome öffnen.', 'Oben rechts auf die drei Punkte tippen.', '„App installieren“ oder „Zum Startbildschirm hinzufügen“ wählen.']).map(x => `<li>${x}</li>`).join('')}</ol>${APFEL ? '<p class="hinweis">Die App fängt mit eigenen Daten neu an. Habt ihr hier schon Rezepte eingetragen? Dann zuerst unter „Sichern und Einstellungen“ eine Datei speichern und sie in der App zurückholen.</p>' : ''}`, k('zu', '', 'Verstanden', 'knopf'));
}
const installNeu = () => { if (['mehr', 'rezepte'].includes(ort()) && bereit) zeichnen(); };
function mehrSeite() {
  const h = hausEntwurf || haus(), viele = h.personen.length; if (!hausEntwurf) hausStand = h.personen;
  return `<div class="form mehr"><section><h2>Daten sichern</h2>${TEST ? '' : `<p class="hinweis">${sichernText()}</p>`}${teilWahl('s', TEILE, sichern)}${k('sichern', '', z('runterladen') + 'Datei speichern', 'knopf breit')}</section>
  <section id="zurueckholen"><h2>Daten zurückholen</h2>${datei ? `<p class="hinweis">Sicherung vom ${esc(datei.vom)}. Was gleich heißt, wird ersetzt. Alles andere bleibt.</p>${teilWahl('h', TEILE.filter(t => datei.teile[t[0]]), holen, id => Object.keys(datei.teile[id]).length)}<div class="zeile">${k('holen', '', z('ok') + 'Zurückholen', 'knopf')}${k('holen-nein', '', 'Abbrechen', 'link')}</div>`
    : `<label class="knopf zwei breit dateiwahl">${z('hochladen')}Sicherungsdatei auswählen<input type="file" id="datei" accept=".html,.htm,.json,text/html,application/json"></label>`}</section>
  ${installTeil()}<section><h2>Läden und Namen</h2><label><span>Läden, mit Komma getrennt</span>${zeilenfeld('s-laeden', hausEntwurf ? h.laeden : h.laeden.join(', '))}</label>
  <div class="paar">${h.personen.map((p, i) => `<div class="person"><label><span>Person ${i + 1}</span><input id="s-p${i}" value="${esc(p.name)}" maxlength="40" placeholder="Name"></label>${viele > 1 ? k('s-weg', i, z('muell'), 'rund leise', `aria-label="${esc(p.name || 'Person ' + (i + 1))} entfernen"`) : ''}</div>`).join('')}</div>${viele < MAXPERSONEN ? k('s-dazu', '', z('plus') + 'Person dazu', 'knopf zwei') : '<p class="hinweis">Mehr als 12 Personen gehen nicht.</p>'}<div class="zeile">${k('s-sichern', '', z('ok') + 'Speichern', 'knopf')}${hausGeaendert() ? k('s-verwerfen', '', 'Verwerfen', 'link') : ''}</div></section>
  <section><h2>Diese App</h2><p class="hinweis">Version ${esc(VERSION)}</p><div class="paar">${k('update', '', 'Update suchen', 'knopf zwei')}${k('neues', '', 'Was ist neu?', 'knopf zwei')}</div>
  <p class="recht-zeile">${k('recht', 'impressum', 'Impressum', 'link')}${k('recht', 'datenschutz', 'Datenschutz', 'link')}${k('weiter', '', 'Weiterleiten', 'link')}</p></section></div>`;
}
// Personen und Läden werden erst mit „Speichern“ übernommen, bis dahin stehen sie im Entwurf
const MAXPERSONEN = 12; let hausEntwurf = null, hausStand = []; // hausStand: Personen, als die Seite gezeichnet wurde
function hausLesen() {
  if ($('#s-laeden')) hausEntwurf = {laeden:$('#s-laeden').value, personen:(hausEntwurf?.personen || hausStand).map((p, i) => ({...p, name:$('#s-p' + i).value}))};
  return hausEntwurf;
}
const SACHFELDER = ['name','kat','laeden','anzahl','notiz'], nurFelder = (o, f) => Object.fromEntries(f.filter(x => o[x] !== undefined).map(x => [x, o[x]]));
const umformen = (o, f) => Object.fromEntries(Object.entries(o).map(([id, x]) => [id, f(x)]).filter(x => x[1]));
async function sicherungBauen(wahl) {
  const t = {}, d = klon(daten); let fehlt = 0;
  if (wahl.includes('rezepte')) t.rezepte = umformen(d.rezepte, ({fuer, geprueft, foto, favorit, ...r}) => r);
  if (wahl.includes('angaben')) t.angaben = umformen(d.rezepte, r => ({fuer:r.fuer || [], geprueft:!!r.geprueft, favorit:!!r.favorit, beispiel:!!r.beispiel}));
  if (wahl.includes('sachen')) { t.sachen = umformen(d.waren, w => nurFelder(w, SACHFELDER));
    for (const [id, w] of Object.entries(d.waren)) if (fotoAdresse(w.foto)) try { t.sachen[id].foto = await fotoText(w.foto); } catch { fehlt++; } }
  if (wahl.includes('wagen')) t.wagen = umformen(d.waren, ({foto, ...w}) => w.imWagen && w);
  if (wahl.includes('wochenplan')) t.wochenplan = d.wochenplan;
  if (wahl.includes('einstellungen')) t.einstellungen = {haushalt:haus()};
  if (wahl.includes('fotos')) { t.fotos = {};
    for (const [id, r] of Object.entries(d.rezepte)) if (fotoAdresse(r.foto)) try {
      t.fotos[id] = await fotoText(r.foto);
    } catch { fehlt++; } }
  return [{app:'kochbuch', version:1, datum:iso(new Date()), teile:t}, fehlt];
}
async function sichernTun() {
  if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
  if (!platte) return melden('Sichern geht gerade nicht. Bitte die App ganz schließen und neu öffnen.');
  if (!sichern.length) return melden('Bitte mindestens eine Sache ankreuzen.');
  melden('Die Sicherung wird vorbereitet …');
  const [s, fehlt] = await sicherungBauen(sichern), text = JSON.stringify(s), name = `kochbuch-sicherung-${s.datum}.json`;
  try {
    herunterladen(name, text, 'application/json');
    if (!TEST && !fehlt && ['rezepte', 'fotos', 'angaben'].every(t => sichern.includes(t))) { lokalSchreiben(SKEY, {zuletzt:Date.now(), ab:Date.now() + 30 * TAG}); if (ort() === 'mehr') zeichnen(); }
    melden(fehlt ? `Gesichert, aber ${fehlt} ${fehlt === 1 ? 'Foto fehlt' : 'Fotos fehlen'}.` : 'Die Sicherung ist gespeichert.');
  } catch { melden('Die Datei konnte nicht gespeichert werden.'); }
}
// Alles aus einer Datei wird geprüft und auf bekannte Felder begrenzt
const txt = (x, n = 2000) => typeof x === 'string' ? x.slice(0, n) : '', reihe = x => Array.isArray(x) ? x : [], plus = (x, sonst) => Number.isFinite(x) && x > 0 ? x : sonst;
const katOk = x => RUBRIKEN.some(r => r[0] === x) ? x : 'sonst', texte = x => reihe(x).filter(y => typeof y === 'string' && y.trim()).map(y => y.slice(0, 80));
const stk = x => Math.min(999, Math.round(plus(x, 0)));
const bildFeld = w => typeof w.foto === 'string' && FOTO.test(w.foto) ? {foto:w.foto} : {};
const PRUEF = {
  rezepte:r => txt(r.titel).trim() && {titel:txt(r.titel), zeit:plus(r.zeit, 30), portionen:plus(r.portionen, 4), geraete:reihe(r.geraete).filter(g => Object.hasOwn(GERAET, g)), notiz:txt(r.notiz, 100000), quelle:txt(r.quelle, 10000), beispiel:!!r.beispiel, ...(r.neu ? {neu:true} : {}), ...Object.fromEntries(ARTEN.filter(a => typeof r[a] === 'boolean').map(a => [a, r[a]])), schritte:reihe(r.schritte).map(s => txt(s, 100000)).filter(Boolean),
    zutaten:reihe(r.zutaten).filter(x => x && txt(x.name).trim()).map(x => ({name:txt(x.name), menge:plus(x.menge, null), einheit:txt(x.einheit, 30), kat:katOk(x.kat), ...(x.vorrat ? {vorrat:true} : {}), ...(x.fest ? {fest:true} : {}), ...(txt(x.gruppe).trim() ? {gruppe:txt(x.gruppe, 80).trim()} : {}), ...(txt(x.eins) ? {eins:txt(x.eins)} : {})}))},
  fotos:f => typeof f === 'string' && FOTO.test(f) && f,
  angaben:a => ({fuer:texte(a.fuer), geprueft:!!a.geprueft, favorit:!!a.favorit, beispiel:!!a.beispiel}),
  sachen:w => txt(w.name).trim() && {name:txt(w.name), kat:katOk(w.kat), laeden:texte(w.laeden), ...('anzahl' in w ? {anzahl:stk(w.anzahl)} : {}), ...('notiz' in w ? {notiz:txt(w.notiz)} : {}), ...bildFeld(w)},
  wagen:w => txt(w.name).trim() && {name:txt(w.name), kat:katOk(w.kat), laeden:texte(w.laeden), imWagen:true, erledigt:!!w.erledigt, dringend:!!w.dringend, selbst:!!w.selbst, notiz:txt(w.notiz), extra:txt(w.extra), ...('ueblich' in w ? {anzahl:stk(w.ueblich), diesmal:stk(w.anzahl) && nurDiesmal({anzahl:stk(w.ueblich)}, stk(w.anzahl))} : {anzahl:stk(w.anzahl), diesmal:stk(w.diesmal)}), ...bildFeld(w), mengen:reihe(w.mengen).filter(m => m && typeof m === 'object').map(m => ({menge:plus(m.menge, null), einheit:txt(m.einheit, 30), von:txt(m.von), ...(txt(m.q) ? {q:txt(m.q)} : {}), ...(texte(m.essen).length ? {essen:reihe(m.essen).filter(x => typeof x === 'string').map(x => x.slice(0, 200))} : {})}))},
  wochenplan:p => { const l = reihe(p.essen).filter(e => e && (txt(e.rezept) || txt(e.text))).map(e => ({...(txt(e.rezept) ? {rezept:txt(e.rezept), personen:plus(e.personen, 4)} : {}), ...(texte(e.fuer).length ? {fuer:texte(e.fuer)} : {}), text:txt(e.text)})); return l.length && {essen:l}; },
  einstellungen:h => { const p = reihe(h.personen).filter(x => x && /^[\w-]{1,40}$/.test(x.id) && txt(x.name)).map(x => ({id:x.id, name:txt(x.name, 40)})).slice(0, MAXPERSONEN); return p.length && {personen:p, laeden:texte(h.laeden)}; }
};
async function dateiLesen(f) {
  try {
    let roh = await f.text(), bilder = [], bild = '';
    if (/^\s*</.test(roh)) { const seite = new DOMParser().parseFromString(roh, 'text/html'); bilder = [...seite.querySelectorAll('img[data-i]')]; bild = seite.getElementById('bild')?.getAttribute('src') || ''; roh = (seite.getElementById('kochbuch-liste') || seite.getElementById('kochbuch-rezept')).textContent; }
    const d = JSON.parse(roh); bilder.forEach(b => { const w = d.waren?.[b.dataset.i]; if (w) w.foto = b.getAttribute('src'); });
    if (d?.app === 'kochbuch' && d.art === 'einkaufsliste') {
      if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
      const l = reihe(d.waren).map(w => w && PRUEF.wagen(w)).filter(Boolean); if (!l.length) throw 0;
      return await listeHolen(l);
    }
    if (d?.app === 'kochbuch' && d.art === 'rezept') {
      if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
      const x = PRUEF.rezepte(d.rezept); if (!x) throw 0;
      return rezeptAnkunft(x, FOTO.test(bild) ? bild : '');
    }
    if (d?.app === 'kochbuch' && d.art === 'rezepte') {
      if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
      const l = reihe(d.rezepte).map(x => { const y = x && PRUEF.rezepte(x); return y && {...y, ...bildFeld(x)}; }).filter(Boolean); if (!l.length) throw 0;
      return rezepteAnkunft(l);
    }
    if (d?.app !== 'kochbuch' || !d.teile) throw 0;
    const teile = {};
    for (const [t] of TEILE) if (d.teile[t] && typeof d.teile[t] === 'object') {
      const o = {}; for (const [id, x] of Object.entries(d.teile[t])) if (/^[a-zA-Z0-9-]{1,2000}$/.test(id) && x && (t !== 'wochenplan' || /^\d{4}-\d\d-\d\d$/.test(id)) && (t !== 'einstellungen' || id === 'haushalt')) { const y = PRUEF[t](x); if (y) o[id] = y; }
      if (Object.keys(o).length) teile[t] = o;
    }
    if (!Object.keys(teile).length) throw 0;
    datei = {vom:/^\d{4}-\d\d-\d\d$/.test(d.datum) ? vonIso(d.datum).toLocaleDateString('de') : 'unbekannten Tag', teile}; holen = Object.keys(teile); if (ort() === 'mehr') zeichnen(); else { history.pushState(null, '', '#mehr'); zeichnen(); }
    $('#zurueckholen').scrollIntoView();
  } catch { melden('Diese Datei gehört nicht zum Kochbuch.'); }
}
// Gleich ist, was gleich heißt. Dieselbe Kennung kann auf einem anderen Handy ein anderes Rezept sein, das darf hier nichts überschreiben.
function zuordnen(ids, neu, da, frei) {
  const ziel = new Map(), weg = new Set(), g = s => klein(s).replace(/\s+/g, ' '), nimm = (id, z) => { ziel.set(id, z); weg.add(z); };
  for (const id of ids) if (da[id] && (!neu(id) || g(neu(id)) === g(da[id]))) nimm(id, id);
  for (const id of ids) if (!ziel.has(id)) { const z = Object.keys(da).find(x => !weg.has(x) && g(da[x]) === g(neu(id) || '')); if (z) nimm(id, z); }
  for (const id of ids) if (!ziel.has(id)) { let z = id, n = 2; while (da[z] || weg.has(z) || z !== id && ids.includes(z)) z = `${id}-${n++}`; nimm(id, z); }
  return id => ziel.get(id) || id;
}
let holtGerade = false;
async function holenTun() {
  if (holtGerade) return; if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
  if (!holen.length) return melden('Bitte mindestens eine Sache ankreuzen.');
  const T = Object.fromEntries(holen.map(t => [t, datei.teile[t]])), plan = [], ohne = new Set(), D = datei.teile, namen = (c, f) => Object.fromEntries(Object.entries(daten[c]).map(([id, x]) => [id, x[f]]));
  const rIds = [...new Set(['rezepte', 'angaben', 'fotos'].flatMap(t => Object.keys(D[t] || {})))], wIds = [...new Set(['sachen', 'wagen'].flatMap(t => Object.keys(D[t] || {})))];
  const rZiel = zuordnen(rIds, id => D.rezepte?.[id]?.titel, namen('rezepte', 'titel')), wZiel = zuordnen(wIds, id => (D.sachen?.[id] || D.wagen?.[id])?.name, namen('waren', 'name'));
  const gibt = id => daten.rezepte[rZiel(id)] || T.rezepte?.[id];
  // Je Eintrag nur einmal schreiben: Rezept, Foto und Angaben kommen zusammen
  for (const id of new Set([...Object.keys(T.rezepte || {}), ...Object.keys(T.angaben || {}), ...Object.keys(T.fotos || {})])) {
    if (!gibt(id)) { ohne.add(id); continue; }
    plan.push(['rezepte', rZiel(id), async () => {
      const alt = daten.rezepte[rZiel(id)] || {fuer:[], geprueft:false}, neu = {...nurFelder(alt, ['fuer','geprueft','foto','favorit',...ARTEN]), ...(T.rezepte?.[id] || alt), ...(T.angaben?.[id] || {})};
      if (T.fotos?.[id]) neu.foto = T.fotos[id];
      return neu;
    }]);
  }
  for (const id of new Set([...Object.keys(T.sachen || {}), ...Object.keys(T.wagen || {})])) plan.push(['waren', wZiel(id), async () => {
    const {foto, ...sache} = T.sachen?.[id] || {}, da = daten.waren[wZiel(id)], alt = da?.foto, neu = {...{imWagen:false, erledigt:false, dringend:false, notiz:'', mengen:[]}, ...da, ...sache, ...(T.wagen?.[id] || {})};
    if (foto) neu.foto = foto; else if (alt) neu.foto = alt; else delete neu.foto;
    return neu;
  }]);
  for (const c of ['wochenplan', 'einstellungen']) for (const [id, x] of Object.entries(T[c] || {})) plan.push([c, id, async () => c === 'wochenplan' ? {essen:x.essen.map(e => {
    if (!e.rezept) return e; const z = D.rezepte?.[e.rezept] ? rZiel(e.rezept) : e.rezept; return {...e, rezept:z};
  })} : x]);
  holtGerade = true; let gut = 0, schlecht = 0;
  for (const [c, id, f] of plan) {
    melden(`Wird zurückgeholt: ${gut + schlecht + 1} von ${plan.length}`);
    try { const neu = await f(); if (!speichern(c, id, neu) || !await ketten[c + '/' + id]) throw 0; gut++; } catch { schlecht++; }
  }
  if (T.einstellungen) hausEntwurf = null;
  // Filter auf Personen oder Läden, die es nach dem Zurückholen nicht mehr gibt, ließen sich nicht abwählen
  werAufraeumen(haus().personen); if (!haus().laeden.includes(ui.laden)) ui.laden = ''; merken();
  holtGerade = false; if (!schlecht) datei = null; zeichnen();
  melden(schlecht ? `${schlecht} von ${plan.length} Einträgen fehlen noch. Bitte noch einmal versuchen.` : ohne.size ? `Zurückgeholt. ${ohne.size} Angaben passten zu keinem Rezept.` : 'Alles ist zurückgeholt.');
}

const laedenVon = e => [...new Set(e.laeden.split(',').map(s => s.trim()).filter(Boolean))];
const hausGeaendert = () => !!hausEntwurf && JSON.stringify([laedenVon(hausEntwurf), hausEntwurf.personen.map(p => [p.id, p.name.trim()])]) !== JSON.stringify([haus().laeden, haus().personen.map(p => [p.id, p.name])]);
function hausSichern() {
  const e = hausLesen(); if (!e) return; const alt = haus(), laeden = laedenVon(e);
  const personen = e.personen.map(p => ({...p, name:p.name.trim() || alt.personen.find(x => x.id === p.id)?.name || ''})).filter(p => p.name);
  // Inzwischen in einem anderen Fenster dazugekommen: nicht wieder löschen
  if (personen.length) personen.push(...alt.personen.filter(p => ![...hausStand, ...personen].some(x => x.id === p.id)).slice(0, MAXPERSONEN - personen.length));
  if (!personen.length) { melden('Mindestens eine Person braucht einen Namen.'); return; }
  if (!speichern('einstellungen', 'haushalt', {personen, laeden})) return;
  hausEntwurf = null; werAufraeumen(personen); if (!laeden.includes(ui.laden)) ui.laden = ''; zeichnen(); melden('Gespeichert.');
  // An derselben Stelle steht ein anderer Name: vielleicht nur umbenannt, dann sollen die Sachen mitziehen
  const paare = laeden.length === alt.laeden.length ? alt.laeden.map((l, i) => [l, laeden[i]]).filter(([a, n]) => !laeden.includes(a) && !alt.laeden.includes(n) && waren().some(w => w.laeden.includes(a))) : [];
  if (!paare.length) return;
  bl = {paare}; oeffnen('Laden umbenannt?', `<p>Sollen die Sachen mit umziehen?</p><div class="wahl umzug">${paare.map(([a, n], i) => `<label><input type="checkbox" value="${i}" checked><span>${esc(a)} heißt jetzt ${esc(n)}</span></label>`).join('')}</div>`, k('zu', '', 'Nein, anderer Laden', 'knopf zwei') + k('laden-umzug', '', z('ok') + 'Ja', 'knopf'));
}

/* ---------- Meldung mit Rückgängig ---------- */
let meldUhr, meldTun;
function melden(text, knopf, tun) {
  clearTimeout(meldUhr); meldTun = tun;
  const box = MELDUNG; (blatt.open ? blatt : document.body).append(box);
  box.innerHTML = `<div><span>${esc(text)}</span>${knopf ? k('meld', '', esc(knopf)) : ''}</div>`;
  meldUhr = setTimeout(() => box.innerHTML = '', knopf ? 7000 : 4000);
}
blatt.addEventListener('close', () => document.body.append(MELDUNG));

/* ---------- Zeichnen ---------- */
const ort = () => { try { return decodeURIComponent(location.hash.slice(1)) || 'rezepte'; } catch { return 'rezepte'; } };
// listeHoehe: Stelle in der Rezeptliste, damit man nach einem Rezept dort weiterschaut. Der Browser soll nicht selbst scrollen.
let letzter = '', listeHoehe = 0; history.scrollRestoration = 'manual';
const einkaufsort = () => ort() === 'einkauf';
const OBEN = {rezepte:rezepteOben, einkauf:einkaufOben, plan:planOben};
const SEITEN = {rezepte:rezepteListe, einkauf:einkaufListe, plan:planSeite, mehr:mehrSeite, bearbeiten:bearbeitenSeite};
function zeichnen(vonAussen) {
  kochenMerken();
  if (ort() === 'bearbeiten' && !entwurf) history.replaceState(null, '', '#rezepte'); // mit der Zurück-Taste in ein schon gespeichertes Formular
  const o = ort(), form = o === 'bearbeiten';
  const offen = waren().filter(w => w.imWagen && !w.erledigt).length;
const tab = (h, i, t, mehr = '') => `<a href="#${h}" ${o === h || h === 'rezepte' && (form || o.startsWith('rezept-')) ? 'aria-current="page"' : ''}>${z(i)}${t}${mehr}</a>`;
  $('#nav').innerHTML = tab('rezepte', 'buch', 'Rezepte') + tab('plan', 'kalender', 'Plan') + tab('einkauf', 'wagen', 'Einkauf', offen ? `<span class="zahl" aria-label="${offen} offen">${offen}</span>` : '');
  if ((form || o === 'mehr') && vonAussen && letzter === o) return;
  const a = document.activeElement, sel = a?.id ? '#' + CSS.escape(a.id) : a?.dataset?.a ? `[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v)}"]` : '', pos = a?.selectionStart, innen = blatt.contains(a);
  const fach = $('#zutatchips')?.scrollTop;
  const warn = hinweis && bereit || hinweis && Object.keys(daten.rezepte).length ? `<p class="notiz" style="margin-bottom:16px">${esc(hinweis)}</p>` : '';
  const fest = SEITEN[o] === rezepteListe || !SEITEN[o] && !o.startsWith('rezept-'); document.body.classList.toggle('fest', fest);
  if (letzter === 'rezepte' && o !== letzter) listeHoehe = scrollY;
  hoehenMerken();
  const hoehe = scrollY, box = $('#inhalt'), felder = form || o === 'mehr'; if (felder) box.style.minHeight = box.offsetHeight + 'px';
  $('#oben').innerHTML = (fest ? rezepteOben : OBEN[o])?.() || '';
  $('#inhalt').innerHTML = warn + (o.startsWith('rezept-') ? rezeptSeite(o.slice(7)) : (SEITEN[o] || rezepteListe)());
  if (fach && $('#zutatchips')) $('#zutatchips').scrollTop = fach;
  if (felder) { alleWachsen(); box.style.minHeight = ''; if (letzter === o) scrollTo(0, hoehe); }
  wachHalten();
  if (letzter !== o) { scrollTo(0, o === 'rezepte' ? listeHoehe : 0); letzter = o; }
  else if (sel && !innen) { const e = $(sel); e?.focus({preventScroll:true}); if (pos != null && e?.setSelectionRange) try { e.setSelectionRange(pos, pos); } catch {} }
}
const nurListe = () => { hoehenMerken(); $('#inhalt').innerHTML = einkaufsort() ? einkaufListe() : rezepteListe(); };

/* ---------- Bedienung ---------- */
const tun = {
  fach:v => ui.fach = ui.fach === v ? '' : v,
  // Wer was mag, steht erst nach dem Prüfen fest. Beides zusammen fände nie etwas.
  'f-wer':v => { stufe('wer', v); if (ui.stand === 'nein') ui.stand = ''; },
  'f-favorit':() => ui.favorit = !ui.favorit, 'f-art':v => stufe('arten', v), 'f-stand':v => { ui.stand = ui.stand === v ? '' : v; if (ui.stand === 'nein') ui.wer = ui.werNur = []; },
  'art-wahl':id => { const r = rezepte().find(x => x.id === id); oeffnen('Was ist es?', `<p><b>${esc(r.titel)}</b></p>${artKacheln(r)}<p class="hinweis">Ihr könnt mehrere antippen.</p>`, k('zu', '', 'Fertig', 'knopf')); return 1; },
  art:(v, el) => { const i = v.lastIndexOf('|'), id = v.slice(0, i), a = v.slice(i + 1), an = !daten.rezepte[id][a]; if (speichern('rezepte', id, {[a]:an}, true)) el.setAttribute('aria-pressed', an); },
  favorit:id => speichern('rezepte', id, {favorit:!daten.rezepte[id].favorit}, true),
  'fuer-n':v => { const i = v.lastIndexOf('|'); portionen[v.slice(0, i)] = +v.slice(i + 1); },
  'f-geraet':v => stufe('geraete', v),
  'f-zeit':v => ui.zeit = ui.zeit === +v ? 0 : +v, 'f-zutat':v => ui.zutaten = umschalten(ui.zutaten, v),
  'f-weg':() => { Object.assign(ui, {wer:[], werNur:[], geraete:[], geraeteNur:[], zeit:0, zutaten:[], favorit:false, arten:[], artenNur:[], stand:'', suche:''}); zutatSuche = ''; },
  mehr:id => portionen[id] = Math.min(99, zielPortionen(rezepte().find(r => r.id === id)) + 1),
  weniger:id => portionen[id] = Math.max(1, zielPortionen(rezepte().find(r => r.id === id)) - 1),
  schritt:i => { const id = ort().slice(7); erledigt[id] = umschalten(erledigt[id] || [], +i); },
  korb:v => ui.korb = v, laden:v => ui.laden = v, eilig:() => ui.eilig = !ui.eilig,
  neu:() => { bearbeitenGehen(''); return 1; }, bearbeiten:id => { bearbeitenGehen(id); return 1; }, kopieren:id => { kopieren(id); return 1; },
  'kopie-neu':id => { if (kopie?.id !== id) kopieLoeschen(); entwurf = null; blatt.close(); kopieren(id); return 1; },
  'entwurf-auf':() => { location.hash = 'bearbeiten'; return 1; },
  'entwurf-neu':id => { kopieLoeschen(); entwurf = null; bearbeitenGehen(id); return 1; },
  'entwurf-weg':() => { entwurfWeg(); },
  pruefen:id => { pruefenFenster(id); return 1; }, einkaufen:id => { einkaufenFenster(id); return 1; },
  'k-rein':() => { einkaufenTun(); return 1; },
  haken:id => speichern('waren', id, {erledigt:!daten.waren[id].erledigt}, true),
  dringend:id => speichern('waren', id, {dringend:!daten.waren[id].dringend}, true),
  aendern:() => { ui.aendern = !ui.aendern; },
  rein:id => {
    const w = daten.waren[id], alt = {imWagen:!!w.imWagen, erledigt:!!w.erledigt, dringend:!!w.dringend, diesmal:w.diesmal || 0, extra:w.extra || '', mengen:w.mengen || []};
    if (!speichern('waren', id, {imWagen:!w.imWagen, selbst:!w.imWagen, erledigt:false, dringend:false, ...LEER}, true)) return;
    if (w.imWagen) melden(`Aus dem Wagen genommen: ${w.name}`, 'Zurücklegen', () => speichern('waren', id, alt, true));
  },
  ware:id => { wareFenster(id); return 1; }, 'ware-neu-in':kat => { wareFenster('', '', kat); return 1; }, 'ware-neu':v => { wareFenster('', v); return 1; },
  abschliessen:() => {
    const weg = waren().filter(w => w.imWagen && w.erledigt);
    for (const w of weg) if (!speichern('waren', w.id, {imWagen:false, erledigt:false, dringend:false, ...LEER, geholt:geholtMit(w)}, true)) return;
    melden('Weggeräumt. Die Sachen bleiben zur Auswahl gespeichert.', 'Rückgängig', () => weg.forEach(w => speichern('waren', w.id, {imWagen:true, erledigt:true, dringend:!!w.dringend, diesmal:w.diesmal || 0, extra:w.extra || '', mengen:w.mengen, geholt:w.geholt || []}, true)));
  },
  zu:() => { blatt.close(); return 1; }, 'schnitt-ja':() => { schnitt.close('ja'); return 1; }, 'schnitt-nein':() => { schnitt.close(''); return 1; },
  'bl-wahl':(v, el) => { const i = v.indexOf('|'), n = v.slice(0, i); bl[n] = umschalten(bl[n], v.slice(i + 1)); el.setAttribute('aria-pressed', bl[n].includes(v.slice(i + 1))); return 1; },
  'p-sichern':id => {
    const zeit = Math.round(zahlLesen($('#p-zeit').value)), port = Math.round(zahlLesen($('#p-port').value));
    if (!bl.fuer.length) { melden('Bitte antippen, wer es mag.'); return 1; }
    if (!zeit || !port) { melden('Bitte Minuten und Personen als Zahl eintragen.'); return 1; }
    const reihe = haus().personen.map(p => p.id), schon = daten.rezepte[id].geprueft;
    if (!speichern('rezepte', id, {geprueft:true, beispiel:false, neu:false, fuer:reihe.filter(p => bl.fuer.includes(p)), zeit, portionen:port}, true)) return 1;
    blatt.close(); melden(schon ? 'Gespeichert.' : 'Geprüft. Das Rezept kommt jetzt auch beim Filter „Wer?“.');
  },
  'p-zurueck':id => { speichern('rezepte', id, {geprueft:false}, true); blatt.close(); },
  'w-sichern':v => {
    const name = $('#w-name').value.trim(); if (!name) { melden('Die Sache braucht einen Namen.'); return 1; }
    if (waren().some(w => w.id !== bl.id && klein(w.name) === klein(name))) { melden(`„${name}“ gibt es schon.`); return 1; }
    wareSichern({name, kat:$('#w-kat').value, laeden:bl.laeden, notiz:$('#w-notiz').value.trim(), dringend:!!$('#w-eil')?.checked, anzahl:bl.anzahl, ...(bl.id && bl.anzahl !== (daten.waren[bl.id].anzahl || 0) ? {diesmal:0} : {})}, v !== 'liste'); return 1;
  },
  'w-n':v => { const n = Math.min(999, Math.max(1, (bl.anzahl || 1) + +v)); bl.anzahl = n; $('#w-n').textContent = n; return 1; },
  'w-foto-weg':() => { bl.foto = ''; bl.neu = null; $('#w-bild').innerHTML = wareBildFeld(); return 1; },
  'foto-gross':id => { const w = daten.waren[id]; oeffnen(esc(w.name), `<img class="grossfoto" src="${fotoAdresse(w.foto)}" alt="Foto von ${esc(w.name)}">`, ''); return 1; },
  anzahl:id => { anzahlFenster(id); return 1; },
  'anzahl-nimm':v => { const i = v.lastIndexOf('|'); if (!speichern('waren', v.slice(0, i), {diesmal:nurDiesmal(daten.waren[v.slice(0, i)], +v.slice(i + 1))}, true)) return 1; blatt.close(); },
  'anzahl-zahl':id => { const n = Math.round(zahlLesen($('#a-zahl').value)); if (!n || n > 999) { melden('Bitte eine Zahl antippen oder eintragen.'); return 1; } if (!speichern('waren', id, {diesmal:nurDiesmal(daten.waren[id], n)}, true)) return 1; blatt.close(); },
  'w-raus':id => { speichern('waren', id, {imWagen:false, erledigt:false, dringend:false, ...LEER}, true); blatt.close(); },
  'w-loeschen':id => { const alt = klon(daten.waren[id]); if (!speichern('waren', id, null)) return 1; blatt.close(); melden(`Gelöscht: ${alt.name}`, 'Rückgängig', () => speichern('waren', id, alt)); },
  's-dazu':() => { const e = hausLesen(); if (e.personen.length < MAXPERSONEN) e.personen.push({id:'p' + Date.now().toString(36) + e.personen.length, name:''}); zeichnen(); $('#s-p' + (e.personen.length - 1))?.focus(); return 1; },
  's-weg':i => { hausLesen().personen.splice(+i, 1); },
  's-sichern':() => { hausSichern(); return 1; }, 's-verwerfen':() => { hausEntwurf = null; },
  'laden-umzug':() => {
    const neu = new Map([...blatt.querySelectorAll('.umzug input:checked')].map(x => bl.paare[x.value]));
    for (const w of waren()) if (w.laeden.some(l => neu.has(l)) && !speichern('waren', w.id, {laeden:[...new Set(w.laeden.map(l => neu.get(l) || l))]}, true)) return 1;
    blatt.close(); melden('Gespeichert.');
  },
  einbauen:() => { const e = einbau; if (!e) { installHilfe(); return 1; } einbau = null; e.prompt(); },
  sichern:() => { sichernTun(); return 1; }, 'sichern-spaeter':() => { lokalSchreiben(SKEY, {...sicherung(), ab:Date.now() + 7 * TAG}); }, holen:() => { holenTun(); return 1; }, 'holen-nein':() => { datei = null; },
  schicken:() => { schickenFenster(); return 1; },
  'v-kopie':() => {
    const t = listeText(), gut = () => { blatt.close(); melden('Kopiert. Jetzt in eine Nachricht einfügen.'); };
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(gut, () => melden('Kopieren geht hier nicht. Bitte die WhatsApp-Nachricht nehmen.')); return 1;
  },
  'v-wa':() => 1, 'v-datei':() => { listenFotos().then(f => dateiSchicken(`einkaufsliste-${iso(new Date())}.html`, listeDatei(f))); return 1; },
  'rezept-schicken':id => { rezeptSchicken(id); return 1; }, 'v-rezept':id => { rezeptDateiSchicken(id); return 1; }, ankunft:id => { ankunftNehmen(id); return 1; }, 'ankunft-alle':() => { rezepteNehmen(); return 1; },
  woche:v => { woche = +v ? woche + +v : 0; },
  'bl-n':v => { bl.n = Math.min(99, Math.max(1, bl.n + +v)); $('#bl-n').textContent = bl.n; return 1; },
  'pl-wer':v => {
    const l = v === ALLE ? [ALLE] : umschalten(bl.fuer.filter(x => x !== ALLE), v); bl.fuer = l.length ? esser(l) : [ALLE]; bl.n = wieViele(bl.fuer);
    document.querySelectorAll('#pl-wer button').forEach(b => b.setAttribute('aria-pressed', bl.fuer.includes(b.dataset.v))); if ($('#bl-n')) $('#bl-n').textContent = bl.n; return 1;
  },
  'plan-neu':t => { planNeu(t); return 1; }, 'plan-aendern':v => { planAendern(v); return 1; }, einplanen:id => { einplanenFenster(id); return 1; },
  'plan-nimm':id => { if (!planSpeichern(bl.tag, [...essen(bl.tag), {rezept:id, personen:bl.n, fuer:bl.fuer, text:daten.rezepte[id].titel}])) return 1; blatt.close(); },
  'plan-text':() => { const text = $('#pl-text').value.trim(); if (!text) { melden('Bitte ein Rezept antippen oder etwas eintippen.'); return 1; } if (!planSpeichern(bl.tag, [...essen(bl.tag), {text, fuer:bl.fuer}])) return 1; blatt.close(); },
  'plan-tag':t => { if (!planSpeichern(t, [...essen(t), {rezept:bl.id, personen:bl.n, fuer:bl.fuer, text:daten.rezepte[bl.id].titel}])) return 1; blatt.close(); melden(`Eingeplant für ${tagName(t, true)}, ${kurzDatum(t)}`, 'Zum Plan', () => { woche = Math.floor(Math.round((vonIso(t) - tagPlus(montag(), -woche * 7)) / 864e5) / 7); location.hash = 'plan'; }); },
  'plan-weg':() => { const x = planOhne(), t = bl.tag; blatt.close(); if (!x || !planSpeichern(t, x[1])) return;
    const weg = x[0].rezept && t >= iso(new Date()) && tage().includes(t) ? planNachziehen() : [], raus = weg.filter(w => !daten.waren[w.id].imWagen).length;
    melden('Aus dem Plan genommen.' + (!raus ? '' : offenePlanung().length ? ' Was nur dafür war, ist auch aus dem Wagen.' : ' Die Zutaten sind auch aus dem Wagen.'), 'Rückgängig', () => { planSpeichern(t, [...essen(t), x[0]]); weg.forEach(w => speichern('waren', w.id, {mengen:w.mengen, imWagen:true}, true)); });
  },
  'plan-sichern':() => {
    const x = planOhne(), ziel = $('#pl-tag').value; if (!x) { blatt.close(); return; }
    const e = {...x[0], fuer:bl.fuer, ...(bl.text ? {} : {personen:bl.n})}, l = x[1];
    if (ziel === bl.tag) l.splice(x[2], 0, e); else if (!planSpeichern(ziel, [...essen(ziel), e])) return 1;
    planSpeichern(bl.tag, l); blatt.close();
  },
  'plan-auf':v => { const [t, i] = v.split('|'), e = essen(t)[i]; portionen[e.rezept] = e.personen; location.hash = 'rezept-' + e.rezept; return 1; },
  'plan-kaufen':() => { const l = offenePlanung(), q = planWoche(); kaufFenster(`${l.length} ${l.length === 1 ? 'Gericht' : 'Gerichte'} aus dem Wochenplan.`, sammeln(l, q), q, 'Wochenplan'); return 1; },
  timer:v => { const [sek, i] = v.split('|'); timerStart(+sek, `${daten.rezepte[ort().slice(7)].titel}, Schritt ${+i + 1}`, true); return 1; },
  'timer-eigen':id => { timerFenster(id); return 1; },
  't-min':n => { timerStart(n * 60, bl.name); blatt.close(); return 1; },
  't-los':() => { const n = zahlLesen($('#t-min').value); if (!n || n > 1440) { melden('Bitte die Minuten als Zahl eintragen.'); return 1; } timerStart(Math.round(n * 60), bl.name); blatt.close(); return 1; },
  't-pause':id => { const t = timer.find(x => x.id === id); if (t.rest) { t.ende = Date.now() + t.rest; delete t.rest; } else if (t.ende > Date.now()) t.rest = t.ende - Date.now(); timerZeigen(); return 1; },
  't-weg':id => { timer = timer.filter(x => x.id !== id); timerZeigen(); return 1; },
  'foto-weg':id => { const alt = daten.rezepte[id].foto; if (speichern('rezepte', id, {foto:''}, true)) melden('Foto entfernt.', 'Rückgängig', () => fotoZurueck(id, alt)); },
  meld:() => { const f = meldTun; MELDUNG.innerHTML = ''; f?.(); },
  'e-geraet':v => { const l = umschalten(entwurf.geraete, v); entwurf.geraete = Object.keys(GERAET).filter(g => l.includes(g)); },
  'e-zut-neu':i => { entwurf.zutaten.splice(+i, 0, {name:'',menge:'',einheit:'g',kat:'sonst',vorrat:false}); zeichnen(); $('#e-zn' + i)?.focus(); return 1; },
  'e-kopf-neu':() => { entwurf.zutaten.push({kopf:''}); zeichnen(); $('#e-zk-' + (entwurf.zutaten.length - 1))?.focus(); return 1; },
  'e-kopf-hoch':i => { const l = entwurf.zutaten; [l[i - 1], l[i]] = [l[i], l[i - 1]]; zeichnen(); ($(`[data-a="e-kopf-hoch"][data-v="${i - 1}"]`) || $('#e-zk-' + (i - 1)))?.focus(); return 1; },
  'e-liste':i => { const x = entwurf.zutaten[i]; delete x.frei; x.einheit = einheitRein(x.einheit); },
  'e-zut-weg':i => { const x = entwurf.zutaten[i]; zeileWeg('zutaten', i, istKopf(x) ? x.kopf && 'Überschrift' : (x.name || x.menge) && 'Zutat'); },
  'e-s-neu':() => { entwurf.schritte.push(''); zeichnen(); $('#e-s' + (entwurf.schritte.length - 1))?.focus(); return 1; },
  'e-s-weg':i => { zeileWeg('schritte', i, entwurf.schritte[i].trim() && 'Schritt'); },
  'e-s-hoch':i => { const s = entwurf.schritte; [s[i - 1], s[i]] = [s[i], s[i - 1]]; },
  'e-marke':v => { const i = v.slice(0, v.indexOf('|')), n = `[${v.slice(v.indexOf('|') + 1)}]`, t = $('#e-s' + i); t.setRangeText(n, t.selectionStart, t.selectionEnd, 'end'); entwurf.schritte[i] = t.value; wachsen(t); t.focus(); return 1; },
  'e-abbruch':() => { const id = entwurf.id; if (kopie && kopie.id === id && daten.rezepte[id]) return kopieWeg(); entwurfWeg(); verlassen(id ? 'rezept-' + id : 'rezepte'); return 1; },
  'e-sichern':() => { entwurfSichern(); return 1; },
  'e-loeschen':id => { const alt = klon(daten.rezepte[id]); if (!speichern('rezepte', id, null)) return 1; entwurf = kopie = null; verlassen('rezepte'); melden(`„${alt.titel}“ ist gelöscht.`, 'Rückgängig', () => speichern('rezepte', id, alt)); return 1; }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (e.target === blatt) return blattFragen() || blatt.close();
  if (!b || b.disabled || !entwurf && b.dataset.a.startsWith('e-')) return; // beim Seitenwechsel noch schnell getippt
  if (tun[b.dataset.a](b.dataset.v, b) !== 1) zeichnen();
  if (/^f-/.test(b.dataset.a)) scrollTo(0, 0); // die neue Auswahl von vorn zeigen
  merken();
});
document.addEventListener('toggle', e => {
  const r = e.target.dataset?.rubrik; if (!r || ui.warensuche) return;
  ui.auf = e.target.open ? [...new Set([...ui.auf, r])] : ui.auf.filter(x => x !== r); merken();
}, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.classList.contains('eine') && /[\r\n]/.test(t.value)) { const i = t.selectionStart; t.value = t.value.replace(/\r?\n/g, ' '); t.setSelectionRange(i, i); }
  if (t.tagName === 'TEXTAREA') wachsen(t);
  if (t.id === 's-laeden' || /^s-p\d+$/.test(t.id)) hausLesen();
  if (t.id === 'suche') { ui.suche = t.value; nurListe(); scrollTo(0, 0); }
  if (t.id === 'pl-suche') blatt.querySelector('.rezwahl').innerHTML = planRezepte(t.value);
  if (t.id === 'warensuche') { ui.warensuche = t.value; nurListe(); }
  if (t.id === 'zutat-suche') { zutatSuche = t.value; $('#zutatchips').innerHTML = zutatChips(); }
  if (t.dataset.f && entwurf) {
    const p = t.dataset.f.split('.'), z = p.slice(0, -1).reduce((o, x) => o[x], entwurf);
    if (p[2] === 'einheit' && t.tagName === 'SELECT' && t.value === '*') { Object.assign(z, {einheit:'', frei:true}); zeichnen(); $('#' + t.id)?.focus(); return; }
    z[p.at(-1)] = t.type === 'checkbox' ? t.checked : t.value;
    if (t.id === 'e-titel') $('#e-doppelt').textContent = nameVergeben(t.value, entwurf.id) ? DOPPELT : '';
  }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.isComposing && e.target.classList?.contains('eine')) e.preventDefault(); });
// Handy gedreht oder Schrift fertig geladen: die Zeilen brechen anders um
let breite = innerWidth; addEventListener('resize', () => { if (breite !== innerWidth) { breite = innerWidth; alleWachsen(); } });
document.fonts?.ready.then(alleWachsen);
// Foto nicht erreichbar: die Zeichnung springt ein
document.addEventListener('error', e => { const t = e.target; if (t.matches?.('img.foto')) t.outerHTML = gericht(); else if (t.matches?.('img.wfoto')) t.outerHTML = wareBild(t.dataset.name, t.dataset.kat); }, true);
const markenNeu = () => entwurf.schritte.forEach((s, i) => { const f = $('#e-s' + i)?.closest('.zedit').querySelector('.chips'); if (f) f.innerHTML = markenChips(i); });
// Zutat umbenannt: die Platzhalter in den Schritten ziehen mit um
document.addEventListener('focusin', e => { if (/^zutaten\.\d+\.name$/.test(e.target.dataset?.f)) e.target.dataset.vorher = e.target.value; });
document.addEventListener('change', e => {
  const q = e.target;
  if ((q.id === 'foto' || q.id === 'foto-wahl') && q.files[0]) { fotoNehmen(q.dataset.id, q.files[0]); q.value = ''; return; }
  if ((q.id === 'w-foto' || q.id === 'w-foto-wahl') && q.files[0]) { wareFoto(q.files[0]); q.value = ''; return; }
  if (['datei', 'liste', 'rezept-datei'].includes(q.id) && q.files[0]) { dateiLesen(q.files[0]); q.value = ''; return; }
  if (q.dataset?.teil) { const l = umschalten(q.dataset.teil === 's' ? sichern : holen, q.value); if (q.dataset.teil === 's') sichern = l; else holen = l; return; }
  const t = e.target; if (!entwurf || !/^zutaten\.\d+\.(name|menge|einheit)$/.test(t.dataset?.f)) return;
  if (!t.dataset.f.endsWith('.name')) return markenNeu();
  const alt = (t.dataset.vorher || '').trim(), neu = t.value.trim(), x = entwurf.zutaten[t.dataset.f.split('.')[1]];
  if (alt !== neu) delete x.eins;
  const rest = nurZutaten(entwurf.zutaten).some(y => klein(y.name) === klein(alt));
  if (alt && neu && !rest) entwurf.schritte = entwurf.schritte.map(s => s.replace(KLAMMER, (g, i) => klein(i) === klein(alt) ? `[${neu}]` : klein(i.match(TEILMENGE)?.[1] || '') === klein(alt) ? `[${neu}${i.slice(alt.length)}]` : g));
  t.dataset.vorher = neu;
  entwurf.schritte.forEach((s, i) => { const f = $('#e-s' + i); if (f) { f.value = s; wachsen(f); } }); markenNeu();
});
// Die App bleibt auf dem Handy oft tagelang offen: „Heute“ muss stimmen, und laufende Timer halten den Bildschirm wieder an
let gezeigt = iso(new Date());
const neuerTag = () => { if (gezeigt !== iso(new Date()) && !blatt.open) { gezeigt = iso(new Date()); woche = 0; zeichnen(true); } };
setInterval(neuerTag, 30000);
document.addEventListener('visibilitychange', () => {
  if (document.hidden) return;
  neuerTag();
  if (timer.length) timerZeigen(); else wachHalten();
});
for (const a of ['input', 'change', 'click']) document.addEventListener(a, entwurfMerken);
addEventListener('hashchange', () => { if (ort() !== 'bearbeiten') herkunft = ''; if (!hausGeaendert()) hausEntwurf = null; else if (letzter === 'mehr' && ort() !== 'mehr') setTimeout(() => hausGeaendert() && melden('Läden und Namen sind noch nicht gespeichert.', 'Speichern', hausSichern)); if (ort() !== 'bearbeiten' && !angefangen()) {
    const id = kopie?.id, zurueck = !schreibt && kopieLoeschen(); entwurf = null; entwurfMerken();
    if (zurueck) { if (ort() === 'rezept-' + id) history.replaceState(null, '', '#rezepte'); melden('Kopie verworfen.', 'Rückgängig', () => { zurueck(); kopie = null; location.hash = 'rezept-' + id; }); }
  } if (blatt.open) blatt.close(); zeichnen(); });

// Aus einer anderen App geteilte Datei, der Service Worker hat sie abgelegt
async function geteiltesHolen() {
  if (!new URLSearchParams(location.search).has('geteilt')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  try { const c = await caches.open('geteilt'), a = await c.match('geteilt'); if (!a) throw 0; await c.delete('geteilt'); dateiLesen(await a.blob()); } catch { melden('Die Datei ist nicht angekommen. Bitte über „Liste holen“ auswählen.'); }
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); einbau = e; appDa = false; localStorage.removeItem(APPKEY); installNeu(); });
addEventListener('appinstalled', () => { einbau = null; lokalSchreiben(APPKEY, 1); installNeu(); });
navigator.getInstalledRelatedApps?.().then(l => { if (l.length && !einbau) { appDa = true; installNeu(); } }).catch(() => {});
// Updates: Jede neue Version wartet, bis jemand im Fenster des Fuchses zustimmt
const VERSION = window.FUCHS_NEUIGKEITEN[0][0];
let anmeldung = null, neuladen = false;
const wartetUpdate = () => !!(anmeldung?.waiting && navigator.serviceWorker.controller);
async function updateSuchen() {
  if (TEST) return melden('Updates gibt es nur in der echten App.');
  if (wartetUpdate()) return FuchsFenster.angebot(true);
  if (!anmeldung) return melden('Updates gehen in diesem Browser nicht.');
  if (!navigator.onLine) return melden('Dafür brauchst du kurz Internet.');
  melden('Ich suche nach einer neuen Version …');
  try {
    await anmeldung.update();
    const w = anmeldung.installing;
    if (w) await new Promise(ja => w.addEventListener('statechange', () => ['installed', 'redundant'].includes(w.state) && ja()));
    if (wartetUpdate()) { MELDUNG.innerHTML = ''; FuchsFenster.angebot(true); } else melden('Du hast schon die neueste Version.');
  } catch { melden('Die Suche hat nicht geklappt. Bitte später noch einmal.'); }
}
FuchsFenster.start({
  version: VERSION, prefix: 'kochbuch-', bild: TEST ? $('.logo').src : 'fuchs-koch.webp', url: 'https://kochbuch.fuchs-boule.de/', betreff: 'Unser Kochbuch',
  text: 'Schau mal, das Fuchs-Kochbuch 🦊 Rezepte, Wochenplan und Einkaufsliste in einer App. Kostenlos und auch ohne Internet:',
  sicher: 'Deine Rezepte, Fotos und Listen bleiben erhalten.',
  wartet: wartetUpdate, frei: () => !TEST && !blatt.open && !schnitt.open && ort() !== 'bearbeiten',
  installieren: async () => { if (!anmeldung?.waiting) throw Error('Bitte die App neu öffnen.'); neuladen = true; anmeldung.waiting.postMessage({type:'SKIP_WAITING'}); }
});
if (!TEST && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuladen) location.reload(); });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => {
    anmeldung = r; if (wartetUpdate()) FuchsFenster.angebot();
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && wartetUpdate()) FuchsFenster.angebot(); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
Object.assign(tun, {update:() => { updateSuchen(); return 1; }, neues:() => { FuchsFenster.neuigkeiten(); return 1; }, weiter:() => { FuchsFenster.teilen(); return 1; }});
window.Kochbuch = {$, ort, TEST, version:VERSION, tun, k, z, esc, oeffnen, blatt, melden, testKopie, testLeeren, updateSuchen};
$('#mehr').innerHTML = z('zahnrad');
zeichnen(); timerZeigen(); lokalStarten();
}
