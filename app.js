{
const $ = s => document.querySelector(s);
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const klon = o => JSON.parse(JSON.stringify(o));
const klein = s => String(s).trim().toLocaleLowerCase('de');
const kennung = s => klein(s).replace(/ä/g,'ae').replace(/ö/g,'oe').replace(/ü/g,'ue').replace(/ß/g,'ss').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'') || 'x' + Date.now();
const RUBRIKEN = [['obst','Obst'],['gemuese','Gemüse & Kräuter'],['fleisch','Fleisch & Fisch'],['back','Brot & Brötchen'],['kuehl','Milch, Eier & Käse'],['vorrat','Nudeln, Reis & Vorrat'],['gewuerz','Gewürze'],['tk','Tiefkühl'],['trinken','Getränke'],['haushalt','Haushalt'],['sonst','Sonstiges']];
const ZEITEN = [[15,'15'],[30,'30'],[45,'45'],[60,'60'],[999,'Über 60']];
const STANDARD = {personen:[{id:'papa',name:'Papa'},{id:'mama',name:'Mama'},{id:'tochter',name:'Tochter'},{id:'sohn',name:'Sohn'}], laeden:['Aldi','Marktkauf','NP','Lidl','Baugeschäft']};

/* ---------- Speicher: gemeinsame Datenbank der Vorschau, sonst nur dieses Gerät ---------- */
const daten = {rezepte:{}, waren:{}, einstellungen:{}, wochenplan:{}};
const sicher = {rezepte:{}, waren:{}, einstellungen:{}, wochenplan:{}};
let db = null, ablage = null, laden = null, bereit = false, hinweis = '';
const ketten = {};
const TEST = !window.claude && location.pathname.endsWith('/test/'), ENDE = TEST ? '.test' : '', UIKEY = 'kochbuch.ansicht2' + ENDE;
const lokalLesen = k => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const lokalSchreiben = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch { return false; } };

// Ohne Claude liegen die Daten in der Datenbank des Browsers, ein Eintrag je Rezept, Sache oder Tag
let platte = null;
const funk = 'BroadcastChannel' in window ? new BroadcastChannel('kochbuch' + ENDE) : null;
const aufPlatte = (art, f) => new Promise((ja, nein) => { const t = platte.transaction('daten', art), q = f(t.objectStore('daten')); t.oncomplete = () => ja(q?.result); t.onerror = t.onabort = () => nein(t.error); });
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
  } catch { platte = null; hinweis = 'Dieses Gerät kann gerade nichts dauerhaft speichern. Ist vielleicht ein privates Fenster offen?'; }
  bereit = true; zeichnen(); geteiltesHolen();
}
funk?.addEventListener('message', e => { const {c, id, wert} = e.data; if (!platte) return; daten[c] = {...daten[c]}; if (wert === null) { delete daten[c][id]; delete sicher[c][id]; } else daten[c][id] = sicher[c][id] = wert; zeichnen(true); });
async function lokalSichern(c, id, wert) {
  if (!platte) return;
  await aufPlatte('readwrite', s => wert === null ? s.delete(c + '/' + id) : s.put(wert, c + '/' + id));
  if (wert === null) delete sicher[c][id]; else sicher[c][id] = wert;
  funk?.postMessage({c, id, wert});
}
// Für die Fuchs-Zentrale: Die Testversion arbeitet mit einer Kopie in einer eigenen Datenbank
async function testSchreiben(f) { const d = await oeffneDb('kochbuch.test'); try { await new Promise((ja, nein) => { const t = d.transaction('daten', 'readwrite'); f(t.objectStore('daten')); t.oncomplete = ja; t.onerror = t.onabort = () => nein(t.error); }); } finally { d.close(); } }
const testLeeren = () => testSchreiben(s => s.clear());
const testKopie = () => testSchreiben(s => { s.clear(); s.put(1, 'angelegt'); for (const c in daten) for (const [id, x] of Object.entries(daten[c])) s.put(x, c + '/' + id); });
async function starten() {
  if (!window.claude?.use) return lokalStarten();
  const uhr = setTimeout(() => { hinweis = 'Die gespeicherten Daten sind gerade nicht erreichbar. Ich versuche es weiter.'; zeichnen(); }, 10000);
  try { db = await window.claude.use('db'); } catch { db = null; }
  window.claude.use('assets').then(a => { ablage = a; zeichnen(true); }, () => {});
  window.claude.use('downloads').then(a => { laden = a; }, () => {});
  if (!db) { clearTimeout(uhr); hinweis = 'Änderungen werden hier nur auf diesem Gerät gespeichert.'; return lokalStarten(); }
  const offen = new Set(Object.keys(daten));
  for (const c of Object.keys(daten)) db.collection(c).onSnapshot(snap => {
    const neu = Object.fromEntries(snap.docs.map(d => [d.id, d.data()]));
    daten[c] = neu;
    if (!snap.metadata.fromCache) {
      if (!snap.metadata.hasPendingWrites) sicher[c] = neu;
      offen.delete(c);
      if (!offen.size) { bereit = true; hinweis = ''; clearTimeout(uhr); }
    }
    zeichnen(true);
  }, () => { clearTimeout(uhr); bereit = false; hinweis = 'Die Verbindung zum Speicher ist weg. Bitte die Seite neu öffnen.'; zeichnen(true); });
}
// teil = nur diese Felder ändern, sonst ganzes Dokument ersetzen; null = löschen
function speichern(c, id, wert, teil) {
  if (!bereit) { melden('Einen Moment, die Daten werden noch geladen.'); return false; }
  const alt = daten[c][id];
  daten[c] = {...daten[c]};
  if (wert === null) delete daten[c][id]; else daten[c][id] = teil ? {...alt, ...wert} : wert;
  const ref = db?.doc(c + '/' + id), kopie = wert && klon(wert), ganz = wert && klon(daten[c][id]);
  const tun = () => !db ? lokalSichern(c, id, ganz) : kopie === null ? ref.delete() : teil ? ref.update(kopie) : ref.set(kopie);
  const k = c + '/' + id;
  ketten[k] = (ketten[k] || Promise.resolve()).then(tun)
    .catch(e => { if (e?.code !== 'unavailable') throw e; return new Promise(r => setTimeout(r, 600 + Math.random() * 600)).then(tun); })
    .then(() => true, () => {
      daten[c] = {...daten[c]};
      if (sicher[c][id]) daten[c][id] = sicher[c][id]; else delete daten[c][id];
      melden('Das konnte nicht gespeichert werden.'); zeichnen(true); return false;
    });
  return true;
}
const haus = () => ({...STANDARD, ...daten.einstellungen.haushalt});

/* ---------- Zustand der Ansicht ---------- */
const ui = {wer:[], geraete:[], zeit:0, zutaten:[], favorit:false, stand:'', suche:'', fach:'', korb:'wagen', laden:'', eilig:false, auf:[], warensuche:'', ...lokalLesen(UIKEY)};
let portionen = {}, erledigt = {}, entwurf = null, zutatSuche = '';
const merken = () => lokalSchreiben(UIKEY, {...ui, suche:'', warensuche:'', fach:'', aendern:false});
const umschalten = (liste, v) => liste.includes(v) ? liste.filter(x => x !== v) : [...liste, v];

/* ---------- Mengen ---------- */
const BRUCH = {0.25:'¼', 0.5:'½', 0.75:'¾'};
function zahl(n) {
  const g = Math.floor(n), r = Math.round((n - g) * 100) / 100;
  return BRUCH[r] ? (g || '') + BRUCH[r] : n.toLocaleString('de', {maximumFractionDigits:2});
}
function rund(n, einheit) {
  if (['g','ml'].includes(einheit)) return n >= 100 ? Math.round(n / 5) * 5 : n >= 5 ? Math.round(n) : Math.max(.25, Math.round(n * 4) / 4);
  return n >= 10 ? Math.round(n) : Math.max(.25, Math.round(n * 4) / 4);
}
function menge(n, einheit, faktor = 1) {
  if (n === null || n === undefined || n === '') return einheit || '';
  n *= faktor; if (faktor !== 1) n = rund(n, einheit);
  if (n >= 1000 && einheit === 'g') return zahl(n / 1000) + ' kg';
  if (n >= 1000 && einheit === 'ml') return zahl(n / 1000) + ' l';
  return zahl(n) + (einheit ? ' ' + einheit : '');
}
const faktorVon = (x, f) => x.fest ? 1 : f;
function nameVon(x, n, f) {
  if (!x.eins || n === null || n === undefined) return x.name;
  return (f === 1 ? n : rund(n * f, x.einheit)) <= 1 ? x.eins : x.name;
}
const zahlLesen = s => { const t = String(s ?? '').trim().replace(',', '.'); if (!t) return null; const n = Number(t); return n > 0 ? n : NaN; };
function marke(innen, zutaten) {
  const finde = n => zutaten.find(x => klein(x.name) === klein(n));
  let m = innen.match(/^=\s*([\d.,]+)\s*(\S*)\s*(.*)$/);
  if (m && zahlLesen(m[1])) return {frei:true, n:zahlLesen(m[1]), einheit:m[2], text:m[3]};
  const ganz = finde(innen); if (ganz) return {x:ganz, n:ganz.menge};
  m = innen.match(/^(.+?)\s+([\d.,]+)$/);
  const x = m && finde(m[1]); return x && zahlLesen(m[2]) ? {x, n:zahlLesen(m[2])} : null;
}
const schrittText = (s, zutaten, f) => String(s).split(/\[([^\]]+)\]/).map((t, i) => {
  if (!(i % 2)) return esc(t);
  const m = marke(t, zutaten); if (!m) return esc(t);
  if (m.frei) return `<span class="m">${esc(menge(m.n, m.einheit, f))}</span> ${esc(m.text)}`;
  const g = faktorVon(m.x, f);
  return `<span class="m">${esc(menge(m.n, m.x.einheit, g))} ${esc(nameVon(m.x, m.n, g))}</span>`;
}).join('');

/* ---------- Bausteine ---------- */
const k = (a, v, inhalt, klasse = '', mehr = '') => `<button type="button" data-a="${a}" data-v="${esc(v)}" class="${klasse}" ${mehr}>${inhalt}</button>`;
const gedrueckt = b => `aria-pressed="${!!b}"`;
const kopf = id => { const p = haus().personen, i = p.findIndex(x => x.id === id); return svg48(anfang(i < 0 ? '?' : p[i].name, i)); };
const personName = id => haus().personen.find(p => p.id === id)?.name || id;
const liste = l => l.length < 2 ? l.join('') : l.slice(0, -1).join(', ') + ' und ' + l.at(-1);

