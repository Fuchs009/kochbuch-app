/* Fuchs-Zentrale: Tippfolge 3-2-1 auf den Fuchs, PIN, signierte Testdateien (.bau). Gleiches Verfahren wie in Boule Arena und Spielanalyse.
   Dazu Impressum (in allen Fuchs-Apps wortgleich) und Datenschutz. */
if (!window.claude) {
const {TEST, version, tun, k, z, esc, oeffnen, blatt, melden, testKopie, testLeeren, updateSuchen} = window.Kochbuch;
const RECHT = {impressum:['Impressum', `<p><strong>Anbieter und verantwortlich für den Inhalt</strong><br>Alexander Olenberg<br>Fritz-Helmut-Allee 2<br>32339 Espelkamp<br>Deutschland</p><p><strong>Kontakt</strong><br>E-Mail: <a href="mailto:Alexander_Olenberg@gmx.net">Alexander_Olenberg@gmx.net</a></p><p><strong>Privates, nicht kommerzielles Angebot</strong><br>Diese App ist ein kostenloses Hobbyprojekt. Mit ihr wird kein Geld verdient. Sie enthält keine Werbung und hat keine Sponsoren.</p><p><strong>Links zu anderen Seiten</strong><br>Die App enthält Links zu fremden Internetseiten. Für deren Inhalte sind die jeweiligen Betreiber verantwortlich.</p>`], datenschutz:['Datenschutz', `<p><strong>Kurz gesagt:</strong> Deine Rezepte und Listen bleiben auf deinem Gerät. Es gibt kein Benutzerkonto, keine Werbung, keine Cookies und keine Auswertung deines Verhaltens durch Alexander.</p><p><strong>Verantwortlich</strong><br>Alexander Olenberg, Fritz-Helmut-Allee 2, 32339 Espelkamp<br>E-Mail: <a href="mailto:Alexander_Olenberg@gmx.net">Alexander_Olenberg@gmx.net</a></p><p><strong>Daten auf deinem Gerät</strong><br>Deine Rezepte, Fotos, Einkaufslisten, der Wochenplan, die eingetragenen Namen und deine Einstellungen werden nur im Speicher deines Browsers abgelegt. Das ist nötig, damit die App funktioniert, auch ohne Internet. Die App überträgt diese Daten nicht, auch nicht an Alexander. Du löschst sie, indem du die Websitedaten der App im Browser löschst.</p><p><strong>Listen, Rezepte und Sicherungen verschicken</strong><br>Einkaufslisten, einzelne Rezepte und Sicherungsdateien entstehen auf deinem Gerät. Weitergegeben werden sie nur, wenn du sie selbst verschickst, zum Beispiel mit WhatsApp. Dort gelten die Datenschutzregeln des Dienstes, den du auswählst.</p><p><strong>App weiterleiten</strong><br>Tippst du auf „Weiterleiten“, bereitet die App nur einen kurzen Text mit ihrem Link vor. Deine Daten aus der App sind nicht dabei. Verschickt wird erst, wenn du die Nachricht selbst absendest. Dafür öffnet sich der Dienst, den du auswählst, zum Beispiel WhatsApp oder dein E-Mail-Programm. Dort gelten dessen Datenschutzregeln.</p><p><strong>Aufruf der App und Updates</strong><br>Die Programmdateien und Updates liegen bei GitHub Pages, einem Dienst der GitHub, Inc., 88 Colin P. Kelly Jr. Street, San Francisco, CA 94107, USA. Beim Öffnen und während der Nutzung prüft die App automatisch, ob es ein Update gibt. Beim Laden und bei dieser Prüfung wird technisch bedingt deine IP-Adresse an GitHub übertragen und dort aus Sicherheitsgründen gespeichert. Dabei können Daten in die USA gelangen. Alexander hat auf diese Protokolle keinen Zugriff. Grundlage ist das berechtigte Interesse, die App sicher und zuverlässig bereitzustellen (Art. 6 Abs. 1 Buchst. f DSGVO). Mehr dazu: <a href="https://docs.github.com/de/site-policy/privacy-policies/github-general-privacy-statement" target="_blank" rel="noopener noreferrer">Datenschutzhinweise von GitHub</a>.</p><p><strong>Kontakt per E-Mail</strong><br>Schreibst du eine E-Mail, werden deine Angaben nur zur Beantwortung genutzt (Art. 6 Abs. 1 Buchst. f DSGVO) und gelöscht, sobald sie nicht mehr gebraucht werden.</p><p><strong>Deine Rechte</strong><br>Du hast das Recht auf Auskunft, Berichtigung, Löschung, Einschränkung der Verarbeitung und Datenübertragbarkeit sowie auf Widerspruch gegen eine Verarbeitung aus berechtigtem Interesse. Schreib dazu einfach eine E-Mail. Du kannst dich außerdem bei einer Datenschutzaufsicht beschweren, zum Beispiel bei der Landesbeauftragten für Datenschutz und Informationsfreiheit Nordrhein-Westfalen.</p><p class="small">Stand: 01.01.2027</p>`]};
const FOX_PIN_SHA256 = 'e58a1066468ccd6f8f67cedd05d0c8fdee462c57a52287b7118064cff510b7d1', MAX_TRIES = 3, COOLDOWN = 60000;
const OWNER_N = 'ce1d8253cb51f141692e15415969a6af9838b1cae6db5b4b3ccf0a8f1ea90641f3a1f1f516bcf7efac842afec2ed892ce5943c85bf80b25315341bc241dabc50ffc2c225be63a81da332afbaa5e914690f12d1880288c40af3613340f69f6d42bf670299d8ff2160a359d2615489e709d8f4ec5e4ae62d64b77750927b4e73e67a334217a9a48bcfb933586c07ef8da51d5f34d17368854966bf45a315e15ab96d0947fdce9fffa2d8cc5ada51b98ec5b5262c87954b5e2b386c846881e918b9a194d1307b89912878a4097af34e67c993df8c3e884941a9eb3380cf5bbc174f95f8afd6dbb8887928dcbcd227c0dbd1e89545d98258abaa36d45c6433d595d7';
const ROOT = new URL(TEST ? '../' : './', location.href.split(/[?#]/)[0]).href;
const GUARD_KEY = 'kochbuch.zentrale.sperre', OWN_PIN = 'kochbuch.zentrale.pin', TEST_META = 'kochbuch.test', TEST_CACHE = 'kochbuch_test';
const $ = s => document.querySelector(s);
const read = key => { try { return JSON.parse(localStorage.getItem(key)); } catch { return null; } };
const store = (key, v) => { try { localStorage.setItem(key, JSON.stringify(v)); } catch {} };
const hex = b => Array.from(new Uint8Array(b), v => v.toString(16).padStart(2, '0')).join('');
const sha = async t => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)));

/* ---------- Tippfolge 3 – 2 – 1, gleich wie in der Boule Arena ---------- */
const GAPS = [[0,500],[0,500],[700,1550],[0,500],[700,1550]]; let step = 0, last = 0;
$('.logo').addEventListener('click', () => {
  const now = performance.now(), gap = now - last; last = now;
  if (document.querySelector('dialog[open]')) { step = 0; return; }
  step = step && gap >= GAPS[step - 1][0] && gap <= GAPS[step - 1][1] ? step + 1 : 1;
  if (step === 6) { step = 0; askPin(); }
});

/* ---------- PIN: hier steht nur die Prüfsumme. Eine eigene PIN liegt gesalzen nur auf dem Gerät ---------- */
const slowHash = async (pin, salt) => hex(await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', iterations:310000, salt:Uint8Array.from(salt.match(/../g), x => parseInt(x, 16))}, await crypto.subtle.importKey('raw', new TextEncoder().encode(pin), 'PBKDF2', false, ['deriveBits']), 256));
const ownPin = () => { const o = read(OWN_PIN); return o?.salt && o?.hash ? o : null; };
const pinOk = async pin => { const o = ownPin(); return o ? await slowHash(pin, o.salt) === o.hash : await sha(pin) === FOX_PIN_SHA256; };
let memGuard = null;
const guard = () => { const g = memGuard || read(GUARD_KEY) || {fails:0, until:0}; return g.until && g.until <= Date.now() ? {fails:0, until:0} : g; };
const setGuard = g => { memGuard = g; store(GUARD_KEY, g); };
const pinFeld = (id, name) => `<label><span>${name}</span><input id="${id}" class="pin" type="password" inputmode="numeric" maxlength="12" autocomplete="off"></label>`;
const status = t => { const s = $('#z-status'); if (s) s.textContent = t; };
const gesperrt = () => { const s = Math.ceil((guard().until - Date.now()) / 1000); if (s > 0) status(`Zu viele falsche Eingaben. Bitte warte ${s} Sekunden.`); return s > 0; };
function askPin() {
  oeffnen('Geschützter Bereich', `${pinFeld('z-pin', 'Bitte gib die PIN ein')}<p id="z-status" role="status"></p>${ownPin() ? `<div>${k('z-vergessen', '', 'PIN vergessen?', 'link')}<input type="file" id="z-beweis" hidden></div>` : ''}`, k('z-pruefen', '', 'Bestätigen', 'knopf'));
  gesperrt(); $('#z-pin').focus();
}
async function pinPruefen() {
  const pin = $('#z-pin').value; $('#z-pin').value = '';
  if (gesperrt()) return;
  if (!/^[0-9]{1,12}$/.test(pin)) return status('Bitte eine gültige PIN eingeben.');
  if (await pinOk(pin)) { setGuard({fails:0, until:0}); return openCentre(); }
  const fails = guard().fails + 1;
  setGuard(fails >= MAX_TRIES ? {fails:0, until:Date.now() + COOLDOWN} : {fails, until:0});
  if (!gesperrt()) status(`PIN falsch. Noch ${MAX_TRIES - fails}${MAX_TRIES - fails === 1 ? ' Versuch.' : ' Versuche.'}`);
}
async function pinSetzen() {
  const a = $('#z-a').value, b = $('#z-b').value;
  if (!/^[0-9]{6,12}$/.test(a)) return status('Bitte 6 bis 12 Ziffern eingeben.');
  if (a !== b) return status('Die beiden Eingaben sind verschieden.');
  const salt = hex(crypto.getRandomValues(new Uint8Array(16)));
  try { localStorage.setItem(OWN_PIN, JSON.stringify({salt, hash:await slowHash(a, salt)})); } catch { return status('Die PIN konnte nicht gespeichert werden.'); }
  openCentre(); melden('Eigene PIN gespeichert.');
}

/* ---------- Test-Zentrale: nur Dateien mit der Unterschrift des Eigentümers ---------- */
async function verifyPackage(p, anyVersion) {
  if (p?.format !== 'kochbuch-test' || p.protocol !== 1) throw Error('Das ist keine Testdatei für das Kochbuch.');
  if (!anyVersion && p.baseVersion !== version) throw Error(`Die Testdatei passt zu Version ${p.baseVersion}, installiert ist ${version}.`);
  if (![p.id, p.created, p.changes, p.html, p.sha256, p.signature].every(x => typeof x === 'string') || p.html.length > 12e6) throw Error('Die Testdatei ist unvollständig.');
  if (await sha(p.html) !== p.sha256) throw Error('Prüfsumme falsch. Die Testdatei wurde verändert.');
  const n = btoa(String.fromCharCode(...OWNER_N.match(/../g).map(x => parseInt(x, 16)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const key = await crypto.subtle.importKey('jwk', {kty:'RSA', n, e:'AQAB'}, {name:'RSASSA-PKCS1-v1_5', hash:'SHA-256'}, false, ['verify']);
  const sig = Uint8Array.from(atob(p.signature.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0));
  const msg = 'Kochbuch.TestPackage.v1:' + JSON.stringify([p.protocol, p.baseVersion, p.id, p.created, p.changes, p.sha256]);
  if (!await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, sig, new TextEncoder().encode(msg))) throw Error('Unterschrift ungültig. Die Testdatei wird nicht geöffnet.');
}
const paketLesen = async file => { if (file.size > 18e6) throw Error('Die Datei ist zu groß.'); try { return JSON.parse(await file.text()); } catch { throw Error('Die Datei ist nicht lesbar.'); } };
let wartet = null;
async function testPruefen(file) {
  if (!navigator.serviceWorker?.controller) throw Error('Bitte die App einmal schließen, neu öffnen und dann noch einmal versuchen.');
  const p = await paketLesen(file); await verifyPackage(p); wartet = p;
  oeffnen('Testversion installieren?', `<p><b>${esc(p.id)}</b></p><p>${esc(p.changes)}</p><p class="notiz">Der Test bekommt eine Kopie deiner Daten. Deine echten Daten bleiben unverändert.</p>`, k('z-doch-nicht', '', 'Abbrechen', 'knopf zwei') + k('z-einspielen', '', z('ok') + 'Installieren', 'knopf'));
}
async function einspielen() {
  const p = wartet; if (!p) return; wartet = null;
  await testKopie();
  await (await caches.open(TEST_CACHE)).put(ROOT + 'test/', new Response(p.html, {headers:{'Content-Type':'text/html; charset=utf-8'}}));
  store(TEST_META, {id:p.id, changes:p.changes, base:p.baseVersion}); openCentre(); melden('Testversion installiert.');
}

/* ---------- Fuchs-Zentrale ---------- */
const UEBERGABE = () => `Unser Kochbuch, Version ${version}.\nAdresse: ${ROOT}\nQuellcode und Arbeitsanweisung (CLAUDE.md): GitHub Fuchs009/Kochbuch (privat). Veröffentlicht wird in Fuchs009/kochbuch-app.\nBitte zuerst CLAUDE.md lesen. Erst eine Testdatei (.bau) bauen, veröffentlichen erst nach meinem ausdrücklichen Go. Für die Testdatei lade ich meine private Startdatei hoch (Boule_Spielanalyse_Startdatei_PRIVAT.txt).`;
function openCentre() {
  const t = read(TEST_META), alt = t && !TEST && t.base !== version;
  oeffnen('Fuchs-Zentrale', `<section class="zteil"><h3>Test-Zentrale</h3>
  <p>${TEST ? 'Du bist gerade in der Testversion.' : t ? `Installiert: <b>${esc(t.id)}</b><br>${esc(t.changes)}` : 'Keine Testversion installiert.'}</p>${alt ? `<p class="notiz">Dieser Test gehört zur älteren Version ${esc(t.base)}. Du kannst ihn löschen.</p>` : ''}
  ${TEST ? k('z-zurueck', '', 'Zur echten App', 'knopf breit') : `${t ? k('z-offen', '', 'Testversion öffnen', 'knopf breit') : ''}<label class="knopf ${t ? 'zwei ' : ''}breit dateiwahl">${z('hochladen')}Testdatei installieren<input type="file" id="z-bau"></label>${t ? k('z-loeschen', '', 'Testversion löschen', 'link') : ''}`}
  <details class="klein"><summary>So geht das Testen</summary><ol><li>Claude schickt dir eine Datei, die auf .bau endet. Speichere sie auf dem Handy.</li><li>Tippe auf „Testdatei installieren“ und wähle sie aus.</li><li>Probiere alles in Ruhe aus. Oben steht dann „Testversion“.</li><li>Alles gut? Schreib Claude „Go, veröffentlichen“. Erst dann bekommen alle das Update.</li></ol></details></section>
  <section class="zteil"><h3>Diese App</h3><p>Version <b>${esc(version)}</b></p>${TEST ? '' : k('z-update', '', 'Nach Update suchen', 'knopf zwei breit')}${k('z-text', '', 'Text für einen neuen Chat kopieren', 'link')}</section>
  <section class="zteil"><h3>PIN</h3><p>${ownPin() ? 'Auf diesem Gerät gilt deine eigene PIN.' : 'Es gilt die gleiche PIN wie in deinen anderen Apps.'}</p>${TEST ? '' : `${k('z-eigene', '', ownPin() ? 'Eigene PIN ändern' : 'Eigene PIN festlegen', 'link')}${ownPin() ? k('z-standard', '', 'Zurück zur Standard-PIN', 'link') : ''}`}</section>`, '');
}
const mitMeldung = f => { Promise.resolve().then(f).catch(e => melden(e.message || 'Das hat nicht geklappt.')); return 1; };
Object.assign(tun, {
  'z-pruefen':() => mitMeldung(pinPruefen), 'z-vergessen':() => { melden('Wähle eine Testdatei (.bau) von Claude. Sie beweist, dass du der Eigentümer bist.'); $('#z-beweis').click(); return 1; },
  'z-eigene':() => { oeffnen('Eigene PIN', `<p class="hinweis">6 bis 12 Ziffern. Sie gilt nur auf diesem Gerät.</p>${pinFeld('z-a', 'Neue PIN')}${pinFeld('z-b', 'Noch einmal')}<p id="z-status" role="status"></p>`, k('z-setzen', '', 'PIN speichern', 'knopf')); return 1; },
  'z-setzen':() => mitMeldung(pinSetzen), 'z-standard':() => { localStorage.removeItem(OWN_PIN); openCentre(); return 1; },
  'z-einspielen':() => mitMeldung(einspielen), 'z-doch-nicht':() => { wartet = null; openCentre(); return 1; },
  'z-offen':() => { location.href = ROOT + 'test/'; return 1; }, 'z-zurueck':() => { location.href = ROOT; return 1; },
  'z-loeschen':() => mitMeldung(async () => { await caches.delete(TEST_CACHE); await testLeeren(); localStorage.removeItem(TEST_META); openCentre(); melden('Testversion gelöscht.'); }),
  'z-update':() => { blatt.close(); updateSuchen(); return 1; },
  'z-text':() => mitMeldung(async () => { await navigator.clipboard.writeText(UEBERGABE()); melden('Text kopiert.'); }),
  recht:v => { oeffnen(RECHT[v][0], `<div class="recht">${RECHT[v][1]}</div>`, ''); return 1; }
});
document.addEventListener('change', e => {
  const f = e.target.files?.[0]; if (!f) return;
  if (e.target.id === 'z-bau') { mitMeldung(() => testPruefen(f)); e.target.value = ''; }
  if (e.target.id === 'z-beweis') { mitMeldung(async () => { await verifyPackage(await paketLesen(f), true); localStorage.removeItem(OWN_PIN); setGuard({fails:0, until:0}); askPin(); melden('Es gilt wieder die Standard-PIN.'); }); e.target.value = ''; }
});
document.addEventListener('keydown', e => { if (e.key === 'Enter' && e.target.classList?.contains('pin')) { e.preventDefault(); blatt.querySelector('.fuss .knopf')?.click(); } });
if (TEST) {
  const b = document.createElement('div'); b.className = 'testbalken';
  b.innerHTML = `<span>Testversion ${esc(read(TEST_META)?.id || '')}</span>${k('z-zurueck', '', 'Beenden')}`; document.body.prepend(b);
}
}
