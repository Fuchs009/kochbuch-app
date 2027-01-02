// Info-Knopf oben: zu jeder Seite Fragen und Antworten mit nachgebauten Knöpfen. Ändert sich die App, hier mitändern.
// Frage: [Zeichen, Frage, Schritte, Tipp]. Schritt: [Bild, Text]. Die Bilder sind nur Ansicht, darum span statt button.
(() => {
  const {$, ort, tun, z, oeffnen} = window.Kochbuch;
  const taste = (i, t = '', art = '') => `<span class="knopf ${art}">${i ? z(i) : ''}${t}</span>`, hell = (i, t) => taste(i, t, 'zwei'), chip = (t, an) => `<span class="chip" ${an ? 'data-an' : ''}>${t}</span>`;
  const zart = a => `<span class="art art-${a}">${z(ART[a].i)}</span>`, rund = (i, art = '') => `<span class="izeichen ${art}">${z(i)}</span>`, feld = t => `<span class="ifeld">${t}</span>`, kreis = (i, art) => `<span class="ikreis ${art}">${z(i)}</span>`, reihe = (...x) => `<span class="ireihe">${x.join('')}</span>`;
  const sache = (n, kat) => wareBild(n, kat), geraet = g => svg48(GERAET[g].bild), gesicht = i => `<svg viewBox="0 0 48 48">${anfang(['Papa', 'Mama', 'Tochter', 'Sohn'][i], i)}</svg>`, pfeil = z('vor');

  const EINTRAGEN = ['plus', 'Wie trage ich ein Rezept ein?', [
    [taste('plus', '', 'gruenplus'), 'Bei den Rezepten oben auf das Plus tippen.'],
    [reihe(geraet('herd'), geraet('backofen'), geraet('mixer')), 'Name, Minuten und Personen eintragen. Jeden Namen gibt es nur einmal. Dann antippen, welche Geräte ihr braucht.'],
    [reihe(sache('Mehl', 'vorrat'), feld('250'), feld('g')), 'Jede Zutat bekommt Menge, Einheit und Rubrik. Die Rubrik sortiert sie später beim Einkaufen.'],
    [feld('Für den Teig'), 'Mehrere Teile? „Überschrift dazu“ teilt die Zutaten in Gruppen. Mit dem Pfeil rückt sie nach oben.'],
    [reihe('<span class="izahl">1</span>', '<span class="izahl">2</span>', '<span class="izahl">3</span>'), 'Jeden Handgriff als eigenen Schritt schreiben. Mit dem Pfeil rückt ein Schritt nach oben.'],
    [taste('ok', 'Speichern'), 'Ganz unten speichern. Ein Foto macht ihr danach auf der Rezeptseite.']],
    'Unterbrochen? Angefangenes bleibt erhalten. Ihr findet es über den Rezepten wieder.'];
  const KLAMMER = ['stift', 'Wie kommt die Menge in den Schritt?', [
    [hell('', 'Milch'), 'Beim Schritt „Zutat mit Menge einfügen“ öffnen und die Zutat antippen.'],
    [feld('[Milch] zugeben'), 'Im Rezept steht dann <b>200 ml Milch zugeben</b>.'],
    [feld('[Milch 50] zugeben'), 'Mit Zahl kommt nur ein Teil davon: <b>50 ml Milch</b>. Auch [Mehl 500 g] geht.']],
    'Der Name in der Klammer muss genauso heißen wie bei den Zutaten. Die Mengen rechnen sich für mehr oder weniger Personen mit um.'];
  const DATEI = ['hochladen', 'Wie hole ich Rezepte aus einer Datei?', [
    [taste('plus', '', 'gruenplus'), 'Auf das Plus tippen.'],
    [hell('hochladen', 'Aus Datei'), '„Rezept aus Datei holen“ antippen und die Datei auswählen.'],
    [taste('ok', 'Übernehmen'), 'Anhaken, was ihr haben wollt, und übernehmen.'],
    [rund('buch'), 'Mehrere Rezepte stehen danach ganz unten bei „Neue Rezepte“. Nach dem Speichern oder Prüfen rücken sie nach oben.']],
    'Eure eigenen Rezepte werden nie ohne Nachfrage ersetzt.'];
  const PRUEFEN = ['ok', 'Wie prüfe ich ein Rezept?', [
    [kreis('uhr', 'nein'), 'Erst einmal nachkochen. Solange ist das Rezept „Nicht geprüft“.'],
    [reihe(gesicht(0), gesicht(1), gesicht(2)), 'Danach auf das rote Zeichen tippen und auswählen, wer es mag.'],
    [kreis('ok', 'ja'), 'Zeit und Personen berichtigen und speichern. Jetzt ist es geprüft.']],
    'Erst geprüfte Rezepte erscheinen beim Filter „Wer?“.'];
  const NACH_EINKAUF = ['wagen', 'Was fehlt mir für dieses Gericht?', [
    [taste('wagen', 'Fehlt etwas?'), 'Unter den Zutaten antippen.'],
    [reihe('<span class="ihaken">' + z('ok') + '</span>', sache('Milch', 'kuehl')), 'Anhaken, was ihr braucht. Was ihr „meistens zu Hause“ habt, ist nicht angehakt.'],
    [rund('wagen'), 'Alles Angehakte liegt dann im Einkaufswagen.']],
    'Im Wagen steht eure übliche Menge, zum Beispiel 1 Liter Milch. Nicht die 50 ml aus dem Rezept.'];

  const INFO = {
    rezepte:['Rezepte', 0, [
      EINTRAGEN,
      ['stern', 'Was bedeuten die Zeichen rechts?', [
        [kreis('ok', 'ja'), '<b>Geprüft.</b> Ihr habt es gekocht und wisst, wer es mag.'],
        [kreis('uhr', 'nein'), '<b>Nicht geprüft.</b> Noch nie gekocht, die Zeit ist geschätzt.'],
        [rund('stern', 'gold'), '<b>Favorit.</b> Steht in der Liste immer vorn.'],
        [rund('blatt'), '<b>Art.</b> Hier gebt ihr an, ob es vegetarisch, mit Fleisch oder mit Fisch ist.']],
        'Einfach auf ein Zeichen tippen, dann ändert ihr es.'],
      ['blatt', 'Vegetarisch, Fleisch oder Fisch?', [
        [rund('blatt'), 'Auf das Blatt an der Karte tippen. Oder das Rezept öffnen, dort steht es unter dem Namen.'],
        [zart('vegetarisch'), '<b>Vegetarisch</b>'],
        [zart('nichtvegetarisch'), '<b>Nicht vegetarisch</b>'],
        [reihe(zart('fleisch'), zart('fisch')), '<b>Fleisch</b> oder <b>Fisch</b> ist drin.'],
        [reihe(zart('vegetarisch'), zart('nichtvegetarisch')), 'Geht beides? Dann beide antippen und im Rezept als Notiz dazuschreiben, wie.']],
        'Ihr könnt so viele antippen, wie passen. Noch ein Tipp nimmt das Zeichen wieder weg.'],
      ['lupe', 'Wie finde ich das richtige Gericht?', [
        [feld(z('lupe') + 'Nudeln'), 'Oben einen Namen oder eine Zutat eintippen. Mehrere Wörter gehen auch, zum Beispiel „Nudeln Tomate“.'],
        ['<span class="itipp">Papa</span>', '<b>Einmal tippen, hell:</b> Papa ist dabei, andere dürfen es auch mögen. Bei mehreren müssen alle dabei sein.'],
        ['<span class="itipp nur">Papa</span>', '<b>Zweimal tippen, dunkel:</b> Nur Papa, sonst niemand. Sind mehrere gewählt, genau diese. Noch ein Tipp schaltet aus.'],
        [reihe(geraet('herd'), geraet('grill')), '<b>Geräte</b> gehen genauso. Hell: wird gebraucht. Dunkel: nur das und kein anderes Gerät.'],
        [reihe(sache('Kartoffeln', 'gemuese'), sache('Milch', 'kuehl')), '<b>Zutaten:</b> Nur Rezepte, in denen alle gewählten Zutaten vorkommen.'],
        [reihe(zart('vegetarisch'), zart('fisch')), '<b>Art:</b> Hell heißt, das Zeichen ist dabei, bei mehreren reicht eins. Dunkel heißt, nur das.'],
        [reihe(chip('Geprüft', 1), chip('Favoriten', 1)), 'Auch das lässt sich dazu antippen.']],
        'Fehlt ein Rezept? Dann ist meist noch ein Filter an. „Filter löschen“ zeigt wieder alle.'],
      PRUEFEN, DATEI]],
    rezept:['Kochen', 0, [
      ['leute', 'Wie rechne ich die Mengen um?', [
        [reihe(rund('minus'), '<b class="igross">4</b>', rund('plus')), 'Bei „Für wie viele?“ die Personen einstellen.'],
        [reihe(feld('200 g'), pfeil, feld('400 g')), 'Zutaten und Schritte zeigen sofort die neuen Mengen.']],
        'Die Garzeit rechnet sich nicht mit um. Bei großen Mengen dauert es oft länger.'],
      ['uhr', 'Wie koche ich damit?', [
        [reihe('<span class="izahl">1</span>', pfeil, kreis('ok', 'ja')), 'Fertigen Schritt antippen, dann ist er abgehakt.'],
        [chip(z('uhr') + '10 Min.'), 'Steht eine Zeit im Schritt, startet ihr hier den Timer. Es können mehrere laufen.'],
        [hell('uhr', 'Eigener Timer'), 'Für jede andere Zeit.']],
        'Der Bildschirm bleibt beim Kochen an. Lasst die App offen, sonst klingelt der Timer nicht.'],
      NACH_EINKAUF,
      ['kalender', 'Wie kommt es in den Wochenplan?', [
        [hell('kalender', 'In den Wochenplan'), 'Unter den Zutaten antippen.'],
        [reihe(chip('Alle', 1), chip('Mo'), chip('Di')), 'Auswählen für wen, dann den Tag antippen. Fertig.']], ''],
      ['kamera', 'Wie kommt ein Foto dazu?', [
        [rund('kamera'), 'Neues Foto machen.'],
        [rund('galerie'), 'Oder ein Bild nehmen, das schon auf dem Handy ist.'],
        [hell('ok', 'Übernehmen'), 'Rahmen zurechtschieben und übernehmen.']], 'Ohne eigenes Foto seht ihr immer den Topf.'],
      ['stift', 'Ändern, kopieren oder verschicken?', [
        [rund('stift'), 'Der Stift öffnet das Rezept zum Ändern oder Löschen.'],
        [rund('kopie'), 'Die zwei Blätter machen eine Kopie. Sie öffnet sich gleich, damit ihr sie umbenennen könnt. Das Original bleibt. „Abbrechen“ verwirft die Kopie.'],
        [rund('senden'), 'Der Flieger verschickt es: als Nachricht zum Lesen oder als Datei für ein anderes Kochbuch.'],
        [reihe(rund('stern', 'gold'), zart('vegetarisch'), zart('fleisch')), 'Favorit und die Art könnt ihr auch hier antippen.']], '']]],
    bearbeiten:['Rezept schreiben', 0, [
      [...EINTRAGEN.slice(0, 2), EINTRAGEN[2].slice(1), EINTRAGEN[3]], KLAMMER,
      ['wagen', 'Was heißt „Haben wir meistens zu Hause“?', [
        [reihe('<span class="ihaken">' + z('ok') + '</span>', sache('Salz', 'gewuerz')), 'Gedacht für Salz, Öl und Ähnliches.'],
        [rund('wagen'), 'Diese Zutaten sind beim Einkaufen nicht angehakt. Fehlt doch etwas, hakt ihr es dort an.']], ''],
      ['uhr', 'Wie entsteht ein Timer?', [
        [feld('10 Minuten kochen'), 'Einfach die Zeit in den Schritt schreiben. Auch „fünf Minuten“ geht.'],
        [chip(z('uhr') + '10 Min.'), 'Im Rezept steht darunter von allein der Timer.']], 'Bei „10 bis 15 Minuten“ klingelt er nach 10.'],
      DATEI]],
    plan:['Wochenplan', 1, [
      ['plus', 'Wie trage ich ein Essen ein?', [
        [reihe('<b class="igross">Mo</b>', rund('plus')), 'Beim Tag rechts auf das Plus tippen.'],
        [reihe(chip('Alle', 1), chip('Papa')), 'Auswählen, für wen es ist. Die Portionen passen sich an.'],
        [feld(z('lupe') + 'Rezept'), 'Rezept suchen und antippen. Schon steht es im Plan.'],
        [feld('Essen gehen'), 'Ohne Rezept: ganz unten etwas eintippen und auf „Eintragen“.']],
        'Kommt Besuch? Dann stellt ihr einfach mehr Portionen ein.'],
      ['leute', 'Jeder isst etwas anderes?', [
        [reihe(gesicht(0), gesicht(1), pfeil, sache('Fisch', 'fleisch')), 'Erstes Gericht eintragen und nur diese Personen wählen.'],
        [reihe(gesicht(2), gesicht(3), pfeil, sache('Nudeln', 'vorrat')), 'Noch einmal auf das Plus. Die Übrigen sind dann schon ausgewählt.']], ''],
      ['stift', 'Wie ändere oder verschiebe ich etwas?', [
        [rund('stift'), 'Stift neben dem Gericht antippen.'],
        [reihe(feld('Mo'), pfeil, feld('Mi')), 'Anderen Tag, andere Personen oder Portionen wählen. Oder entfernen. War es das letzte Gericht der Woche, gehen seine Zutaten auch aus dem Wagen.']], 'Ein Tipp auf das Gericht selbst öffnet das Rezept mit den passenden Mengen.'],
      ['wagen', 'Wie wird daraus die Einkaufsliste?', [
        [taste('wagen', 'Liste füllen'), 'Ganz unten auf „Einkaufsliste füllen“ tippen.'],
        [reihe(sache('Kartoffeln', 'gemuese'), rund('plus'), sache('Kartoffeln', 'gemuese')), 'Gleiche Zutaten aus allen Gerichten sind zusammengezählt. Was ihr dafür schon gekauft habt, ist nicht mehr angehakt.'],
        [reihe('<span class="ihaken">' + z('ok') + '</span>', sache('Milch', 'kuehl')), 'Anhaken, was fehlt, und in den Wagen legen. Was vom letzten Mal schon drinliegt, ist angehakt.']],
        'Es zählen nur heute und die kommenden Tage der angezeigten Woche. Plan geändert? Einfach noch einmal antippen.'],
      ['kalender', 'Wie komme ich in eine andere Woche?', [
        [reihe(rund('zurueck'), rund('vor')), 'Mit den Pfeilen oben blättern.'],
        [feld('Diese Woche'), 'Ein Tipp auf die Mitte bringt euch zurück zu heute.']], '']]],
    einkauf:['Einkauf', 2, [
      ['plus', 'Wie kommt etwas in den Wagen?', [
        [chip(z('plus') + 'Auswählen', 1), 'Oben auf „Auswählen“ tippen.'],
        [reihe(sache('Milch', 'kuehl'), pfeil, kreis('ok', 'ja')), 'Rubrik aufklappen und Sachen antippen. Mit Haken liegen sie im Wagen, noch ein Tipp nimmt sie heraus.'],
        [taste('plus', 'Neu', 'kupfer'), 'Gibt es die Sache noch nicht? Dann hier neu anlegen. In leeren Rubriken geht das auch direkt.'],
        [reihe(rund('buch'), rund('kalender')), 'Auch aus einem Rezept und aus dem Wochenplan könnt ihr den Wagen füllen.']], ''],
      ['stift', 'Wie lege ich unsere übliche Menge fest?', [
        [rund('stift'), 'Im Wagen auf den Stift tippen. Oder bei „Auswählen“ erst auf „Ändern“ und dann auf die Sache.'],
        [reihe(feld('2'), feld('1 Liter')), 'Anzahl und Größe eintragen. Das bleibt für jeden Einkauf gespeichert.'],
        [reihe(chip('Aldi', 1), chip('Rewe')), 'Dazu Rubrik, Laden und ein Foto, damit jeder das Richtige mitbringt.']],
        'Nur diesmal mehr? Dann im Wagen auf die Zahl tippen, zum Beispiel auf <b>1×</b>.'],
      ['ok', 'Wie kaufe ich damit ein?', [
        [reihe(chip('Alle'), chip('Aldi', 1)), 'Laden antippen. Ihr seht dann nur, was es dort gibt, und alles ohne festen Laden.'],
        [reihe('<span class="ikreis offen"></span>', pfeil, kreis('ok', 'ja')), 'Sache antippen, wenn sie eingepackt ist.'],
        [hell('', 'Wegräumen'), 'Zu Hause auf „Wegräumen“ tippen. Die Sachen bleiben für das nächste Mal gespeichert.']], ''],
      ['eile', 'Was macht der Blitz?', [
        [rund('eile', 'rot'), 'Antippen heißt: Das ist eilig. Es steht dann ganz oben.'],
        [chip(z('eile') + 'Nur Eiliges', 1), 'Zeigt nur diese Sachen.']], ''],
      ['senden', 'Wie schicke ich die Liste jemandem?', [
        [hell('senden', 'Verschicken'), 'Antippen und aussuchen: WhatsApp-Nachricht zum Lesen oder Datei zum Abhaken.'],
        [hell('hochladen', 'Liste holen'), 'Der andere tippt hier und wählt die Datei aus. Die Sachen kommen in seinen Wagen dazu.']],
        'Verschickt wird, was ihr gerade seht. Ist ein Laden gewählt, geht nur dessen Liste raus. Jedes Handy hat seine eigenen Daten.']]],
    mehr:['Sichern und Einstellungen', -1, [
      ['runterladen', 'Warum soll ich sichern?', [
        [reihe(rund('buch'), rund('kalender'), rund('wagen')), 'Alles liegt nur auf diesem Gerät. Ist es weg, sind auch die Rezepte weg.'],
        [taste('runterladen', 'Datei speichern'), 'Speichert alles Angehakte in einer Datei.'],
        [rund('senden'), 'Schickt euch die Datei, damit sie auch woanders liegt.']], 'Nach 30 Tagen erinnert euch die App daran.'],
      ['hochladen', 'Wie kommt alles auf ein neues Handy?', [
        [taste('runterladen', 'Datei speichern'), 'Auf dem alten Handy sichern und die Datei verschicken.'],
        [hell('hochladen', 'Datei auswählen'), 'Auf dem neuen Handy die Datei auswählen.'],
        [taste('ok', 'Zurückholen'), 'Anhaken, was ihr wollt, und zurückholen.']],
        'Was gleich heißt, wird durch das aus der Datei ersetzt. Alles andere bleibt.'],
      ['leute', 'Wie ändere ich Läden und Namen?', [
        [feld('Aldi, Rewe, dm'), 'Läden mit Komma trennen. Beim Umbenennen fragt die App, ob die Sachen mit umziehen.'],
        [reihe(gesicht(0), gesicht(1), rund('plus')), 'Bis zu 12 Personen eintragen.'],
        [taste('ok', 'Speichern'), 'Speichern nicht vergessen.']],
        'Wer entfernt wird, verschwindet auch bei den Rezepten.'],
      ['zahnrad', 'Wie bekomme ich die neueste Version?', [
        [hell('', 'Update suchen'), 'Unten bei „Diese App“ antippen.'],
        [taste('', 'Aktualisieren'), 'Gibt es etwas Neues, fragt die App nach. Eure Daten bleiben erhalten.']], '']]]
  };
  const seite = o => o.startsWith('rezept-') ? 'rezept' : INFO[o] ? o : 'rezepte';
  const weg = an => `<div class="iweg" role="img" aria-label="Erst Rezepte, dann Plan, dann Einkauf">${[['buch', 'Rezepte', 'sammeln'], ['kalender', 'Plan', 'Woche füllen'], ['wagen', 'Einkauf', 'Liste abhaken']].map(([i, t, u], n) => `${n ? pfeil : ''}<div class="${n === an ? 'an' : ''}">${z(i)}<b>${t}</b><small>${u}</small></div>`).join('')}</div>`;
  tun.info = () => {
    const [titel, an, fragen] = INFO[seite(ort())];
    oeffnen('So geht’s: ' + titel, `${an < 0 ? '' : weg(an)}<div class="info">${fragen.map(([i, f, l, tipp]) => `<details name="info"><summary>${z(i)}<span>${f}</span><span class="pfeil">${z('runter')}</span></summary><ol>${l.map(([b, t]) => `<li><span class="ibild" aria-hidden="true">${b}</span><span>${t}</span></li>`).join('')}</ol>${tipp ? `<p class="itipp">${z('info')}<span>${tipp}</span></p>` : ''}</details>`).join('')}</div>`, '');
    return 1;
  };
  $('#info').innerHTML = z('info');
})();