/* ---------- Rezepte ---------- */
const rezepte = () => Object.entries(daten.rezepte).map(([id, r]) => ({zutaten:[], schritte:[], geraete:[], fuer:[], ...r, id})).sort((a, b) => (a.reihe ?? 999) - (b.reihe ?? 999) || a.titel.localeCompare(b.titel, 'de'));
const passt = (r, ohne) => {
  const s = klein(ui.suche);
  return (!s || klein(r.titel).includes(s) || r.zutaten.some(x => klein(x.name).includes(s)))
    && (!ui.wer.length || (r.geprueft && ui.wer.every(p => r.fuer.includes(p))))
    && (!ui.favorit || r.favorit) && (!ui.stand || (ui.stand === 'ja') === !!r.geprueft)
    && (ohne === 'geraete' || !ui.geraete.length || r.geraete.every(g => ui.geraete.includes(g)))
    && (!ui.zeit || (ui.zeit === 999 ? r.zeit > 60 : r.zeit <= ui.zeit))
    && ui.zutaten.every(n => r.zutaten.some(x => klein(x.name) === n));
};
const status = r => r.geprueft ? `<span class="status ja">${z('ok')}Geprüft</span>` : `<span class="status nein">${z('uhr')}Nicht geprüft</span>`;
const stern = r => k('favorit', r.id, z('stern'), 'rund stern', `${gedrueckt(r.favorit)} aria-label="${esc(r.titel)} ist ein Favorit"`);
const meta = r => `<div class="meta"><span>${z('uhr')}${r.geprueft ? '' : 'ca. '}${esc(r.zeit)} Min.</span>${r.geraete.filter(g => GERAET[g]).map(g => `<span>${svg48(GERAET[g].bild)}${GERAET[g].name}</span>`).join('')}</div>`;
const koepfe = r => r.geprueft && r.fuer.length ? `<div class="koepfe" role="img" aria-label="Mögen: ${esc(liste(r.fuer.map(personName)))}">${r.fuer.map(kopf).join('')}</div>` : '';
const FOTO = /^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/;
const fotoAdresse = f => FOTO.test(f || '') ? f : /^[\w-]{10,64}$/.test(f || '') ? '/_blob/' + f : '';
const bildVon = r => fotoAdresse(r.foto) ? `<img class="foto" src="${fotoAdresse(r.foto)}" data-bild="${esc(r.bild)}" alt="" loading="lazy">` : gericht(r.bild);
const kurz = r => `<div class="meta"><span>${z('uhr')}${esc(r.zeit)} Min.</span><span role="img" aria-label="${esc(r.geraete.map(g => GERAET[g]?.name).join(', '))}">${r.geraete.filter(g => GERAET[g]).map(g => svg48(GERAET[g].bild)).join('')}</span></div>`;
const karte = r => `<div class="kartebox"><a class="karte" href="#rezept-${esc(r.id)}"><div class="bild">${bildVon(r)}</div><div class="text"><h3>${esc(r.titel)}</h3>${kurz(r)}<div class="stand">${status(r)}${koepfe(r)}</div></div></a>${stern(r)}</div>`;

function zutatenListe() {
  const m = new Map();
  rezepte().forEach(r => r.zutaten.forEach(x => m.has(klein(x.name)) || m.set(klein(x.name), x)));
  return [...m.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}
const zutatChips = () => zutatenListe().filter(x => klein(x.name).includes(klein(zutatSuche)))
  .map(x => k('f-zutat', klein(x.name), wareBild(x.name, x.kat) + esc(x.name), 'chip', gedrueckt(ui.zutaten.includes(klein(x.name))))).join('') || '<p class="hinweis">Diese Zutat kommt in keinem Rezept vor.</p>';

function filterFach() {
  if (ui.fach === 'wer') return `<div class="kacheln">${haus().personen.map(p => k('f-wer', p.id, kopf(p.id) + esc(p.name), 'kachel', gedrueckt(ui.wer.includes(p.id)))).join('')}</div>`;
  if (ui.fach === 'geraete') return `<div class="kacheln drei">${Object.entries(GERAET).map(([id, g]) => k('f-geraet', id, svg48(g.bild) + g.name, 'kachel', gedrueckt(ui.geraete.includes(id)))).join('')}</div>`;
  if (ui.fach === 'zeit') return `<div class="chips">${ZEITEN.map(([n, t]) => k('f-zeit', n, (n === 999 ? t : 'bis ' + t) + ' Min.', 'chip', gedrueckt(ui.zeit === n))).join('')}</div>`;
  if (ui.fach === 'zutaten') return `<input id="zutat-suche" type="search" placeholder="Zutat suchen" aria-label="Zutat suchen" value="${esc(zutatSuche)}"><div class="chips zutfach" id="zutatchips">${zutatChips()}</div>`;
  return '';
}
function rezepteOben() {
  const g = ui.geraete.length, n = ui.zutaten.length;
  const p = [['wer','leute','Wer?',ui.wer.length ? ui.wer.map(personName).join(', ') : 'alle',ui.wer.length],
    ['geraete','topf','Geräte',g ? ui.geraete.map(x => GERAET[x].name).join(', ') : 'alle',g],
    ['zeit','uhr','Zeit',ui.zeit ? (ui.zeit === 999 ? 'über 60' : 'bis ' + ui.zeit) : 'egal',ui.zeit],
    ['zutaten','zutat','Zutaten',n ? n + ' gewählt' : 'egal',n]];
  return `<div class="suche"><input id="suche" type="search" placeholder="Rezept oder Zutat suchen" aria-label="Rezept oder Zutat suchen" value="${esc(ui.suche)}">${k('neu','',z('plus'),'knopf','aria-label="Neues Rezept"')}</div>
  <div class="pillen">${p.map(([id, i, t, s, an]) => k('fach', id, `<svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${Z[i]}</svg>${t}<small>${esc(s)}</small>`, 'pille' + (an ? ' aktiv' : ''), `aria-expanded="${ui.fach === id}"`)).join('')}</div>${ui.fach ? `<div class="fach">${filterFach()}</div>` : ''}
  <div class="stande">${k('f-favorit', '', z('stern') + 'Favoriten', 'chip', gedrueckt(ui.favorit))}${k('f-stand', 'ja', 'Geprüft', 'chip', gedrueckt(ui.stand === 'ja'))}${k('f-stand', 'nein', 'Nicht geprüft', 'chip', gedrueckt(ui.stand === 'nein'))}</div>`;
}
function rezepteListe() {
  const alle = rezepte();
  if (!alle.length) return bereit ? `<div class="leer"><h2>Noch keine Rezepte</h2><p>Tippt auf das Plus oder schickt Claude ein Foto von einem Rezept.</p></div>` : `<p class="leer">${esc(hinweis || 'Die Rezepte werden geladen …')}</p>`;
  const da = alle.filter(r => passt(r)), fast = ui.geraete.length ? alle.filter(r => !passt(r) && passt(r, 'geraete')) : [];
  const filter = ui.wer.length || ui.geraete.length || ui.zeit || ui.zutaten.length || ui.favorit || ui.stand || ui.suche;
  const offen = ui.wer.length && !ui.stand ? alle.filter(r => !r.geprueft).length : 0;
  return `<div class="zeile"><h2>${filter ? (da.length === 1 ? '1 Rezept passt' : da.length + ' Rezepte passen') : 'Alle Rezepte'}</h2>${filter ? k('f-weg','','Filter löschen','link') : ''}</div>
  ${offen ? `<p class="hinweis">${offen} noch nicht ${offen === 1 ? 'geprüftes Rezept' : 'geprüfte Rezepte'} ausgeblendet.</p>` : ''}
  ${da.length ? `<div class="karten">${da.map(karte).join('')}</div>` : '<p class="leer">Mit dieser Auswahl gibt es noch kein Rezept.</p>'}
  ${fast.length ? `<div class="gruppe"><h3>Passt, wenn noch ein Gerät dazukommt</h3><div class="karten">${fast.map(karte).join('')}</div></div>` : ''}
  ${alle.some(r => r.beispiel) ? '<p class="hinweis gruppe">Beispiele: Wer was mag, ist erfunden, bis ihr es selbst prüft.</p>' : ''}`;
}

// Zeitangaben im Schritt finden. Bei „1 bis 2 Minuten“ klingelt es nach der kürzeren Zeit.
function dauern(text) {
  const l = new Map();
  for (const m of text.replace(/\[[^\]]*\]/g, '').matchAll(/(\d+)(?:\s*(?:bis|-|–)\s*\d+)?\s*(Sekunden|Sek\b|Minuten?|Min\b|Stunden?|Std\b)/gi)) {
    const e = m[2][0].toLowerCase() === 'm' ? [60, 'Min.'] : /^se/i.test(m[2]) ? [1, 'Sek.'] : [3600, 'Std.'];
    if (m[1] * e[0] >= 30) l.set(m[1] * e[0], `${+m[1]} ${e[1]}`);
  }
  return [...l];
}
const zielPortionen = r => portionen[r.id] || ui.wer.length || r.portionen;
function rezeptSeite(id) {
  const r = rezepte().find(x => x.id === id);
  if (!r) return `<p class="leer">${bereit ? 'Dieses Rezept gibt es nicht mehr.' : 'Das Rezept wird geladen …'}</p>`;
  const n = zielPortionen(r), f = n / r.portionen, fertig = erledigt[id] || [];
  return `<div class="zeile"><a class="link" href="#rezepte" style="display:inline-flex;align-items:center;gap:4px">${z('zurueck')}Rezepte</a><div class="oben-rechts">${stern(r)}${k('bearbeiten', id, z('stift'), 'rund', 'aria-label="Rezept bearbeiten"')}</div></div>
  <article class="rezept"><div class="oben-sp"><div class="gross">${bildVon(r)}<div class="aufbild">${r.foto ? k('foto-weg', id, z('muell'), 'rund', 'aria-label="Foto entfernen"') : ''}<label class="rund" title="Foto vom Gericht">${z('kamera')}<input type="file" id="foto" accept="image/*" data-id="${esc(id)}" aria-label="Foto vom Gericht aufnehmen oder auswählen"></label></div></div><div class="kopfinfo"><h2>${esc(r.titel)}</h2>${meta(r)}
  ${r.geprueft ? `${status(r)}${r.fuer.length ? `<div class="meta">${koepfe(r)}${k('pruefen', id, 'Ändern', 'link', 'aria-label="Angaben ändern"')}</div>` : k('pruefen', id, 'Wer mag es?', 'link')}`
    : `${status(r)}${k('pruefen', id, z('ok') + 'Gekocht und geprüft', 'knopf')}`}
  </div></div>
  <div class="zwei-sp"><section><h2>Zutaten</h2>
  <div class="portion"><span>Für wie viele?</span><div>${k('weniger', id, z('minus'), 'rund', `aria-label="Eine Person weniger" ${n <= 1 ? 'disabled style="opacity:.35"' : ''}`)}<b>${n}</b>${k('mehr', id, z('plus'), 'rund', 'aria-label="Eine Person mehr"')}</div>
  <div class="schnell">${[1, 2, 3, 4].map(x => k('fuer-n', id + '|' + x, x, '', `${gedrueckt(n === x)} aria-label="Für ${x} ${x === 1 ? 'Person' : 'Personen'}"`)).join('')}</div></div>
  <ul class="zut">${r.zutaten.map(x => { const g = faktorVon(x, f); return `<li>${wareBild(x.name, x.kat)}<b>${esc(menge(x.menge, x.einheit, g))}</b><span>${esc(nameVon(x, x.menge, g))}</span></li>`; }).join('')}</ul>
  <div style="margin-top:16px">${k('einkaufen', id, z('wagen') + 'Fehlt etwas?', 'knopf breit')}</div><div style="margin-top:8px">${k('einplanen', id, z('kalender') + 'In den Wochenplan', 'knopf zwei breit')}</div></section>
  <section><div class="zeile"><h2>So geht’s</h2>${k('timer-eigen', id, 'Eigener Timer', 'link')}</div>${f !== 1 ? `<p class="hinweis" style="margin-top:8px">Mengen sind umgerechnet. Die Garzeit kann abweichen.</p>` : ''}
  <ol class="schritte">${r.schritte.map((s, i) => `<li>${k('schritt', i, `<i>${fertig.includes(i) ? z('ok') : i + 1}</i><span>${schrittText(s, r.zutaten, f)}</span>`, '', gedrueckt(fertig.includes(i)))}${dauern(s).map(([sek, t]) => k('timer', sek + '|' + i, z('uhr') + t, 'chip timerknopf', `aria-label="Timer ${t} starten"`)).join('')}</li>`).join('')}</ol>
  ${r.notiz ? `<p class="notiz" style="margin-top:14px">${esc(r.notiz)}</p>` : ''}${/^https:\/\//.test(r.quelle || '') ? `<p style="margin-top:12px"><a class="link" href="${esc(r.quelle)}" target="_blank" rel="noopener">Original-Rezept ansehen</a></p>` : r.quelle ? `<p class="hinweis" style="margin-top:12px">Quelle: ${esc(r.quelle)}</p>` : ''}</section></div></article>`;
}

