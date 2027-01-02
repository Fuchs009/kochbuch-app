/* Neuigkeiten je Version, neueste zuerst. Quelle für Versionsnummer, Update-Fenster und „Was ist neu?“.
   Nach dem Gleichheitszeichen steht reines JSON bis zur Zeile mit "];", weil die alte Version diese Datei vor dem Update liest.
   Aufbau: [Version, Datum, [[Art (neu, anders, behoben), Symbol, Titel, Text], ...]] */
window.FUCHS_NEUIGKEITEN=[
["1.8.4","02.01.2027",[
 ["neu", "👆", "Filter in zwei Stufen", "Bei „Wer?“, Geräte und Art: Einmal tippen wird hell und zeigt alles, wo es dabei ist. Zweimal tippen wird dunkel und zeigt nur das. Der dritte Tipp schaltet aus."],
 ["anders", "➕", "Grünes Plus", "Der Knopf für ein neues Rezept ist jetzt grün."],
 ["behoben", "🍳", "Beim Kochen", "Schließt das Handy die App, bleiben abgehakte Schritte und eingestellte Portionen erhalten."],
 ["behoben", "🛒", "Wochenplan und Einkauf", "Ändert ihr die Portionen, bleibt schon Gekauftes gekauft. Nehmt ihr ein Gericht heraus, gehen seine Zutaten aus dem Wagen, außer ein anderes Gericht braucht sie."],
 ["behoben", "📄", "Rezept kopieren", "Geht ihr mit der Zurück-Taste aus einer unveränderten Kopie, bleibt sie nicht mehr im Kochbuch."]
]],
["1.8.3","01.01.2027",[
 ["anders", "👥", "Filter Wer?", "Es erscheinen nur noch Rezepte, die genau die ausgewählten Personen mögen. Mag es noch jemand, wird es nicht gezeigt. Was alle mögen, findet ihr, wenn ihr alle antippt."]
]],
["1.8.2","01.01.2027",[
 ["anders", "🍳", "Filter Geräte", "Es erscheinen nur noch Rezepte, bei denen das gewählte Gerät hinterlegt ist. Bei mehreren Geräten müssen alle dabei sein."],
 ["anders", "🛒", "Nichts doppelt kaufen", "„Einkaufsliste füllen“ merkt sich, was ihr für die Woche schon gekauft habt. Nehmt ihr bei „Fehlt etwas?“ einen Haken weg, kommt die Sache auch aus dem Wagen."],
 ["anders", "⏱️", "Timer", "Ein Timer läuft je Schritt nur einmal, und viele Timer verdecken nicht mehr den ganzen Bildschirm."],
 ["behoben", "📄", "Rezepte", "Lange Namen passen auf den Bildschirm. Brecht ihr eine Kopie ab, bleibt sie nicht mehr im Kochbuch."],
 ["behoben", "📅", "Wochenplan und Namen", "„Heute“ stimmt auch nach Mitternacht, und gelöschte Rezepte sind im Plan gekennzeichnet. Namen und Läden lassen sich auch mit zwei offenen Fenstern speichern."]
]],
["1.8.1","01.01.2027",[
 ["anders", "🛡️", "Nichts geht verloren", "Gelöschte Zutaten und Schritte lassen sich zurückholen. Tippt ihr neben ein ausgefülltes Fenster, fragt die App nach. „Gespeichert“ steht nur noch da, wenn es wirklich stimmt."],
 ["anders", "🔍", "Suche mit mehreren Wörtern", "„Nudeln Tomate“ findet jetzt auch „Nudeln mit Tomatensoße“."],
 ["anders", "⏱️", "Timer bei Zahlwörtern", "Auch bei „fünf Minuten“ oder „zwei Stunden“ gibt es jetzt einen Timer."],
 ["behoben", "✏️", "Rezepte schreiben", "Zutaten ohne Menge zeigen kein „g“ mehr, ⅓ wird verstanden, und eckige Klammern im Text stören nicht mehr. Die Zurück-Taste führt nach dem Speichern nicht mehr in ein leeres Rezept."],
 ["behoben", "🛒", "Wochenplan und Einkauf", "Nehmt ihr das letzte Gericht aus dem Plan, gehen seine Zutaten auch aus dem Wagen."],
 ["behoben", "ℹ️", "Info-Knopf", "Auf kleinen Bildschirmen war der Info-Knopf bei den Rezepten verdeckt."]
]],
["1.8.0","01.01.2027",[
 ["neu", "🥣", "Zutaten in Gruppen", "Beim Bearbeiten gibt es „Überschrift dazu“, zum Beispiel „Für den Teig“ und „Für die Soße“. Mit dem Pfeil rückt sie nach oben."],
 ["neu", "🏪", "Läden umbenennen", "Ändert ihr den Namen eines Ladens, fragt die App, ob die Sachen mit umziehen sollen."],
 ["anders", "🛡️", "Daten sicherer", "Beim Zurückholen wird nur ersetzt, was gleich heißt. Klappt das Speichern nicht, bleibt euer Text stehen. Lange Texte werden nicht mehr gekürzt, und ein gelöschtes Foto lässt sich zurückholen."],
 ["anders", "⚡", "Schneller mit vielen Fotos", "Die Rezeptliste reagiert auch mit vielen Fotos zügig."],
 ["behoben", "⏱️", "Timer", "Zeiten wie „1/2 Stunde“ oder „1 Stunde 30 Minuten“ stimmen jetzt. Nach einem Neustart klingelt der Timer wieder, sobald ihr die App einmal berührt habt."],
 ["behoben", "🔢", "Mengen", "½, 1/2 und 1.500 werden richtig verstanden. Aus 500 g von 1 kg Mehl werden im Schritt keine 500 kg mehr. Die Mehrzahl stimmt, zum Beispiel „3 Scheiben“."],
 ["behoben", "🛒", "Einkauf und Einstellungen", "„Einkaufsliste füllen“ nimmt beim zweiten Mal nichts Ausgewähltes mehr heraus. Geänderte Läden und Namen gehen nicht mehr still verloren."]
]],
["1.7.0","01.01.2027",[
 ["neu", "📄", "Rezept kopieren", "Im Rezept oben auf die zwei Blätter tippen. Die Kopie öffnet sich gleich, damit ihr sie umbenennen könnt. Das Original bleibt, wie es ist."],
 ["neu", "✏️", "Gleicher Name", "Gibt es einen Namen schon, sagt euch die App das beim Eintippen. So heißen keine zwei Rezepte gleich."],
 ["anders", "📍", "Rezepte weiter anschauen", "Nach einem Rezept steht die Liste wieder dort, wo ihr aufgehört habt."]
]],
["1.6.0","01.01.2027",[
 ["neu", "🍗", "Vegetarisch, Fleisch, Fisch", "Zum Blatt kommen ein durchgestrichenes Blatt für nicht vegetarisch, eine Keule und ein Fisch. Ihr könnt mehrere bei einem Gericht antippen."],
 ["anders", "🌿", "Filter Art", "Aus dem Filter Vegetarisch ist „Art“ geworden. Dort stehen alle vier zur Auswahl. Eure Blätter sind noch da."]
]],
["1.5.0","01.01.2027",[
 ["neu", "🌿", "Vegetarisch", "Tippt bei einem Rezept auf das Blatt, dann gilt es als vegetarisch. Oben könnt ihr danach filtern."],
 ["neu", "ℹ️", "Info auf jeder Seite", "Oben gibt es jetzt ein i. Dahinter stehen Fragen und Antworten mit Bildern, passend zu der Seite, auf der ihr gerade seid."],
 ["anders", "✅", "Drei Zeichen untereinander", "Rechts auf jeder Karte stehen jetzt geprüft, Favorit und vegetarisch. Ein Tipp darauf ändert es."],
 ["neu", "🍫", "Rubrik Süßes", "Beim Einkauf gibt es jetzt Süßes. Unter „Auswählen“ seht ihr nun alle Rubriken, auch leere, und könnt dort gleich etwas anlegen. Sonstiges heißt jetzt Verschiedenes."],
 ["anders", "🦊", "Der Fuchs", "Er trägt eine kleinere Mütze und hat den Kochlöffel weggelegt."],
 ["neu", "🔌", "Mixer und Grill", "Bei den Geräten gibt es zwei mehr, und der Herd zeigt jetzt ein Kochfeld mit vier Platten."]
]],
["1.4.0","01.01.2027",[
 ["neu", "📥", "Neue Rezepte", "Rezepte aus einer Datei liegen ganz unten unter „Neue Rezepte“. Habt ihr eins angepasst und gespeichert oder geprüft, steht es oben bei den anderen. Eure eigenen Rezepte bleiben dabei, wie sie sind."],
 ["anders", "🍲", "Erst der Topf, dann euer Foto", "Jedes Rezept zeigt den dampfenden Topf, bis ihr ein eigenes Foto macht. Bilder zum Auswählen gibt es nicht mehr."],
 ["anders", "🥚", "Einheiten aufgeräumt", "Für 3 Eier oder 2 Zitronen wählt ihr jetzt „Stück“. „Ohne“ und „etwas“ stehen nicht mehr in der Auswahl."]
]],
["1.3.0","01.01.2027",[
 ["neu", "💡", "Bildschirm bleibt an", "Ist ein Rezept offen, geht der Bildschirm beim Kochen nicht mehr aus. Liegt das Handy 45 Minuten unberührt, darf er wieder ausgehen."],
 ["neu", "✏️", "Angefangenes bleibt erhalten", "Geht die App beim Schreiben eines Rezepts zu, ist nichts verloren. Über den Rezepten geht es mit „Weiter“ weiter."],
 ["neu", "📤", "Ein Rezept verschicken", "Oben im Rezept auf den Papierflieger tippen: als Nachricht zum Lesen oder als Datei. Die Datei holt ihr über das Plus mit „Rezept aus Datei holen“ ins Kochbuch."],
 ["neu", "🔎", "Suche im Wochenplan", "Beim Eintragen eines Essens findet ihr Rezepte jetzt über ein Suchfeld."],
 ["neu", "💾", "Erinnerung ans Sichern", "Ist die letzte Datensicherung über einen Monat her, erinnert euch das Kochbuch daran."],
 ["neu", "⭐", "Favoriten zuerst", "Eure Favoriten stehen bei den Rezepten ganz oben. Danach kommen alle anderen nach dem ABC, auch im Wochenplan."],
 ["neu", "📝", "Felder wachsen mit", "Beim Bearbeiten eines Rezepts seht ihr immer den ganzen Text, ohne das Feld von Hand größer zu ziehen."],
 ["behoben", "⏱️", "Timer bei halben Stunden", "Steht im Rezept 1,5 Stunden, startet der Timer jetzt auch mit 1½ Stunden."],
 ["behoben", "🧹", "Kleinigkeiten aufgeräumt", "Der Wochenplan zeigt nach Mitternacht den richtigen Tag. Sachen aus einem gelöschten Laden gehen beim Einkaufen nicht mehr unter."]
]],
["1.2.0","01.01.2027",[
 ["neu", "🍽️", "Wochenplan: Für wen?", "Zu jedem Essen wählt ihr aus, für wen es ist: für alle oder nur für einzelne. So kann jeder am selben Tag sein eigenes Gericht haben. Schon eingetragenes Essen ändert ihr über den Stift."]
]],
["1.1.0","01.01.2027",[
 ["neu", "📷", "Fotos direkt machen", "Ein Tipp auf die Kamera öffnet die Kamera. Danach zuschneiden und übernehmen. Ein vorhandenes Bild geht weiter über das Bildsymbol daneben."],
 ["neu", "🛒", "Eure übliche Menge", "Zu jeder Einkaufssache tragt ihr einmal ein, wie viel ihr normalerweise kauft, zum Beispiel 2× 1 Liter Milch. Zu finden unter Einkauf, Auswählen, Ändern."],
 ["anders", "🔢", "Diesmal mehr", "Im Einkaufswagen gilt eine geänderte Anzahl nur für diesen Einkauf. Beim nächsten Mal steht wieder die übliche Menge da."],
 ["neu", "🥄", "Einheit auswählen", "Beim Bearbeiten eines Rezepts wählt ihr die Einheit aus einer Liste, zum Beispiel TL oder gehäufter EL. Fehlt eine, tippt ihr sie einmal ein. Danach steht sie mit in der Liste."],
 ["neu", "👨‍👩‍👧‍👦", "Bis zu 12 Personen", "Ihr könnt jetzt Personen hinzufügen und entfernen, oben rechts unter Einstellungen bei Läden und Namen."],
 ["anders", "📌", "Filter bleiben stehen", "Bei den Rezepten bleiben Suche und Filter oben, und der Bereich ist kleiner."],
 ["neu", "📲", "App installieren", "Wer das Kochbuch im Browser öffnet, findet den Knopf gleich auf der ersten Seite."],
 ["behoben", "🧹", "Kein Esslöffel Zucker mehr", "Aus Rezepten und dem Wochenplan kommen keine Küchenmaße mehr in den Einkaufswagen."]
]],
["1.0.0","01.01.2027",[
 ["neu", "🦊", "Das Kochbuch ist da", "Rezepte mit Filtern und Favoriten, Wochenplan, Einkaufsliste mit Anzahl und Fotos, Timer und Datensicherung."]
]]
];