/* ---------- Einkauf ---------- */
const waren = () => Object.entries(daten.waren).map(([id, w]) => ({mengen:[], laeden:[], ...w, id})).sort((a, b) => a.name.localeCompare(b.name, 'de'));
const imLaden = w => !ui.laden || !w.laeden.length || w.laeden.includes(ui.laden);
// Mit Anzahl für Nachrichten, ohne für die Liste in der App, dort steht sie im Knopf
function warenMenge(w, ohne) {
  const s = {}; w.mengen.forEach(m => { if (m.menge) s[m.einheit || ''] = (s[m.einheit || ''] || 0) + m.menge; });
  const dazu = Object.entries(s).map(([e, n]) => menge(n, e)), vorn = [!ohne && w.anzahl ? w.anzahl + '×' : '', w.notiz].filter(Boolean).join(' ');
  return (ohne && w.anzahl && !w.notiz && dazu.length ? 'dazu ' : '') + [vorn, ...dazu].filter(Boolean).join(' + ');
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
  return `<li class="${w.erledigt ? 'fertig' : ''}">${k('haken', w.id, `<span class="kreis">${w.erledigt ? z('ok') : ''}</span>${wareSicht(w)}<span><b>${esc(w.name)}</b>${unten ? `<small>${esc(unten)}</small>` : ''}</span>`, 'nimm', gedrueckt(w.erledigt))}${fotoAdresse(w.foto) ? k('foto-gross', w.id, '', 'fotoknopf', `aria-label="Foto von ${esc(w.name)} groß zeigen"`) : ''}${k('anzahl', w.id, (w.anzahl || 1) + '×', 'anzahl' + (w.anzahl ? '' : ' leise'), `aria-label="Anzahl von ${esc(w.name)}: ${w.anzahl || 1}"`)}${w.erledigt ? '<span></span>' : k('dringend', w.id, z('eile'), 'rund blitz', `${gedrueckt(w.dringend)} aria-label="${esc(w.name)} ist eilig"`)}${k('ware', w.id, z('stift'), 'rund leise', `aria-label="${esc(w.name)} ändern"`)}</li>`;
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
  const g = RUBRIKEN.map(([id, name]) => [id, name, da.filter(w => (RUBRIKEN.some(r => r[0] === w.kat) ? w.kat : 'sonst') === id)]).filter(x => x[2].length);
  return `<div class="zeile"><h2>${ui.aendern ? 'Was wollt ihr ändern?' : 'Was braucht ihr?'}</h2>${k('aendern','',ui.aendern ? 'Fertig' : 'Ändern','link')}</div>
  ${g.map(([id, name, l]) => { const n = l.filter(w => w.imWagen).length; return `<details data-rubrik="${id}" ${s || ui.auf.includes(id) ? 'open' : ''}><summary>${svg48(WARE[KATBILD[id]])}<span>${name}</span>${n ? `<span class="zahl">${n}</span>` : ''}<span class="pfeil">${z('runter')}</span></summary>
  <div class="kacheln">${l.map(w => `<div class="warebox">${k(ui.aendern ? 'ware' : 'rein', w.id, `${wareSicht(w)}${w.imWagen && w.anzahl ? w.anzahl + '× ' : ''}${esc(w.name)}${ui.aendern ? `<span class="hak">${z('stift')}</span>` : w.imWagen ? `<span class="hak">${z('ok')}</span>` : ''}`, 'kachel ware', ui.aendern ? '' : gedrueckt(w.imWagen))}${w.imWagen && !ui.aendern ? k('dringend', w.id, z('eile'), 'rund blitz', `${gedrueckt(w.dringend)} aria-label="${esc(w.name)} ist eilig"`) : ''}</div>`).join('')}</div></details>`; }).join('')}
  ${s && !da.some(w => klein(w.name) === s) ? `<p class="leer">${k('ware-neu', ui.warensuche.trim(), z('plus') + `„${esc(ui.warensuche.trim())}“ neu anlegen`, 'knopf')}</p>` : ''}`;
}

/* ---------- Rezept bearbeiten ---------- */
const leererEntwurf = () => ({id:null, titel:'', bild:'topf', zeit:'30', portionen:'4', geraete:[], quelle:'', notiz:'', zutaten:[{name:'',menge:'',einheit:'g',kat:'sonst'}], schritte:['']});
function bearbeitenStart(id) {
  const r = daten.rezepte[id];
  entwurf = r ? {...leererEntwurf(), ...klon(r), id} : leererEntwurf();
  entwurf.zutaten = entwurf.zutaten.map(x => ({...x, menge: x.menge == null ? '' : String(x.menge).replace('.', ',')}));
}
const feld = (f, name, wert, mehr = '') => `<label><span>${name}</span><input id="e-${f}" data-f="${f}" value="${esc(wert)}" ${mehr}></label>`;
function bearbeitenSeite() {
  const e = entwurf;
  return `<div class="form"><div class="zeile"><h2>${e.id ? 'Rezept bearbeiten' : 'Neues Rezept'}</h2>${k('e-abbruch','','Abbrechen','link')}</div>
  ${e.id ? '' : '<p class="notiz">Ihr habt ein Foto oder einen Link? Schickt es Claude im Chat, dann trägt Claude das Rezept hier ein. Oder ihr tippt es selbst ein.</p>'}
  ${feld('titel','Wie heißt das Gericht?',e.titel)}
  <div><span class="lab">Bild</span><div class="bilder">${Object.entries(GERICHT).map(([id, g]) => k('e-bild', id, gericht(id), '', `${gedrueckt(e.bild === id)} aria-label="${g.name}"`)).join('')}</div></div>
  <div class="paar">${feld('zeit','Minuten',e.zeit,'inputmode="numeric"')}${feld('portionen','Für wie viele Personen?',e.portionen,'inputmode="numeric"')}</div>
  <div><span class="lab">Welche Geräte braucht ihr?</span><div class="kacheln drei">${Object.entries(GERAET).map(([id, g]) => k('e-geraet', id, svg48(g.bild) + g.name, 'kachel', gedrueckt(e.geraete.includes(id)))).join('')}</div></div>
  <div><h3>Zutaten</h3>${e.zutaten.map((x, i) => `<div class="zedit"><input id="e-zn${i}" data-f="zutaten.${i}.name" value="${esc(x.name)}" placeholder="Zutat" aria-label="Zutat">${k('e-zut-weg', i, z('muell'), 'rund', 'aria-label="Zutat löschen"')}
   <div class="reihe"><input id="e-zm${i}" data-f="zutaten.${i}.menge" value="${esc(x.menge)}" placeholder="Menge" aria-label="Menge" inputmode="decimal"><input id="e-ze${i}" data-f="zutaten.${i}.einheit" value="${esc(x.einheit)}" placeholder="g, ml, EL" aria-label="Einheit"><select id="e-zk${i}" data-f="zutaten.${i}.kat" aria-label="Rubrik">${RUBRIKEN.map(([id, n]) => `<option value="${id}" ${x.kat === id ? 'selected' : ''}>${n}</option>`).join('')}</select></div>
   <label class="haken"><input type="checkbox" id="e-zv${i}" data-f="zutaten.${i}.vorrat" ${x.vorrat ? 'checked' : ''}><span>Haben wir meistens zu Hause</span></label></div>`).join('')}
   <p style="margin-top:10px">${k('e-zut-neu','',z('plus') + 'Zutat dazu','knopf zwei')}</p></div>
  <div><h3>Schritte</h3><p class="hinweis" style="margin-top:6px">[Milch] zeigt die ganze Menge, [Milch 100] nur einen Teil.</p>
   ${e.schritte.map((s, i) => `<div class="zedit"><textarea id="e-s${i}" data-f="schritte.${i}" aria-label="Schritt ${i + 1}" placeholder="Schritt ${i + 1}">${esc(s)}</textarea><div>${i ? k('e-s-hoch', i, z('hoch'), 'rund', 'aria-label="Schritt nach oben"') : ''}${k('e-s-weg', i, z('muell'), 'rund', 'aria-label="Schritt löschen"')}</div>
   <details class="klein"><summary>Zutat mit Menge einfügen</summary><div class="chips">${e.zutaten.filter(x => x.name.trim()).map(x => k('e-marke', i + '|' + x.name.trim(), esc(x.name.trim()), 'chip')).join('')}</div></details></div>`).join('')}
   <p style="margin-top:10px">${k('e-s-neu','',z('plus') + 'Schritt dazu','knopf zwei')}</p></div>
  <label><span>Tipp oder Notiz</span><textarea id="e-notiz" data-f="notiz">${esc(e.notiz)}</textarea></label>
  ${feld('quelle','Woher ist das Rezept? (Link oder Name)',e.quelle)}
  <div class="zeile">${k('e-sichern','',z('ok') + 'Rezept speichern','knopf')}${e.id ? k('e-loeschen', e.id, 'Rezept löschen', 'link') : ''}</div></div>`;
}
function entwurfSichern() {
  const e = klon(entwurf), id = e.id || (() => { let x = kennung(e.titel), n = x, i = 2; while (daten.rezepte[n]) n = x + '-' + i++; return n; })();
  e.titel = e.titel.trim();
  if (!e.titel) return melden('Das Rezept braucht noch einen Namen.');
  e.zeit = Math.round(zahlLesen(e.zeit)); e.portionen = Math.round(zahlLesen(e.portionen));
  if (!e.zeit || !e.portionen) return melden('Bitte Minuten und Personen als Zahl eintragen.');
  e.zutaten = e.zutaten.filter(x => x.name.trim()).map(x => ({...x, name:x.name.trim(), einheit:x.einheit.trim(), menge:zahlLesen(x.menge)}));
  const falsch = e.zutaten.find(x => Number.isNaN(x.menge));
  if (falsch) return melden(`Die Menge bei „${falsch.name}“ ist keine Zahl.`);
  e.schritte = e.schritte.map(s => s.trim()).filter(Boolean);
  for (const [i, s] of e.schritte.entries()) for (const m of s.matchAll(/\[([^\]]+)\]/g))
    if (!marke(m[1], e.zutaten)) return melden(`In Schritt ${i + 1} steht [${m[1]}]. Das fehlt bei den Zutaten.`);
  if (!e.id) { e.geprueft = false; e.fuer = []; }
  delete e.id;
  if (!speichern('rezepte', id, e)) return;
  entwurf = null; delete portionen[id]; location.hash = 'rezept-' + id; melden('Gespeichert.');
}

/* ---------- Fenster ---------- */
const MELDUNG = $('#meldung');
const blatt = $('#blatt');
const oeffnen = (titel, inhalt, fuss) => {
  document.body.append(MELDUNG); // sonst verschwindet sie mit dem alten Inhalt des Fensters
  blatt.innerHTML = `<div class="bl"><div class="zeile" style="flex-wrap:nowrap"><h2 id="blatt-titel">${titel}</h2>${k('zu','',z('zu'),'rund','aria-label="Schließen"')}</div>${inhalt}<div class="fuss">${fuss}</div></div>`;
  if (!blatt.open) blatt.showModal(); blatt.scrollTop = 0;
};
let bl = {};
const chipWahl = (name, werte) => `<div class="chips">${werte.map(([v, t]) => k('bl-wahl', name + '|' + v, t, 'chip', gedrueckt(bl[name].includes(v)))).join('')}</div>`;

function pruefenFenster(id) {
  const r = daten.rezepte[id]; bl = {id, fuer:[...(r.fuer || [])]};
  oeffnen(r.geprueft ? 'Angaben ändern' : 'Rezept prüfen', `<div><span class="lab">Wer mag es?</span><div class="kacheln">${haus().personen.map(p => k('bl-wahl', 'fuer|' + p.id, kopf(p.id) + esc(p.name), 'kachel', gedrueckt(bl.fuer.includes(p.id)))).join('')}</div></div>
  <label><span>Wie viele Minuten hat es gedauert?</span><input id="p-zeit" inputmode="numeric" value="${esc(r.zeit)}"></label>
  <label><span>Für wie viele Personen reichen die Mengen im Rezept?</span><input id="p-port" inputmode="numeric" value="${esc(r.portionen)}"></label>
  ${r.geprueft ? `<div>${k('p-zurueck', id, 'Doch noch nicht geprüft', 'link')}</div>` : ''}`, k('p-sichern', id, z('ok') + 'Als geprüft speichern', 'knopf'));
}
// Einzelne Stücke und Bunde kauft man nur ganz
const kaufen = (n, einheit) => ['', 'Stück', 'Bund', 'Dose', 'Packung'].includes(einheit || '') ? Math.ceil(n - .01) : rund(n, einheit);
const wareNamens = name => waren().find(w => klein(w.name) === klein(name));
// teile: [{r, f}] = Rezepte mit ihrem Faktor. Gleiche Zutaten werden zusammengezählt.
function sammeln(teile) {
  const m = new Map();
  for (const {r, f} of teile) for (const x of r.zutaten) {
    const e = x.einheit || '', p = m.get(klein(x.name)) || {name:x.name, kat:x.kat || 'sonst', vorrat:true, mengen:{}};
    p.vorrat &&= !!x.vorrat;
    p.mengen[e] = x.menge ? (p.mengen[e] || 0) + x.menge * faktorVon(x, f) : p.mengen[e] || null;
    m.set(klein(x.name), p);
  }
  return [...m.values()].map(p => ({...p, mengen:Object.entries(p.mengen).map(([einheit, n]) => ({menge:n ? kaufen(n, einheit) : null, einheit}))}));
}
const gehoert = (m, q, von) => m.q ? m.q === q : m.von === von;
function kaufFenster(unter, posten, q, von) {
  bl = {posten, q, von};
  const schonDa = p => { const w = wareNamens(p.name); return w && w.erledigt && w.mengen.some(m => gehoert(m, q, von)); };
  oeffnen('Was fehlt euch?', `<p class="hinweis">${unter} Hakt an, was ihr braucht.</p>
  <div class="wahl">${posten.map((p, i) => `<label><input type="checkbox" id="k-${i}" value="${i}" ${p.vorrat || schonDa(p) ? '' : 'checked'}>${wareBild(p.name, p.kat)}<span>${esc(p.name)}</span><span>${esc(p.mengen.map(m => menge(m.menge, m.einheit)).filter(Boolean).join(' + '))}</span></label>`).join('')}</div>
  <label class="haken"><input type="checkbox" id="k-eil"><span>Das ist eilig</span></label>`, k('k-rein', '', z('wagen') + 'In den Einkaufswagen', 'knopf'));
}
function einkaufenFenster(id) {
  const r = rezepte().find(x => x.id === id), n = zielPortionen(r);
  kaufFenster(`Für ${n} ${n === 1 ? 'Person' : 'Personen'}.`, sammeln([{r, f:n / r.portionen}]), 'r:' + id, r.titel);
}
function einkaufenTun() {
  const {posten, q, von} = bl, eil = $('#k-eil').checked;
  const wahl = [...blatt.querySelectorAll('.wahl input:checked')].map(x => posten[x.value]), namen = new Set(wahl.map(p => klein(p.name)));
  if (!wahl.length) return melden('Es ist noch nichts ausgewählt.');
  // Plan neu übernommen: was nicht mehr gebraucht wird, kommt wieder heraus
  if (q.startsWith('plan:')) for (const w of waren()) if (w.imWagen && !w.erledigt && !namen.has(klein(w.name)) && w.mengen.some(m => m.q === q)) {
    const mengen = w.mengen.filter(m => m.q !== q);
    if (!speichern('waren', w.id, {mengen, imWagen:!!(mengen.length || w.notiz || w.anzahl || w.selbst)}, true)) return;
  }
  for (const p of wahl) {
    const neu = p.mengen.map(m => ({...m, von, q})), w = wareNamens(p.name);
    if (w) { const aktiv = w.imWagen && !w.erledigt;
      if (!speichern('waren', w.id, {imWagen:true, erledigt:false, selbst:aktiv && (!!w.selbst || !w.mengen.length), dringend:eil || (aktiv && !!w.dringend), notiz:aktiv ? w.notiz || '' : '', anzahl:aktiv ? w.anzahl || 0 : 0, mengen:[...(aktiv ? w.mengen.filter(m => !gehoert(m, q, von)) : []), ...neu]}, true)) return;
    } else if (!speichern('waren', freieKennung(p.name), {name:p.name, kat:p.kat, laeden:[], imWagen:true, dringend:eil, erledigt:false, notiz:'', mengen:neu})) return;
  }
  blatt.close(); zeichnen(); melden(`${wahl.length} ${wahl.length === 1 ? 'Sache liegt' : 'Sachen liegen'} im Einkaufswagen.`, 'Ansehen', () => { ui.korb = 'wagen'; ui.laden = ''; ui.eilig = false; merken(); location.hash = 'einkauf'; });
}
const freieKennung = name => { const x = kennung(name); let n = x, i = 2; while (daten.waren[n]) n = x + '-' + i++; return n; };
const wareBildFeld = () => `${wareSicht(bl)}<label class="knopf zwei dateiwahl">${z('kamera')}${bl.foto ? 'Neues Foto' : 'Foto machen'}<input type="file" id="w-foto" accept="image/*"></label>${bl.foto ? k('w-foto-weg', '', z('muell'), 'rund', 'aria-label="Foto entfernen"') : ''}`;
function anzahlFenster(id) {
  const w = daten.waren[id], n = w.anzahl || 1;
  oeffnen('Wie viele?', `<p class="hinweis">${esc(w.name)}</p><div class="zahlen">${Array.from({length:12}, (_, i) => i + 1).map(x => k('anzahl-nimm', id + '|' + x, x, '', gedrueckt(n === x))).join('')}</div>
  <label><span>Oder eine andere Zahl</span><input id="a-zahl" inputmode="numeric" maxlength="3" value="${n > 12 ? n : ''}"></label>`, k('anzahl-zahl', id, z('ok') + 'Übernehmen', 'knopf'));
}
function wareFenster(id, name = '') {
  const w = id ? waren().find(x => x.id === id) : {name, kat:'sonst', laeden:[], notiz:'', dringend:false};
  bl = {id, name:w.name, kat:w.kat, laeden:[...w.laeden], foto:w.foto || '', anzahl:w.anzahl || 0};
  const von = [...new Set((w.mengen || []).map(m => m.von).filter(Boolean))];
  oeffnen(id ? 'Sache ändern' : 'Neue Sache', `<label><span>Name</span><input id="w-name" value="${esc(w.name)}"></label>
  <div class="wbild" id="w-bild">${wareBildFeld()}</div>
  <div class="portion"><span>Wie viele?</span><div>${k('w-n', -1, z('minus'), 'rund', 'aria-label="Eins weniger"')}<b id="w-n">${bl.anzahl || 1}</b>${k('w-n', 1, z('plus'), 'rund', 'aria-label="Eins mehr"')}</div></div>
  <label><span>Rubrik</span><select id="w-kat">${RUBRIKEN.map(([v, n]) => `<option value="${v}" ${v === w.kat ? 'selected' : ''}>${n}</option>`).join('')}</select></label>
  <div><span class="lab">Wo gibt es das?</span>${chipWahl('laeden', haus().laeden.map(l => [l, esc(l)]))}<p class="hinweis" style="margin-top:6px">Nichts gewählt heißt: egal wo.</p></div>
  <label><span>Größe oder Notiz</span><input id="w-notiz" value="${esc(w.notiz)}" placeholder="zum Beispiel 1 Liter oder fettarm"></label>
  ${von.length ? `<p class="hinweis">Gebraucht für: ${esc(von.join(', '))}</p>` : ''}
  <label class="haken"><input type="checkbox" id="w-eil" ${w.dringend ? 'checked' : ''}><span>Eilig</span></label>
  ${id ? `<div class="zeile">${w.imWagen ? k('w-raus', id, 'Aus dem Wagen nehmen', 'link') : '<span></span>'}${k('w-loeschen', id, 'Ganz löschen', 'link')}</div>` : ''}`, k('w-sichern', '', z('ok') + (id ? 'Speichern' : 'In den Einkaufswagen'), 'knopf'));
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
function listeDatei(fotos = {}) {
  const inhalt = {app:'kochbuch', version:1, art:'einkaufsliste', waren:zuSchicken().map(w => nurFelder(w, ['name','kat','laeden','dringend','notiz','anzahl','mengen']))};
  return `<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(listenName())}</title><style>
body{margin:0;background:#fff;color:#17211f;font:19px/1.3 system-ui,sans-serif}h1{margin:0;padding:20px 16px;background:#12383a;color:#fff;font-size:28px}h2{font-size:20px;margin:22px 16px 8px}
label{display:flex;align-items:center;gap:14px;margin:8px 16px;padding:12px;border-radius:10px;background:#f1f4f3}input{width:28px;height:28px;flex:none;accent-color:#2c6e2f}svg{width:42px;height:42px;flex:none}img{width:84px;height:84px;object-fit:cover;border-radius:8px;flex:none}small{display:block;color:#5c6966;font-size:16px}
input:checked~span{text-decoration:line-through;opacity:.55}p{margin:24px 16px;color:#5c6966;font-size:15px}</style></head><body><h1>${esc(listenName())}</h1>${listenTeile().map(([t, l]) => (t ? `<h2>${t}</h2>` : '') + l.map(w => `<label><input type="checkbox">${fotos[w.id] ? `<img data-i="${zuSchicken().findIndex(x => x.id === w.id)}" src="${fotos[w.id]}" alt="">` : wareBild(w.name, w.kat)}<span><b>${esc(w.name)}</b>${zusatz(w) ? `<small>${esc(zusatz(w))}</small>` : ''}</span></label>`).join('')).join('')}
<p>Zum Abhaken antippen. Im Kochbuch geht es unter Einkauf mit „Liste holen“ in den Einkaufswagen.</p><script type="application/json" id="kochbuch-liste">${JSON.stringify(inhalt).replace(/</g, '\\u003c')}</scr` + `ipt></body></html>`;
}
function schickenFenster() {
  const n = zuSchicken().length;
  oeffnen('Liste verschicken', `<p class="hinweis">${n} ${n === 1 ? 'Sache' : 'Sachen'}${ui.laden ? ' für ' + esc(ui.laden) : ''}${ui.eilig ? ', nur Eiliges' : ''}</p>
  <a class="knopf breit" data-a="v-wa" data-v="" href="https://wa.me/?text=${encodeURIComponent(listeText())}" target="_blank" rel="noopener">${z('senden')}WhatsApp-Nachricht</a>
  ${k('v-datei', '', z('runterladen') + 'Datei zum Abhaken', 'knopf zwei breit')}${k('v-kopie', '', 'Nur Text kopieren', 'link')}`, '');
}
async function dateiSchicken() {
  const name = `einkaufsliste-${iso(new Date())}.html`, text = listeDatei(await listenFotos());
  try {
    if (window.claude?.use) {
      if (!laden) return melden('Dateien gehen in dieser Ansicht nicht. Bitte die WhatsApp-Nachricht nehmen.');
      await laden.save({filename:name, data:text}); blatt.close(); return melden('Datei gespeichert. Jetzt in WhatsApp als Dokument anhängen.');
    }
    const f = new File([text], name, {type:'text/html'});
    if (navigator.canShare?.({files:[f]})) { await navigator.share({files:[f]}); blatt.close(); return; }
    herunterladen(name, text, 'text/html'); blatt.close(); melden('Datei gespeichert. Jetzt in WhatsApp als Dokument anhängen.');
  } catch (e) { if (e?.name !== 'AbortError' && e?.code !== 'declined') melden(e?.code === 'host_unavailable' ? 'Die Claude-App kann hier keine Dateien speichern. Bitte die WhatsApp-Nachricht nehmen.' : 'Das hat nicht geklappt. Bitte die WhatsApp-Nachricht nehmen.'); }
}
function herunterladen(name, text, typ) { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([text], {type:typ})); a.download = name; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
// Geschickte Liste: es kommt nur etwas dazu, nichts geht verloren. Zweimal einlesen verdoppelt nichts.
async function listeHolen(liste) {
  const vorher = [], neu = [], gleich = (a, b) => (a.q || a.von || '') === (b.q || b.von || '') && a.einheit === b.einheit;
  for (const x of liste) if (x.foto) try { if (wareNamens(x.name)?.foto || !fotoGeht()) throw 0; x.foto = await fotoAblegen(alsBlob(x.foto)); } catch { delete x.foto; }
  for (const x of liste) {
    const w = wareNamens(x.name);
    if (!w) { const id = freieKennung(x.name); if (!speichern('waren', id, {...x, erledigt:false, selbst:!x.mengen.length || !!x.notiz || !!x.anzahl})) return; vorher.push([id, null]); neu.push(x.name); continue; }
    if (w.imWagen && w.erledigt) continue;
    const alt = klon(daten.waren[w.id]), da = w.imWagen;
    const notiz = !da || !w.notiz ? x.notiz : !x.notiz || w.notiz.split(' + ').includes(x.notiz) ? w.notiz : w.notiz + ' + ' + x.notiz;
    const mengen = da ? [...w.mengen, ...x.mengen.filter(m => !w.mengen.some(n => gleich(m, n)))] : x.mengen;
    const teil = {imWagen:true, erledigt:false, selbst:(da && (!!w.selbst || !w.mengen.length)) || !x.mengen.length, dringend:x.dringend || (da && !!w.dringend), notiz, anzahl:Math.max(x.anzahl || 0, da && w.anzahl || 0), mengen, ...(x.foto ? {foto:x.foto} : {})};
    if (da && !!w.dringend === teil.dringend && (w.notiz || '') === notiz && mengen.length === w.mengen.length && (w.anzahl || 0) === teil.anzahl && !x.foto) continue;
    if (!speichern('waren', w.id, teil, true)) return;
    vorher.push([w.id, alt]); neu.push(w.name);
  }
  ui.korb = 'wagen'; ui.laden = ''; ui.eilig = false; merken();
  if (einkaufsort()) zeichnen(); else location.hash = 'einkauf';
  if (!neu.length) return melden('Alles davon habt ihr schon auf der Liste.');
  melden(`Neu dazu: ${neu.slice(0, 4).join(', ')}${neu.length > 4 ? ` und ${neu.length - 4} mehr` : ''}`, 'Rückgängig', () => vorher.forEach(([id, a]) => speichern('waren', id, a)));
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
// Nur was noch kommt: vergangene Tage braucht man nicht mehr einzukaufen
const offenePlanung = () => tage().filter(t => t >= iso(new Date())).flatMap(essen).map(e => ({r:rezepte().find(r => r.id === e.rezept), n:e.personen})).filter(x => x.r).map(x => ({r:x.r, f:x.n / x.r.portionen}));
function planOben() {
  const t = tage();
  return `<div class="wochenwahl">${k('woche', -1, z('zurueck'), 'rund', 'aria-label="Woche davor"')}<button type="button" data-a="woche" data-v="0"><b>${woche === 0 ? 'Diese Woche' : woche === 1 ? 'Nächste Woche' : woche === -1 ? 'Letzte Woche' : 'Woche'}</b><small>${kurzDatum(t[0])} bis ${kurzDatum(t[6])}</small></button>${k('woche', 1, z('vor'), 'rund', 'aria-label="Woche danach"')}</div>`;
}
function planSeite() {
  const heute = iso(new Date());
  return `<ul class="plan">${tage().map(t => `<li class="${t === heute ? 'heute' : t < heute ? 'vorbei' : ''}"><div class="tag"><b>${tagName(t, true)}</b><small>${kurzDatum(t)}</small></div><div class="mahl">${essen(t).map((e, i) => {
    const r = rezepte().find(x => x.id === e.rezept);
    return `<div class="gang">${k('plan-auf', t + '|' + i, `${r ? `<span class="mini">${bildVon(r)}</span>` : ''}<span><b>${esc(r ? r.titel : e.text || 'Gelöschtes Rezept')}</b>${r ? `<small>${personen(e.personen)}</small>` : ''}</span>`, 'gangname', r ? '' : 'disabled')}${k('plan-aendern', t + '|' + i, z('stift'), 'rund leise', `aria-label="${esc(r ? r.titel : e.text)} ändern"`)}</div>`;
  }).join('')}</div>${k('plan-neu', t, z('plus'), 'rund', `aria-label="Essen für ${tagName(t, true)} eintragen"`)}</li>`).join('')}</ul>
  ${offenePlanung().length ? `<p class="gruppe">${k('plan-kaufen', '', z('wagen') + 'Einkaufsliste füllen', 'knopf breit')}</p>` : ''}`;
}
const stufen = () => `<div class="portion"><span>Personen</span><div>${k('bl-n', -1, z('minus'), 'rund', 'aria-label="Eine Person weniger"')}<b id="bl-n">${bl.n}</b>${k('bl-n', 1, z('plus'), 'rund', 'aria-label="Eine Person mehr"')}</div></div>`;
function planNeu(t) {
  bl = {tag:t, n:haus().personen.length};
  oeffnen(`${tagName(t, true)}, ${kurzDatum(t)}`, `${stufen()}<div class="rezwahl">${rezepte().map(r => k('plan-nimm', r.id, `<span class="mini">${bildVon(r)}</span><b>${esc(r.titel)}</b>`, 'gangname')).join('')}</div>
  <label><span>Oder etwas anderes</span><input id="pl-text" placeholder="zum Beispiel Essen gehen" maxlength="80"></label>`, k('plan-text', '', z('ok') + 'Eintragen', 'knopf'));
}
function planAendern(v) {
  const [t, i] = v.split('|'), e = essen(t)[i], r = rezepte().find(x => x.id === e.rezept); bl = {tag:t, i:+i, n:e.personen || 1, alt:JSON.stringify(e), text:!r};
  oeffnen(esc(r ? r.titel : e.text || 'Gelöschtes Rezept'), `${r ? stufen() : ''}<label><span>Tag</span><select id="pl-tag">${[...new Set([t, ...tage()])].sort().map(x => `<option value="${x}" ${x === t ? 'selected' : ''}>${tagName(x, true)}, ${kurzDatum(x)}</option>`).join('')}</select></label>`,
    k('plan-weg', '', 'Entfernen', 'knopf zwei') + k('plan-sichern', '', z('ok') + 'Speichern', 'knopf'));
}
// Findet den Eintrag wieder, auch wenn inzwischen auf einem anderen Gerät geändert wurde
const planOhne = () => { const l = [...essen(bl.tag)], i = JSON.stringify(l[bl.i]) === bl.alt ? bl.i : l.findIndex(e => JSON.stringify(e) === bl.alt); if (i < 0) return null; return [l.splice(i, 1)[0], l, i]; };
function einplanenFenster(id) {
  const r = rezepte().find(x => x.id === id); bl = {id, n:portionen[id] || haus().personen.length};
  oeffnen('Wann gibt es das?', `${stufen()}<div class="chips">${Array.from({length:10}, (_, i) => iso(tagPlus(new Date(), i))).map(t => k('plan-tag', t, `${tagName(t)} ${kurzDatum(t)}`, 'chip')).join('')}</div>`, '');
}

/* ---------- Timer ---------- */
const TKEY = 'kochbuch.timer' + ENDE;
let timer = (lokalLesen(TKEY) || []).filter(t => t && (t.rest || t.ende > Date.now() - 3600000)), ton = null, wach = null, klingel = 0;
const uhrzeit = ms => { const s = Math.max(0, Math.ceil(ms / 1000)), h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60; return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
function timerStart(sek, name) {
  try { ton ||= new (window.AudioContext || window.webkitAudioContext)(); ton.resume(); } catch {}
  timer.push({id:Date.now() + '' + timer.length, name, ende:Date.now() + sek * 1000}); timerZeigen();
}
function piepen() {
  navigator.vibrate?.([300, 150, 300]);
  if (ton?.state !== 'running') return;
  [0, .25, .5].forEach(v => { const o = ton.createOscillator(), g = ton.createGain(), t = ton.currentTime + v; o.frequency.value = 880; g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(.4, t + .02); g.gain.exponentialRampToValueAtTime(.0001, t + .2); o.connect(g).connect(ton.destination); o.start(t); o.stop(t + .22); });
}
function timerZeigen() {
  lokalSchreiben(TKEY, timer);
  const box = $('#timer');
  box.innerHTML = timer.map(t => `<div data-t="${esc(t.id)}"><span><b></b><small>${esc(t.name)}</small></span>${k('t-pause', t.id, t.rest ? 'Weiter' : 'Pause', 'tk')}${k('t-weg', t.id, z('zu'), 'rund', 'aria-label="Timer beenden"')}</div>`).join('');
  document.documentElement.style.setProperty('--timer', (timer.length ? box.offsetHeight + 8 : 0) + 'px');
  timerTick();
  if (timer.some(t => !t.rest)) { if (!wach) navigator.wakeLock?.request('screen').then(w => { wach = w; w.addEventListener('release', () => wach = null); }, () => {}); }
  else wach?.release();
}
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
async function verkleinern(datei, max, guete) {
  const u = URL.createObjectURL(datei);
  try {
    const b = new Image(); b.src = u; await b.decode();
    const f = Math.min(1, max / Math.max(b.naturalWidth, b.naturalHeight)), c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(b.naturalWidth * f)); c.height = Math.max(1, Math.round(b.naturalHeight * f));
    const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(b, 0, 0, c.width, c.height);
    return await new Promise((ja, nein) => c.toBlob(y => y ? ja(y) : nein(new Error('Bild')), 'image/jpeg', guete));
  } finally { URL.revokeObjectURL(u); }
}
const alsText = blob => new Promise((ja, nein) => { const l = new FileReader(); l.onload = () => ja(l.result); l.onerror = nein; l.readAsDataURL(blob); });
// Gespeichertes Foto als Text mit Bilddaten, für Dateien zum Mitnehmen
async function fotoText(f) {
  if (!fotoAdresse(f)) return ''; if (f.startsWith('data:')) return f;
  const a = await fetch(fotoAdresse(f)); if (!a.ok) throw 0; const b = await alsText(await a.blob()); if (!FOTO.test(b)) throw 0; return b;
}
const alsBlob = d => { const b = atob(d.slice(d.indexOf(',') + 1)), a = new Uint8Array(b.length); for (let i = 0; i < b.length; i++) a[i] = b.charCodeAt(i); return new Blob([a], {type:d.slice(5, d.indexOf(';'))}); };
// Gibt den Wert zurück, der im Rezept gespeichert wird
const fotoAblegen = async blob => db ? (await ablage.upload(blob)).id : alsText(blob);
const fotoGeht = () => !db || ablage;
async function fotoLoeschen(pfad, alt) {
  const ok = await ketten[pfad];
  if (ok && ablage && alt && !alt.startsWith('data:') && ![...Object.values(daten.rezepte), ...Object.values(daten.waren)].some(r => r.foto === alt)) ablage.delete(alt).catch(() => {});
}
async function fotoNehmen(id, datei) {
  if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
  if (!fotoGeht()) return melden('Fotos kann hier nur der Besitzer speichern.');
  melden('Das Foto wird gespeichert …');
  let blob; try { blob = await verkleinern(datei, 1400, .8); } catch { return melden('Dieses Bild lässt sich nicht öffnen. Bitte ein anderes nehmen.'); }
  try {
    const foto = await fotoAblegen(blob), alt = daten.rezepte[id]?.foto;
    if (!daten.rezepte[id] || !speichern('rezepte', id, {foto}, true)) return;
    zeichnen(true); melden('Foto gespeichert.'); if (alt) fotoLoeschen('rezepte/' + id, alt);
  } catch (e) { melden(fotoFehler(e)); }
}
const fotoFehler = e => e?.code === 'quota_or_state' ? 'Der Speicher für Fotos ist voll.' : 'Das Foto konnte nicht gespeichert werden. Bitte noch einmal versuchen.';
// Foto einer Einkaufssache: klein reicht, damit Speicher und verschickte Listen klein bleiben
async function wareFoto(datei) {
  const b = bl;
  try { const blob = await verkleinern(datei, 560, .65), bild = await alsText(blob); if (bl !== b || !$('#w-bild')) return; b.neu = blob; b.foto = bild; $('#w-bild').innerHTML = wareBildFeld(); }
  catch { melden('Dieses Bild lässt sich nicht öffnen. Bitte ein anderes nehmen.'); }
}
let sichertGerade = false;
async function wareSichern(w) {
  const b = bl, alt = b.id ? daten.waren[b.id]?.foto || '' : ''; if (sichertGerade) return;
  if (b.neu) {
    if (!fotoGeht()) return melden('Fotos kann hier nur der Besitzer speichern.');
    sichertGerade = true; try { w.foto = await fotoAblegen(b.neu); } catch (e) { return melden(fotoFehler(e)); } finally { sichertGerade = false; }
  } else if (b.foto !== alt) w.foto = '';
  const ok = b.id ? speichern('waren', b.id, w, true) : speichern('waren', freieKennung(w.name), {...w, imWagen:true, erledigt:false, mengen:[]});
  if (!ok) return;
  if (b.id && alt && w.foto !== undefined) fotoLoeschen('waren/' + b.id, alt);
  if (!b.id) { ui.warensuche = ''; ui.auf = [...new Set([...ui.auf, w.kat])]; }
  if (blatt.open) blatt.close(); zeichnen(); merken(); melden(b.id ? 'Gespeichert.' : `In den Wagen gelegt: ${w.name}`);
}

/* ---------- Mehr: Namen, Läden, Sicherung ---------- */
const TEILE = [['rezepte','Rezepte','Zutaten, Schritte, Zeit und Geräte'],['fotos','Fotos','Eure Bilder der Gerichte'],['angaben','Wer mag was','Auch Favoriten und was geprüft ist'],['sachen','Einkaufssachen','Mit Rubrik, Laden und Foto'],['wagen','Einkaufswagen','Was gerade drinliegt'],['wochenplan','Wochenplan',''],['einstellungen','Läden und Namen','']];
let sichern = TEILE.map(t => t[0]), datei = null, holen = [];
const teilWahl = (a, liste, gewaehlt, zahl) => `<div class="teile">${liste.map(([id, n, t]) => `<label><input type="checkbox" id="${a}-${id}" data-teil="${a}" value="${id}" ${gewaehlt.includes(id) ? 'checked' : ''}><span><b>${n}${zahl ? ` (${zahl(id)})` : ''}</b>${t ? `<small>${t}</small>` : ''}</span></label>`).join('')}</div>`;
let einbau = null;
const istApp = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone;
function installTeil() {
  if (window.claude || TEST || istApp()) return '';
  const apfel = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  return `<section><h2>Als App aufs Handy</h2>${einbau ? k('einbauen', '', z('runterladen') + 'App installieren', 'knopf') : `<p class="hinweis">${apfel ? 'In Safari unten auf „Teilen“ tippen, dann „Zum Home-Bildschirm“.' : 'Im Menü des Browsers auf „App installieren“ oder „Zum Startbildschirm hinzufügen“ tippen.'}</p>`}</section>`;
}
function mehrSeite() {
  const h = haus();
  return `<div class="form mehr"><section><h2>Daten sichern</h2>${teilWahl('s', TEILE, sichern)}${k('sichern', '', z('runterladen') + 'Datei speichern', 'knopf breit')}</section>
  <section><h2>Daten zurückholen</h2>${datei ? `<p class="hinweis">Sicherung vom ${esc(datei.vom)}. Gleiche Einträge werden ersetzt, alles andere bleibt.</p>${teilWahl('h', TEILE.filter(t => datei.teile[t[0]]), holen, id => Object.keys(datei.teile[id]).length)}<div class="zeile">${k('holen', '', z('ok') + 'Zurückholen', 'knopf')}${k('holen-nein', '', 'Abbrechen', 'link')}</div>`
    : `<label class="knopf zwei breit dateiwahl">${z('hochladen')}Sicherungsdatei auswählen<input type="file" id="datei" accept=".json,application/json"></label>`}</section>
  ${installTeil()}<section><h2>Läden und Namen</h2><label><span>Läden, mit Komma getrennt</span><input id="s-laeden" value="${esc(h.laeden.join(', '))}"></label>
  <div class="paar">${h.personen.map((p, i) => `<label><span>Person ${i + 1}</span><input id="s-p${i}" value="${esc(p.name)}"></label>`).join('')}</div>${k('s-sichern', '', z('ok') + 'Speichern', 'knopf')}</section>
  ${window.claude ? '' : `<section><h2>Diese App</h2><p class="hinweis">Version ${esc(VERSION)}</p><div class="paar">${k('update', '', 'Update suchen', 'knopf zwei')}${k('neues', '', 'Was ist neu?', 'knopf zwei')}</div>
  <p class="recht-zeile">${k('recht', 'impressum', 'Impressum', 'link')}${k('recht', 'datenschutz', 'Datenschutz', 'link')}${k('weiter', '', 'Weiterleiten', 'link')}</p></section>`}</div>`;
}
const SACHFELDER = ['name','kat','laeden'], nurFelder = (o, f) => Object.fromEntries(f.filter(x => o[x] !== undefined).map(x => [x, o[x]]));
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
  if (!sichern.length) return melden('Bitte mindestens eine Sache ankreuzen.');
  if (window.claude?.use && !laden) return melden('Speichern geht in dieser Ansicht nicht. Bitte den Link im Browser öffnen.');
  melden('Die Sicherung wird vorbereitet …');
  const [s, fehlt] = await sicherungBauen(sichern), text = JSON.stringify(s), name = `kochbuch-sicherung-${s.datum}.json`;
  try {
    if (laden) await laden.save({filename:name, data:text});
    else herunterladen(name, text, 'application/json');
    melden(fehlt ? `Gesichert, aber ${fehlt} ${fehlt === 1 ? 'Foto fehlt' : 'Fotos fehlen'}.` : 'Die Sicherung ist gespeichert.');
  } catch (e) { melden(e?.code === 'declined' ? 'Es wurde nichts gespeichert.' : e?.code === 'host_unavailable' ? 'Die Claude-App kann hier keine Dateien speichern. Bitte den Link im Browser öffnen.' : 'Die Datei konnte nicht gespeichert werden.'); }
}
// Alles aus einer Datei wird geprüft und auf bekannte Felder begrenzt
const txt = (x, n = 300) => typeof x === 'string' ? x.slice(0, n) : '', reihe = x => Array.isArray(x) ? x : [], plus = (x, sonst) => Number.isFinite(x) && x > 0 ? x : sonst;
const katOk = x => RUBRIKEN.some(r => r[0] === x) ? x : 'sonst', texte = x => reihe(x).filter(y => typeof y === 'string' && y.trim()).map(y => y.slice(0, 80));
const bildFeld = w => typeof w.foto === 'string' && FOTO.test(w.foto) ? {foto:w.foto} : {};
const PRUEF = {
  rezepte:r => txt(r.titel).trim() && {titel:txt(r.titel), bild:GERICHT[r.bild] ? r.bild : 'topf', zeit:plus(r.zeit, 30), portionen:plus(r.portionen, 4), geraete:reihe(r.geraete).filter(g => Object.hasOwn(GERAET, g)), notiz:txt(r.notiz, 3000), quelle:txt(r.quelle, 1000), ...(Number.isFinite(r.reihe) ? {reihe:r.reihe} : {}), beispiel:!!r.beispiel, schritte:reihe(r.schritte).map(s => txt(s, 5000)).filter(Boolean),
    zutaten:reihe(r.zutaten).filter(x => x && txt(x.name).trim()).map(x => ({name:txt(x.name), menge:plus(x.menge, null), einheit:txt(x.einheit, 30), kat:katOk(x.kat), ...(x.vorrat ? {vorrat:true} : {}), ...(x.fest ? {fest:true} : {}), ...(txt(x.eins) ? {eins:txt(x.eins)} : {})}))},
  fotos:f => typeof f === 'string' && FOTO.test(f) && f,
  angaben:a => ({fuer:texte(a.fuer), geprueft:!!a.geprueft, favorit:!!a.favorit, beispiel:!!a.beispiel}),
  sachen:w => txt(w.name).trim() && {name:txt(w.name), kat:katOk(w.kat), laeden:texte(w.laeden), ...bildFeld(w)},
  wagen:w => txt(w.name).trim() && {name:txt(w.name), kat:katOk(w.kat), laeden:texte(w.laeden), imWagen:true, erledigt:!!w.erledigt, dringend:!!w.dringend, selbst:!!w.selbst, notiz:txt(w.notiz), anzahl:Math.min(999, Math.round(plus(w.anzahl, 0))), ...bildFeld(w), mengen:reihe(w.mengen).filter(m => m && typeof m === 'object').map(m => ({menge:plus(m.menge, null), einheit:txt(m.einheit, 30), von:txt(m.von), ...(txt(m.q) ? {q:txt(m.q)} : {})}))},
  wochenplan:p => { const l = reihe(p.essen).filter(e => e && (txt(e.rezept) || txt(e.text))).map(e => ({...(txt(e.rezept) ? {rezept:txt(e.rezept), personen:plus(e.personen, 4)} : {}), text:txt(e.text)})); return l.length && {essen:l}; },
  einstellungen:h => { const p = reihe(h.personen).filter(x => x && /^[\w-]{1,40}$/.test(x.id) && txt(x.name)).map(x => ({id:x.id, name:txt(x.name, 40)})); return p.length && {personen:p, laeden:texte(h.laeden)}; }
};
async function dateiLesen(f) {
  try {
    let roh = await f.text(), bilder = [];
    if (/^\s*</.test(roh)) { const seite = new DOMParser().parseFromString(roh, 'text/html'); bilder = [...seite.querySelectorAll('img[data-i]')]; roh = seite.getElementById('kochbuch-liste').textContent; }
    const d = JSON.parse(roh); bilder.forEach(b => { const w = d.waren?.[b.dataset.i]; if (w) w.foto = b.getAttribute('src'); });
    if (d?.app === 'kochbuch' && d.art === 'einkaufsliste') {
      if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
      const l = reihe(d.waren).map(w => w && PRUEF.wagen(w)).filter(Boolean); if (!l.length) throw 0;
      return await listeHolen(l);
    }
    if (d?.app !== 'kochbuch' || !d.teile) throw 0;
    const teile = {};
    for (const [t] of TEILE) if (d.teile[t] && typeof d.teile[t] === 'object') {
      const o = {}; for (const [id, x] of Object.entries(d.teile[t])) if (/^[a-zA-Z0-9-]{1,150}$/.test(id) && x && (t !== 'wochenplan' || /^\d{4}-\d\d-\d\d$/.test(id)) && (t !== 'einstellungen' || id === 'haushalt')) { const y = PRUEF[t](x); if (y) o[id] = y; }
      if (Object.keys(o).length) teile[t] = o;
    }
    if (!Object.keys(teile).length) throw 0;
    datei = {vom:/^\d{4}-\d\d-\d\d$/.test(d.datum) ? vonIso(d.datum).toLocaleDateString('de') : 'unbekannten Tag', teile}; holen = Object.keys(teile); if (ort() === 'mehr') zeichnen(); else location.hash = 'mehr';
  } catch { melden('Diese Datei gehört nicht zum Kochbuch.'); }
}
let holtGerade = false;
async function holenTun() {
  if (holtGerade) return; if (!bereit) return melden('Einen Moment, die Daten werden noch geladen.');
  if (!holen.length) return melden('Bitte mindestens eine Sache ankreuzen.');
  const T = Object.fromEntries(holen.map(t => [t, datei.teile[t]])), plan = [], ohne = new Set();
  const gibt = id => daten.rezepte[id] || T.rezepte?.[id];
  // Je Eintrag nur einmal schreiben: Rezept, Foto und Angaben kommen zusammen
  for (const id of new Set([...Object.keys(T.rezepte || {}), ...Object.keys(T.angaben || {}), ...Object.keys(T.fotos || {})])) {
    if (!gibt(id)) { ohne.add(id); continue; }
    plan.push(['rezepte', id, async () => {
      const alt = daten.rezepte[id] || {fuer:[], geprueft:false}, neu = {...nurFelder(alt, ['fuer','geprueft','foto','favorit']), ...(T.rezepte?.[id] || alt), ...(T.angaben?.[id] || {})};
      if (T.fotos?.[id]) { if (!fotoGeht()) throw 0; if (alt.foto !== T.fotos[id]) neu.foto = await fotoAblegen(alsBlob(T.fotos[id])); }
      return neu;
    }]);
  }
  for (const id of new Set([...Object.keys(T.sachen || {}), ...Object.keys(T.wagen || {})])) plan.push(['waren', id, async () => {
    const {foto, ...sache} = T.sachen?.[id] || {}, alt = daten.waren[id]?.foto, neu = {...{imWagen:false, erledigt:false, dringend:false, notiz:'', mengen:[]}, ...daten.waren[id], ...sache, ...(T.wagen?.[id] || {})};
    if (foto && foto !== alt) { if (!fotoGeht()) throw 0; neu.foto = await fotoAblegen(alsBlob(foto)); } else if (alt) neu.foto = alt; else delete neu.foto;
    return neu;
  }]);
  for (const c of ['wochenplan', 'einstellungen']) for (const [id, x] of Object.entries(T[c] || {})) plan.push([c, id, async () => x]);
  holtGerade = true; let gut = 0, schlecht = 0;
  for (const [c, id, f] of plan) {
    melden(`Wird zurückgeholt: ${gut + schlecht + 1} von ${plan.length}`);
    try { const alt = daten[c][id]?.foto, neu = await f(); if (!speichern(c, id, neu) || !await ketten[c + '/' + id]) throw 0; gut++; if (alt && alt !== neu.foto) fotoLoeschen(c + '/' + id, alt); } catch { schlecht++; }
  }
  holtGerade = false; if (!schlecht) datei = null; zeichnen();
  melden(schlecht ? `${schlecht} von ${plan.length} Einträgen fehlen noch. Bitte noch einmal versuchen.` : ohne.size ? `Zurückgeholt. ${ohne.size} Angaben passten zu keinem Rezept.` : 'Alles ist zurückgeholt.');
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
const ort = () => decodeURIComponent(location.hash.slice(1)) || 'rezepte';
let letzter = '';
const einkaufsort = () => ort() === 'einkauf';
const OBEN = {rezepte:rezepteOben, einkauf:einkaufOben, plan:planOben};
const SEITEN = {rezepte:rezepteListe, einkauf:einkaufListe, plan:planSeite, mehr:mehrSeite, bearbeiten:bearbeitenSeite};
function zeichnen(vonAussen) {
  const o = ort(), form = o === 'bearbeiten';
  if (form && !entwurf) { entwurf = leererEntwurf(); }
  const offen = waren().filter(w => w.imWagen && !w.erledigt).length;
const tab = (h, i, t, mehr = '') => `<a href="#${h}" ${o === h || h === 'rezepte' && (form || o.startsWith('rezept-')) ? 'aria-current="page"' : ''}>${z(i)}${t}${mehr}</a>`;
  $('#nav').innerHTML = tab('rezepte', 'buch', 'Rezepte') + tab('plan', 'kalender', 'Plan') + tab('einkauf', 'wagen', 'Einkauf', offen ? `<span class="zahl" aria-label="${offen} offen">${offen}</span>` : '');
  if ((form || o === 'mehr') && vonAussen && letzter === o) return;
  const a = document.activeElement, sel = a?.id ? '#' + CSS.escape(a.id) : a?.dataset?.a ? `[data-a="${a.dataset.a}"][data-v="${CSS.escape(a.dataset.v)}"]` : '', pos = a?.selectionStart, innen = blatt.contains(a);
  const fach = $('#zutatchips')?.scrollTop;
  const warn = hinweis && bereit || hinweis && Object.keys(daten.rezepte).length ? `<p class="notiz" style="margin-bottom:16px">${esc(hinweis)}</p>` : '';
  $('#oben').innerHTML = OBEN[o]?.() || '';
  $('#inhalt').innerHTML = warn + (o.startsWith('rezept-') ? rezeptSeite(o.slice(7)) : (SEITEN[o] || rezepteListe)());
  if (fach && $('#zutatchips')) $('#zutatchips').scrollTop = fach;
  if (letzter !== o) { scrollTo(0, 0); letzter = o; }
  else if (sel && !innen) { const e = $(sel); e?.focus({preventScroll:true}); if (pos != null && e?.setSelectionRange) try { e.setSelectionRange(pos, pos); } catch {} }
}
const nurListe = () => { $('#inhalt').innerHTML = einkaufsort() ? einkaufListe() : rezepteListe(); };

/* ---------- Bedienung ---------- */
const tun = {
  fach:v => ui.fach = ui.fach === v ? '' : v,
  // Wer was mag, steht erst nach dem Prüfen fest. Beides zusammen fände nie etwas.
  'f-wer':v => { ui.wer = umschalten(ui.wer, v); if (ui.stand === 'nein') ui.stand = ''; },
  'f-favorit':() => ui.favorit = !ui.favorit, 'f-stand':v => { ui.stand = ui.stand === v ? '' : v; if (ui.stand === 'nein') ui.wer = []; },
  favorit:id => speichern('rezepte', id, {favorit:!daten.rezepte[id].favorit}, true),
  'fuer-n':v => { const i = v.lastIndexOf('|'); portionen[v.slice(0, i)] = +v.slice(i + 1); },
  'f-geraet':v => ui.geraete = umschalten(ui.geraete, v),
  'f-zeit':v => ui.zeit = ui.zeit === +v ? 0 : +v, 'f-zutat':v => ui.zutaten = umschalten(ui.zutaten, v),
  'f-weg':() => { Object.assign(ui, {wer:[], geraete:[], zeit:0, zutaten:[], favorit:false, stand:'', suche:''}); zutatSuche = ''; },
  mehr:id => portionen[id] = Math.min(99, zielPortionen(rezepte().find(r => r.id === id)) + 1),
  weniger:id => portionen[id] = Math.max(1, zielPortionen(rezepte().find(r => r.id === id)) - 1),
  schritt:i => { const id = ort().slice(7); erledigt[id] = umschalten(erledigt[id] || [], +i); },
  korb:v => ui.korb = v, laden:v => ui.laden = v, eilig:() => ui.eilig = !ui.eilig,
  neu:() => { entwurf = leererEntwurf(); location.hash = 'bearbeiten'; return 1; },
  bearbeiten:id => { bearbeitenStart(id); location.hash = 'bearbeiten'; return 1; },
  pruefen:id => { pruefenFenster(id); return 1; }, einkaufen:id => { einkaufenFenster(id); return 1; },
  'k-rein':() => { einkaufenTun(); return 1; },
  haken:id => speichern('waren', id, {erledigt:!daten.waren[id].erledigt}, true),
  dringend:id => speichern('waren', id, {dringend:!daten.waren[id].dringend}, true),
  aendern:() => { ui.aendern = !ui.aendern; },
  rein:id => {
    const w = daten.waren[id], alt = {imWagen:!!w.imWagen, erledigt:!!w.erledigt, dringend:!!w.dringend, notiz:w.notiz || '', anzahl:w.anzahl || 0, mengen:w.mengen || []};
    if (!speichern('waren', id, {imWagen:!w.imWagen, selbst:!w.imWagen, erledigt:false, dringend:false, notiz:'', anzahl:0, mengen:[]}, true)) return;
    if (w.imWagen) melden(`Aus dem Wagen genommen: ${w.name}`, 'Zurücklegen', () => speichern('waren', id, alt, true));
  },
  ware:id => { wareFenster(id); return 1; }, 'ware-neu':v => { wareFenster('', v); return 1; },
  abschliessen:() => {
    const weg = waren().filter(w => w.imWagen && w.erledigt);
    for (const w of weg) if (!speichern('waren', w.id, {imWagen:false, erledigt:false, dringend:false, notiz:'', anzahl:0, mengen:[]}, true)) return;
    melden('Weggeräumt. Die Sachen bleiben zur Auswahl gespeichert.', 'Rückgängig', () => weg.forEach(w => speichern('waren', w.id, {imWagen:true, erledigt:true, dringend:!!w.dringend, notiz:w.notiz || '', anzahl:w.anzahl || 0, mengen:w.mengen}, true)));
  },
  zu:() => { blatt.close(); return 1; },
  'bl-wahl':(v, el) => { const i = v.indexOf('|'), n = v.slice(0, i); bl[n] = umschalten(bl[n], v.slice(i + 1)); el.setAttribute('aria-pressed', bl[n].includes(v.slice(i + 1))); return 1; },
  'p-sichern':id => {
    const zeit = Math.round(zahlLesen($('#p-zeit').value)), port = Math.round(zahlLesen($('#p-port').value));
    if (!bl.fuer.length) { melden('Bitte antippen, wer es mag.'); return 1; }
    if (!zeit || !port) { melden('Bitte Minuten und Personen als Zahl eintragen.'); return 1; }
    const reihe = haus().personen.map(p => p.id);
    if (!speichern('rezepte', id, {geprueft:true, beispiel:false, fuer:reihe.filter(p => bl.fuer.includes(p)), zeit, portionen:port}, true)) return 1;
    blatt.close(); melden('Geprüft. Das Rezept kommt jetzt auch beim Filter „Wer?“.');
  },
  'p-zurueck':id => { speichern('rezepte', id, {geprueft:false}, true); blatt.close(); },
  'w-sichern':() => {
    const name = $('#w-name').value.trim(); if (!name) { melden('Die Sache braucht einen Namen.'); return 1; }
    if (waren().some(w => w.id !== bl.id && klein(w.name) === klein(name))) { melden(`„${name}“ gibt es schon.`); return 1; }
    wareSichern({name, kat:$('#w-kat').value, laeden:bl.laeden, notiz:$('#w-notiz').value.trim(), dringend:$('#w-eil').checked, anzahl:bl.anzahl}); return 1;
  },
  'w-n':v => { const n = Math.min(999, Math.max(1, (bl.anzahl || 1) + +v)); bl.anzahl = n; $('#w-n').textContent = n; return 1; },
  'w-foto-weg':() => { bl.foto = ''; bl.neu = null; $('#w-bild').innerHTML = wareBildFeld(); return 1; },
  'foto-gross':id => { const w = daten.waren[id]; oeffnen(esc(w.name), `<img class="grossfoto" src="${fotoAdresse(w.foto)}" alt="Foto von ${esc(w.name)}">`, ''); return 1; },
  anzahl:id => { anzahlFenster(id); return 1; },
  'anzahl-nimm':v => { const i = v.lastIndexOf('|'); if (!speichern('waren', v.slice(0, i), {anzahl:+v.slice(i + 1)}, true)) return 1; blatt.close(); },
  'anzahl-zahl':id => { const n = Math.round(zahlLesen($('#a-zahl').value)); if (!n || n > 999) { melden('Bitte eine Zahl antippen oder eintragen.'); return 1; } if (!speichern('waren', id, {anzahl:n}, true)) return 1; blatt.close(); },
  'w-raus':id => { speichern('waren', id, {imWagen:false, erledigt:false, dringend:false, notiz:'', anzahl:0, mengen:[]}, true); blatt.close(); },
  'w-loeschen':id => { const alt = klon(daten.waren[id]); if (!speichern('waren', id, null)) return 1; blatt.close(); melden(`Gelöscht: ${alt.name}`, 'Rückgängig', () => speichern('waren', id, alt)); },
's-sichern':() => {
    const h = haus(), laeden = [...new Set($('#s-laeden').value.split(',').map(s => s.trim()).filter(Boolean))];
    if (!speichern('einstellungen', 'haushalt', {personen:h.personen.map((p, i) => ({...p, name:$('#s-p' + i).value.trim() || p.name})), laeden})) return 1;
    if (!laeden.includes(ui.laden)) ui.laden = ''; melden('Gespeichert.');
  },
  einbauen:() => { const e = einbau; einbau = null; e.prompt(); },
  sichern:() => { sichernTun(); return 1; }, holen:() => { holenTun(); return 1; }, 'holen-nein':() => { datei = null; },
  schicken:() => { schickenFenster(); return 1; },
  'v-kopie':() => {
    const t = listeText(), gut = () => { blatt.close(); melden('Kopiert. Jetzt in eine Nachricht einfügen.'); };
    (navigator.clipboard ? navigator.clipboard.writeText(t) : Promise.reject()).then(gut, () => melden('Kopieren geht hier nicht. Bitte die WhatsApp-Nachricht nehmen.')); return 1;
  },
  'v-wa':() => 1, 'v-datei':() => { dateiSchicken(); return 1; },
  woche:v => { woche = +v ? woche + +v : 0; },
  'bl-n':v => { bl.n = Math.min(99, Math.max(1, bl.n + +v)); $('#bl-n').textContent = bl.n; return 1; },
  'plan-neu':t => { planNeu(t); return 1; }, 'plan-aendern':v => { planAendern(v); return 1; }, einplanen:id => { einplanenFenster(id); return 1; },
  'plan-nimm':id => { if (!planSpeichern(bl.tag, [...essen(bl.tag), {rezept:id, personen:bl.n, text:daten.rezepte[id].titel}])) return 1; blatt.close(); },
  'plan-text':() => { const text = $('#pl-text').value.trim(); if (!text) { melden('Bitte ein Rezept antippen oder etwas eintippen.'); return 1; } if (!planSpeichern(bl.tag, [...essen(bl.tag), {text}])) return 1; blatt.close(); },
  'plan-tag':t => { if (!planSpeichern(t, [...essen(t), {rezept:bl.id, personen:bl.n, text:daten.rezepte[bl.id].titel}])) return 1; blatt.close(); melden(`Eingeplant für ${tagName(t, true)}, ${kurzDatum(t)}`, 'Zum Plan', () => { woche = Math.round((vonIso(t) - tagPlus(montag(), -woche * 7)) / 864e5 - 3) >= 4 ? 1 : 0; location.hash = 'plan'; }); },
  'plan-weg':() => { const x = planOhne(), t = bl.tag; blatt.close(); if (!x || !planSpeichern(t, x[1])) return; melden('Aus dem Plan genommen.', 'Rückgängig', () => planSpeichern(t, [...essen(t), x[0]])); },
  'plan-sichern':() => {
    const x = planOhne(), ziel = $('#pl-tag').value; if (!x) { blatt.close(); return; }
    const e = bl.text ? x[0] : {...x[0], personen:bl.n}, l = x[1];
    if (ziel === bl.tag) l.splice(x[2], 0, e); else if (!planSpeichern(ziel, [...essen(ziel), e])) return 1;
    planSpeichern(bl.tag, l); blatt.close();
  },
  'plan-auf':v => { const [t, i] = v.split('|'), e = essen(t)[i]; portionen[e.rezept] = e.personen; location.hash = 'rezept-' + e.rezept; return 1; },
  'plan-kaufen':() => { const l = offenePlanung(); kaufFenster(`${l.length} ${l.length === 1 ? 'Gericht' : 'Gerichte'} aus dem Wochenplan.`, sammeln(l), 'plan:' + tage()[0], 'Wochenplan'); return 1; },
  timer:v => { const [sek, i] = v.split('|'); timerStart(+sek, `${daten.rezepte[ort().slice(7)].titel}, Schritt ${+i + 1}`); return 1; },
  'timer-eigen':id => { timerFenster(id); return 1; },
  't-min':n => { timerStart(n * 60, bl.name); blatt.close(); return 1; },
  't-los':() => { const n = zahlLesen($('#t-min').value); if (!n || n > 1440) { melden('Bitte die Minuten als Zahl eintragen.'); return 1; } timerStart(Math.round(n * 60), bl.name); blatt.close(); return 1; },
  't-pause':id => { const t = timer.find(x => x.id === id); if (t.rest) { t.ende = Date.now() + t.rest; delete t.rest; } else if (t.ende > Date.now()) t.rest = t.ende - Date.now(); timerZeigen(); return 1; },
  't-weg':id => { timer = timer.filter(x => x.id !== id); timerZeigen(); return 1; },
  'foto-weg':id => { const alt = daten.rezepte[id].foto; if (speichern('rezepte', id, {foto:''}, true)) { fotoLoeschen('rezepte/' + id, alt); melden('Foto entfernt.'); } },
  meld:() => { const f = meldTun; MELDUNG.innerHTML = ''; f?.(); },
  'e-bild':v => { entwurf.bild = v; }, 'e-geraet':v => { entwurf.geraete = umschalten(entwurf.geraete, v); },
  'e-zut-neu':() => { entwurf.zutaten.push({name:'',menge:'',einheit:'g',kat:'sonst'}); zeichnen(); $('#e-zn' + (entwurf.zutaten.length - 1)).focus(); return 1; },
  'e-zut-weg':i => { entwurf.zutaten.splice(i, 1); },
  'e-s-neu':() => { entwurf.schritte.push(''); zeichnen(); $('#e-s' + (entwurf.schritte.length - 1)).focus(); return 1; },
  'e-s-weg':i => { entwurf.schritte.splice(i, 1); },
  'e-s-hoch':i => { const s = entwurf.schritte; [s[i - 1], s[i]] = [s[i], s[i - 1]]; },
  'e-marke':v => { const i = v.slice(0, v.indexOf('|')), n = `[${v.slice(v.indexOf('|') + 1)}]`, t = $('#e-s' + i); t.setRangeText(n, t.selectionStart, t.selectionEnd, 'end'); entwurf.schritte[i] = t.value; t.focus(); return 1; },
  'e-abbruch':() => { const id = entwurf.id; entwurf = null; location.hash = id ? 'rezept-' + id : 'rezepte'; return 1; },
  'e-sichern':() => { entwurfSichern(); return 1; },
  'e-loeschen':id => { const alt = klon(daten.rezepte[id]); if (!speichern('rezepte', id, null)) return 1; entwurf = null; location.hash = 'rezepte'; melden(`„${alt.titel}“ ist gelöscht.`, 'Rückgängig', () => speichern('rezepte', id, alt)); return 1; }
};
document.addEventListener('click', e => {
  const b = e.target.closest('[data-a]');
  if (e.target === blatt) return blatt.close();
  if (!b || b.disabled) return;
  if (tun[b.dataset.a](b.dataset.v, b) !== 1) zeichnen();
  merken();
});
document.addEventListener('toggle', e => {
  const r = e.target.dataset?.rubrik; if (!r || ui.warensuche) return;
  ui.auf = e.target.open ? [...new Set([...ui.auf, r])] : ui.auf.filter(x => x !== r); merken();
}, true);
document.addEventListener('input', e => {
  const t = e.target;
  if (t.id === 'suche') { ui.suche = t.value; nurListe(); }
  if (t.id === 'warensuche') { ui.warensuche = t.value; nurListe(); }
  if (t.id === 'zutat-suche') { zutatSuche = t.value; $('#zutatchips').innerHTML = zutatChips(); }
  if (t.dataset.f && entwurf) {
    const p = t.dataset.f.split('.'), z = p.slice(0, -1).reduce((o, x) => o[x], entwurf);
    z[p.at(-1)] = t.type === 'checkbox' ? t.checked : t.value;
  }
});
// Foto nicht erreichbar: die Zeichnung springt ein
document.addEventListener('error', e => { const t = e.target; if (t.matches?.('img.foto')) t.outerHTML = gericht(t.dataset.bild); else if (t.matches?.('img.wfoto')) t.outerHTML = wareBild(t.dataset.name, t.dataset.kat); }, true);
// Zutat umbenannt: die Platzhalter in den Schritten ziehen mit um
document.addEventListener('focusin', e => { if (/^zutaten\.\d+\.name$/.test(e.target.dataset?.f)) e.target.dataset.vorher = e.target.value; });
document.addEventListener('change', e => {
  const q = e.target;
  if (q.id === 'foto' && q.files[0]) { fotoNehmen(q.dataset.id, q.files[0]); q.value = ''; return; }
  if (q.id === 'w-foto' && q.files[0]) { wareFoto(q.files[0]); q.value = ''; return; }
  if ((q.id === 'datei' || q.id === 'liste') && q.files[0]) { dateiLesen(q.files[0]); q.value = ''; return; }
  if (q.dataset?.teil) { const l = umschalten(q.dataset.teil === 's' ? sichern : holen, q.value); if (q.dataset.teil === 's') sichern = l; else holen = l; return; }
  const t = e.target; if (!entwurf || !/^zutaten\.\d+\.name$/.test(t.dataset?.f)) return;
  const alt = (t.dataset.vorher || '').trim(), neu = t.value.trim(), x = entwurf.zutaten[t.dataset.f.split('.')[1]];
  if (alt !== neu) delete x.eins;
  const rest = entwurf.zutaten.some(y => klein(y.name) === klein(alt));
  if (alt && neu && !rest) entwurf.schritte = entwurf.schritte.map(s => s.replace(/\[([^\]]+)\]/g, (g, i) => klein(i) === klein(alt) ? `[${neu}]` : klein(i).startsWith(klein(alt) + ' ') && /^[\d.,]+$/.test(i.slice(alt.length).trim()) ? `[${neu}${i.slice(alt.length)}]` : g));
  t.dataset.vorher = neu;
  entwurf.schritte.forEach((s, i) => { const f = $('#e-s' + i); if (f) { f.value = s; f.closest('.zedit').querySelector('.chips').innerHTML = entwurf.zutaten.filter(y => y.name.trim()).map(y => k('e-marke', i + '|' + y.name.trim(), esc(y.name.trim()), 'chip')).join(''); } });
});
addEventListener('hashchange', () => { if (blatt.open) blatt.close(); zeichnen(); });

// Bei einer neuen Version der Seite bleibt Angefangenes erhalten
const heiss = window.claude?.hot;
heiss?.snapshot?.(() => ({entwurf, portionen, erledigt, ui}));
// Aus einer anderen App geteilte Datei, der Service Worker hat sie abgelegt
async function geteiltesHolen() {
  if (!new URLSearchParams(location.search).has('geteilt')) return;
  history.replaceState(null, '', location.pathname + location.hash);
  try { const c = await caches.open('geteilt'), a = await c.match('geteilt'); if (!a) throw 0; await c.delete('geteilt'); dateiLesen(await a.blob()); } catch { melden('Die Datei ist nicht angekommen. Bitte über „Liste holen“ auswählen.'); }
}
addEventListener('beforeinstallprompt', e => { e.preventDefault(); einbau = e; if (ort() === 'mehr') zeichnen(); });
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
if (!window.claude) FuchsFenster.start({
  version: VERSION, prefix: 'kochbuch-', bild: TEST ? $('.logo').src : 'fuchs-koch.webp', url: 'https://kochbuch.fuchs-boule.de/', betreff: 'Unser Kochbuch',
  text: 'Schau mal, das Fuchs-Kochbuch 🦊 Rezepte, Wochenplan und Einkaufsliste in einer App. Kostenlos und auch ohne Internet:',
  sicher: 'Deine Rezepte, Fotos und Listen bleiben erhalten.',
  wartet: wartetUpdate, frei: () => !TEST && !blatt.open && ort() !== 'bearbeiten',
  installieren: async () => { if (!anmeldung?.waiting) throw Error('Bitte die App neu öffnen.'); neuladen = true; anmeldung.waiting.postMessage({type:'SKIP_WAITING'}); }
});
if (!window.claude && !TEST && 'serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (neuladen) location.reload(); });
  navigator.serviceWorker.register('sw.js', {updateViaCache:'none'}).then(r => {
    anmeldung = r; if (wartetUpdate()) FuchsFenster.angebot();
    r.addEventListener('updatefound', () => { const w = r.installing; w.addEventListener('statechange', () => { if (w.state === 'installed' && wartetUpdate()) FuchsFenster.angebot(); }); });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) r.update().catch(() => {}); });
  }).catch(() => {});
}
Object.assign(tun, {update:() => { updateSuchen(); return 1; }, neues:() => { FuchsFenster.neuigkeiten(); return 1; }, weiter:() => { FuchsFenster.teilen(); return 1; }});
window.Kochbuch = {TEST, version:VERSION, tun, k, z, esc, oeffnen, blatt, melden, testKopie, testLeeren, updateSuchen};
$('#mehr').innerHTML = z('zahnrad');
const los = d => { if (d?.ui) { Object.assign(ui, d.ui); portionen = d.portionen || {}; erledigt = d.erledigt || {}; entwurf = d.entwurf || null; } zeichnen(); timerZeigen(); starten(); };
if (heiss?.ready) heiss.ready(los); else los(heiss?.data);
}
