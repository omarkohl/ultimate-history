import type { Messages } from "./en";

const n = String;
const num = (count: number, one: string, more: string) =>
  `${n(count)} ${count === 1 ? one : more}`;

export const de: Messages = {
  locale: "de",
  save: "Speichern",
  cancel: "Abbrechen",
  close: "Schließen",
  open: "Öffnen",
  edit: "Bearbeiten",
  remove: "Entfernen",
  delete: "Löschen",
  add: "Hinzufügen",
  description: "Beschreibung",
  noDescription: "(keine Beschreibung)",
  loading: "Wird geladen …",
  retry: "Erneut versuchen",
  selectNote: "Wähle eine Notiz aus.",
  picture: "Bild",
  relations: "Beziehungen",
  tags: "Schlagwörter",
  timeline: "Zeitleiste",
  list: "Liste",
  graph: "Graph",
  note: "Notiz",
  about: "Über",
  privacy: "Datenschutz",
  reportMistake: "Fehler melden",
  previewCards: "Anki-Karten ansehen",
  oneWayHeading: "Einseitig von anderen Notizen",
  important: "Wichtig: auf der Anki-Karte",

  types: {
    person: "Personen",
    event: "Ereignisse",
    qa: "Fragen",
    cloze: "Lückentexte",
    period: "Epochen",
  },
  type: {
    person: "Person",
    event: "Ereignis",
    qa: "Frage",
    cloze: "Lückentext",
    period: "Epoche",
  },
  newNote: {
    person: "Neue Person",
    event: "Neues Ereignis",
    qa: "Neue Frage",
    cloze: "Neuer Lückentext",
    period: "Neue Epoche",
  },
  aboutNote: (title) => `Zu ${title}`,
  typeOfNew: "Typ der neuen Notiz",
  create: "Anlegen",

  fields: {
    name: "Name",
    known_for: "Bekannt für",
    summary: "Zusammenfassung",
    question: "Frage",
    answer: "Antwort",
    text: "Text",
    notes: "Anmerkungen",
    date_start: "Beginn",
    date_end: "Ende",
    birth: "Geburt",
    death: "Tod",
    source_license: "Quelle & Lizenz",
    picture_alt: "Bildbeschreibung",
    picture: "Bild",
    tags: "Schlagwörter",
    relations: "Beziehungen",
  },
  altHint:
    "Was das Bild zeigt, für Menschen, die es nicht sehen können (Alternativtext)",
  dateHint:
    "1815, Juni 1815, 18. Juni 1815 oder 44 v. Chr.; ca. vor einer Schätzung: ca. Juni 1815",
  empty: "(leer)",
  editField: (label) => `${label} bearbeiten`,
  commentOn: (label) => `Kommentar zu ${label}`,
  notSaved: (label, reason) => `${label} wurde nicht gespeichert: ${reason}`,

  app: {
    toMain: "Zur Startseite",
    backTo: "Zurück zur ",
    view: "Ansicht",
    switchView: "Ansicht wechseln (v)",
    revision: (revision) => `Revision ${n(revision)}`,
    menu: "Menü",
    undo: "Letzte Änderung rückgängig machen",
    nothingToUndo: "Nichts rückgängig zu machen",
    undone: "Rückgängig gemacht",
    undoRefused: (reason) => `Rückgängig nicht möglich: ${reason}`,
    syncDone: "Sync fertig: keine Validierungsfehler",
    notes: (count) => num(count, "Notiz", "Notizen"),
    detail: "Details",
    newButton: "+ Neu",
    newTitle: "Neue Notiz (n)",
    resizeList: "Breite der Liste ändern",
    resizeGraph: "Breite des Graphen ändern",
    resizeHint: "Ziehen ändert die Breite, Doppelklick setzt sie zurück",
    notesLabel: "Notizen",
    signIn: "Zum Bearbeiten mit GitHub anmelden",
    signOut: "Abmelden",
    readOnly: "(nur lesen)",
    showList: "Liste zeigen",
    hideList: "Liste ausblenden",
    showGraph: "Graph zeigen",
    hideGraph: "Graph ausblenden",
    showHeader: "Kopfbereich zeigen",
    hideHeader: "Kopfbereich ausblenden",
    lost: "Verbindung zum Server verloren; neuer Versuch läuft.",
    loadFailed: (reason) => `Daten konnten nicht geladen werden: ${reason}`,
  },

  language: {
    title: "Sprache",
    missingNote:
      "Texte ohne Übersetzung bleiben in ihrer ursprünglichen Sprache.",
  },

  palette: {
    title: "Befehlspalette",
    search: "Notizen und Aktionen suchen",
    placeholder: "Zu einer Notiz springen oder eine Aktion ausführen",
    action: "Aktion",
    help: "Tastenkürzel zeigen",
    timeline: "Zwischen Zeitleiste und Liste wechseln (v)",
    sync: "Mit Anki synchronisieren (Strg+S)",
    onlyType: (type) => `Nur ${type} zeigen oder wieder alle`,
  },

  keys: {
    title: "Tastenkürzel",
    palette: "Zu einer Notiz springen oder eine Aktion ausführen",
    filter: "Suchen und filtern",
    next: "Nächste in der Liste",
    prev: "Vorherige in der Liste",
    types:
      "Nur einen Typ zeigen oder wieder alle (Person, Ereignis, Frage, Lückentext, Epoche)",
    edit: "Ausgewähltes Feld bearbeiten",
    save: "Speichern",
    cancel: "Abbrechen",
    addRelation: "Beziehung hinzufügen",
    graph: "Zum Graphen",
    newNote: "Neue Notiz",
    toggleAnki: "Ausgewählte Beziehung als wichtig markieren",
    undo: "Letzte Änderung rückgängig machen",
    timeline: "Zwischen Zeitleiste und Liste wechseln",
    toggleList: "Liste zeigen oder ausblenden",
    toggleGraph: "Graph zeigen oder ausblenden",
    sync: "Sync",
    help: "Diese Hilfe zeigen",
  },

  sync: {
    sync: "Sync",
    syncing: "Sync läuft …",
    dataErrors: "Fertig, aber die Daten haben Fehler:",
    more: (count) => `und ${n(count)} weitere (GET /api/validate zeigt alle)`,
    invalid: (count) =>
      `Die Datendateien sind ungültig (${n(count)} Fehler); Schreiben ist gesperrt`,
    allPublished:
      "Alle veröffentlichten Änderungen sind im Branch für das Review",
    onTheWay: (count) =>
      `Veröffentlicht; ${num(count, "Änderung ist", "Änderungen sind")} auf dem Weg in den Branch für das Review`,
    mergeFailed:
      "Die neueste Version von main konnte nicht übernommen werden: siehe Server-Log",
    never: "Noch kein Sync",
    noErrors: "keine Validierungsfehler",
    errors: (count) => `${n(count)} Validierungsfehler`,
    last: (time, result) => `Letzter Sync ${time}: ${result}`,
    statusFailed: (reason) =>
      `Der Status konnte nicht gelesen werden: ${reason}`,
    failed: (reason) => `Sync fehlgeschlagen: ${reason}`,
  },

  aboutPage: {
    title: "Über Ultimate History",
    intro:
      "Geschichte merkt man sich leichter, wenn man die Zusammenhänge kennt. Diese Seite zeigt Personen, Ereignisse und Epochen und sagt in einem Satz, was sie miteinander verbindet. Startseite des Projekts: <home>ultimatehistory.org</home>.",
    look: "Umschauen",
    lookText:
      "Die <b>Zeitleiste</b> zeigt, wer wann lebte und was geschah. Wähle einen Balken aus, um seine Beziehungen zu sehen. Die <b>Liste</b> hat den ganzen Text jeder Notiz, mit einem Graphen ihrer Nachbarn. Mit dem Filter oben siehst du nur eine Region, ein Jahrhundert oder ein Thema.",
    learn: "Lernen",
    learnText:
      "All das gibt es auch als kostenlosen Stapel für <anki>Anki</anki>, ein Karteikartenprogramm, das dir jede Karte wieder zeigt, kurz bevor du sie vergisst. <deck>Zum Stapel</deck>.",
    mistake: "Einen Fehler gefunden?",
    tellUs:
      "<tell>Schreib uns</tell>, ohne Konto, oder melde dich mit GitHub an und schlage eine Korrektur vor. ",
    openSource:
      "Das Projekt ist quelloffen: Du kannst den Fehler auch <issues>auf GitHub melden</issues> oder <help>beim Verbessern der Inhalte helfen</help>.",
    rights:
      "Quellcode und Daten auf <code>GitHub</code>. Text: <license>CC BY-SA 4.0</license>. Bilder: siehe „Quelle & Lizenz“ der jeweiligen Notiz.",
    version: (version) => `Version ${version}`,
    development: "Entwicklungsversion",
  },

  privacyPage: {
    responsible: "Verantwortlich für diese Seite:",
    read: "Wenn du liest",
    readText:
      "Du brauchst kein Konto. Es gibt keine Cookies für Leser, keine Statistik und keine Inhalte von anderen Servern. Die Aufteilung der Seite, die Sprache und der Kontakt, den du in einer Nachricht angibst, werden in deinem Browser gespeichert. Dein Browser sendet seine IP-Adresse, weil der Server sie für die Antwort braucht. Die App speichert sie nicht.",
    feedback: "Wenn du Feedback sendest",
    feedbackText:
      "Der Server speichert deinen Text, die Uhrzeit, die Notiz, um die es geht, und deinen Kontakt, falls du einen angibst. Der Kontakt ist freiwillig; die Redaktion nutzt ihn nur, um dir zu antworten. Der Server speichert deine IP-Adresse nicht dauerhaft. Sie bleibt etwa eine Minute im Arbeitsspeicher, damit niemand viele Nachrichten auf einmal senden kann. Nur die Redaktion dieser Seite liest deine Nachricht. Sie löscht sie, wenn sie erledigt ist, spätestens nach 12 Monaten.",
    feedbackMail:
      "Sie bekommt sie auch per E-Mail und löscht diese Kopie zur gleichen Zeit.",
    backups:
      "In Backups kann sie 30 Tage länger bleiben. Bitte schreibe keine personenbezogenen Daten, die nicht nötig sind.",
    signIn: "Wenn du dich anmeldest, um etwas vorzuschlagen oder zu bearbeiten",
    signInText:
      "Du meldest dich mit GitHub an. Dein GitHub-Name und deine GitHub-Nummer stehen 30 Tage lang, oder bis du dich abmeldest, in einem Cookie in deinem Browser. Deine Änderungen stehen mit deinem GitHub-Namen und deiner GitHub-Nummer in einem Entwurf auf dem Server, bis sie veröffentlicht, abgelehnt oder verworfen werden. Die Redaktion liest einen Entwurf erst, nachdem du ihn zur Prüfung gesendet hast.",
    signInMail:
      "Sie bekommt dann eine E-Mail mit deinem GitHub-Namen und deiner Nachricht.",
    drafts:
      "Ein Entwurf, den du 12 Monate lang nicht anfasst, wird gelöscht. Veröffentlichte Änderungen sind mit deinem GitHub-Namen öffentlich im Verlauf des Projekts auf GitHub. Sie bleiben dort.",
    why: "Warum, und deine Rechte",
    whyText:
      "Der Grund ist das berechtigte Interesse, diese Seite zu betreiben und ihre Fehler zu korrigieren (Art. 6 Abs. 1 lit. f DSGVO). Du kannst fragen, was über dich gespeichert ist, es berichtigen oder löschen lassen und der Nutzung widersprechen: Schreibe an die Adresse oben. Du kannst dich auch bei einer Datenschutzbehörde beschweren.",
  },

  cards: {
    title: (note) => `Anki-Karten zu ${note}`,
    failed: "Die Karten können nicht geladen werden.",
    none: "Anki macht aus dieser Notiz keine Karte.",
    count: (at, of) => `Karte ${n(at)} von ${n(of)}:`,
    question: "Frage",
    answer: "Antwort",
    card: "Karte",
    back: "‹ Zurück",
    backTitle: "Vorherige Seite (←)",
    nextTitle: "Nächste Seite (→)",
    showAnswer: "Antwort zeigen",
    next: "Nächste Karte ›",
  },

  changes: {
    newPicture: "Neues Bild",
    meantime: "Inzwischen veröffentlicht:",
    relationTo: (title) => `Beziehung zu ${title}`,
    deleted: "Gelöschte Notiz",
    created: "Neue Notiz",
  },

  confirmDelete: {
    title: "Löschen bestätigen",
    text: (title) => `„${title}“ löschen?`,
    incoming: (count) =>
      ` ${num(count, "Beziehung", "Beziehungen")} von anderen Notizen dorthin ${count === 1 ? "wird" : "werden"} auch gelöscht.`,
    deleteNote: "Notiz löschen",
  },

  draft: {
    bar: "Deine Änderungen",
    decided: "Die Redaktion hat deine Änderungen angesehen.",
    unsent: (count) =>
      `Du hast ${num(count, "Änderung, die nur du sehen kannst", "Änderungen, die nur du sehen kannst")}.`,
    seeDecision: "Entscheidung ansehen",
    reviewAndSend: "Prüfen und senden",
    draft: "Entwurf",
    inReview: "in Prüfung",
    reviewed: "geprüft",
    buttonTitle: "Deine Änderungen, die nicht veröffentlicht sind",
    title: "Dein Entwurf",
    keepMine: "Meine behalten",
    discard: "Verwerfen",
    discardMine: "Meine verwerfen",
    decision: "Entscheidung der Redaktion",
    outcome: (accepted, rejected) =>
      `<b>Geprüft:</b> ${n(accepted)} veröffentlicht, ${n(rejected)} nicht angenommen. Danke!`,
    ok: "OK",
    published: "Veröffentlicht. Alle können deine Änderungen jetzt sehen.",
    noneEditor:
      "Es gibt keine Änderungen. Was du bearbeitest, wird hier gespeichert, und nur du kannst es sehen, bis du es veröffentlichst.",
    noneGuest:
      "Es gibt keine Änderungen. Was du bearbeitest, wird hier gespeichert, und nur du kannst es sehen, bis du es an die Redaktion sendest.",
    sent: "Die Redaktion hat jetzt deine Änderungen. Ihre Entscheidung siehst du hier. Um weiter zu bearbeiten, nimm den Entwurf zurück.",
    onlyYou: "Nur du kannst diese Änderungen sehen.",
    conflicts:
      "Jemand anderes hat dasselbe geändert. Entscheide zuerst jeden Konflikt.",
    why: "Was hast du geändert, und warum?",
    optional: "(freiwillig)",
    source: "Eine Quelle hilft der Redaktion.",
    takeBack: "Zurücknehmen",
    publish: "Veröffentlichen",
    send: "Zur Prüfung senden",
  },

  feedback: {
    title: "Feedback senden",
    thanks: "Danke! Jemand aus der Redaktion wird deine Nachricht lesen.",
    about: "Zu",
    whole: "Die ganze Notiz",
    message: "Deine Nachricht",
    wrong: (title) =>
      `Was ist falsch oder fehlt in „${title}“? Eine Quelle hilft.`,
    contact: "Wie können wir dich erreichen? (freiwillig)",
    contactHint: "E-Mail-Adresse oder GitHub-Name",
    only: "Das sieht nur die Redaktion. Dein Browser merkt sich den Kontakt für deine nächste Nachricht.",
    send: "Senden",
    noAnswer: "Der Server antwortet nicht. Versuche es später noch einmal.",
  },

  inbox: {
    filter: "Nachrichten filtern",
    note: "Notiz",
    allNotes: "Alle Notizen",
    search: "Nachrichten durchsuchen",
    selectAll: "Alle auswählen",
    select: "Diese Nachricht auswählen",
    selectHint: "Umschalt + Klick wählt einen Bereich aus.",
    noMatch: "Keine Nachricht passt.",
    deleteSelected: (count) => `Ausgewählte löschen (${n(count)})`,
    confirm: (count) =>
      count === 1
        ? "Diese Nachricht löschen? Das lässt sich nicht rückgängig machen."
        : `${n(count)} Nachrichten löschen? Das lässt sich nicht rückgängig machen.`,
    button: "Feedback",
    title: "Feedback und Vorschläge",
    none: "Nichts ist offen.",
    open: "Offene Nachrichten",
    contact: "Kontakt:",
    done: "Erledigt",
    doneTitle: "Löscht diese Nachricht",
    suggestionOf: (login) => `Vorschlag von ${login}`,
    suggestion: "<b>Vorschlag</b> von",
    accept: "Annehmen",
    reject: "Ablehnen",
    answerTo: (login) => `Antwort an ${login} (freiwillig)`,
    decideMore: (count) => `Noch ${n(count)} entscheiden`,
    decide: (yes, no) => `${n(yes)} veröffentlichen, ${n(no)} ablehnen`,
  },

  editor: {
    simpleHint:
      "*kursiv*, **fett**, [Linktext](https://…), Zeilen mit - oder 1. für eine Liste",
    editAs: "Bearbeiten als",
    text: "Text",
    asText: "Als einfachen Text mit Zeilenumbrüchen bearbeiten",
    onlyHtml: "Dieses HTML hat Teile, die nur der HTML-Editor behält",
    asHtml: "Das HTML selbst bearbeiten",
    newCloze: "Neue Lücke",
    newClozeTitle:
      "Den ausgewählten Teil auf einer neuen Karte verdecken (Strg+Umschalt+C)",
    sameCloze: "Gleiche Lücke",
    sameClozeTitle:
      "Den ausgewählten Teil auf derselben Karte wie den letzten verdecken (Strg+Umschalt+Alt+C)",
    clozeHint:
      "Wähle einen Teil aus, dann klicke. Mit Hinweis: {{c1::Rom::eine Stadt}}",
    preview: "Vorschau",
  },

  cloze: {
    needsNumber: (part) => `${part} braucht eine Nummer: {{c1::Antwort}}`,
    needsColons: (part) =>
      `${part} braucht zwei Doppelpunkte nach der Nummer: {{c1::Antwort}}`,
    isEmpty: (part) =>
      `${part} ist leer: Schreibe die Antwort hinter die zwei Doppelpunkte`,
    nested:
      "Eine Lücke kann nicht in einer anderen stehen: Schließe die erste mit }}",
    notClosed: "Eine Lücke ist nicht mit }} geschlossen",
    notOpened: "Vor einem }} fehlt das {{",
    none: "Verdecke mindestens einen Teil: Wähle ihn aus und klicke „Neue Lücke“",
  },

  pictures: {
    none: "Kein Bild.",
    drop: "Kein Bild. Ziehe ein Bild hierher, wähle eine Datei oder füge es mit Strg+V ein.",
    file: "Bilddatei",
    replace: "Bild ersetzen",
    choose: "Bild auswählen",
    remove: "Bild entfernen",
    uploading: "Wird hochgeladen …",
    needsSource: "Fülle „Quelle & Lizenz“ für dieses Bild aus.",
    format: "Nur Bilder im Format JPG oder PNG sind erlaubt.",
    tooLarge: "Das Bild ist größer als 10 MB.",
  },

  filter: {
    title: "Filter",
    noteTypes: "Typen von Notizen",
    onlyType: (type, key) =>
      `Nur ${type} zeigen; mehrere Typen sind möglich (${n(key)})`,
    of: (some, all) => `${n(some)} von ${n(all)}`,
    time: "Zeit",
    timeTitle: "Jahre oder eine Epoche wählen",
    tagsTitle: "Schlagwörter wählen",
    todo: "Zu tun",
    todoTitle: "Lücken in den Daten wählen",
    status: (shown, total) =>
      `Filter aktiv: ${n(shown)} von ${n(total)} sichtbar, ${n(total - shown)} ausgeblendet`,
    active: "Aktive Filter",
    remove: (label) => `Filter ${label} entfernen`,
    clear: "Aufheben",
    clearAll: "Filter aufheben",
    search: "Suchen und filtern",
    placeholder: "Name, Schlagwort, Epoche oder Jahre",
    placeholderKeys: "Name, Schlagwort, Epoche oder Jahre: 1789-1815 (/)",
    clearText: "Suchtext löschen",
    instead: "Stattdessen hiernach filtern",
    matching: "Passende Filter",
    type: "Typ",
    searchTags: "Schlagwörter suchen",
    tagsHint: "Zur Auswahl der Schlagwörter",
    tagsHint1:
      "Zwei Schlagwörter einer Gruppe: Notizen mit mindestens einem davon.",
    tagsHint2: "Schlagwörter verschiedener Gruppen: Notizen mit beiden.",
    noTag: "Kein Schlagwort passt.",
    from: "Von",
    to: "Bis",
    show: "Zeigen",
    yearExample: "500 v. Chr.",
    yearsHint: "Zu den Jahren",
    yearsHintText:
      "Schreibe 1815, 44 v. Chr. oder 7 Mio. v. Chr., oder wähle unten eine Epoche.",
    periods: "Epochen der Geschichte",
  },

  gaps: {
    "no-relations": "Keine Beziehungen",
    "missing-reverse": "Rückbeziehung fehlt",
    "free-slots": "Platz auf der Karte",
    "missing-english": "Englischer Text fehlt",
    "missing-translation": "Übersetzung fehlt",
    "old-translation": "Übersetzung veraltet",
  },
  gapHints: {
    "no-relations": "Notizen ohne jede Beziehung",
    "missing-reverse":
      "Eine andere Notiz hat eine Beziehung zu diesen Notizen, aber es gibt keine zurück, und sie ist nicht als einseitig markiert",
    "free-slots":
      "Eine Anki-Karte zeigt höchstens je 5 wichtige Personen, Ereignisse und Epochen. Diese Notizen haben freie Plätze und gespeicherte Beziehungen, die sie füllen könnten: Markiere diese mit einem Stern.",
    "missing-english":
      "Notizen mit einem Text, den es nur in einer anderen Sprache gibt. Das englische Deck zeigt ihn, bis ihn jemand übersetzt",
    "missing-translation":
      "Notizen mit einem Text ohne Übersetzung in die Sprache der Notizen",
    "old-translation": "Der englische Text wurde nach der Übersetzung geändert",
  },

  translation: {
    title: "Übersetzungen",
    missing: "nicht übersetzt",
    old: "englischer Text geändert",
    stillCorrect: "Stimmt noch",
    stillCorrectTitle: "Die Übersetzung passt auch zum neuen englischen Text",
    label: (field, language) => `${field} (${language})`,
  },

  tagEditor: {
    add: "Schlagwort hinzufügen",
    remove: (tag) => `Schlagwort ${tag} entfernen`,
    unknown: (tag) => `„${tag}“ ist kein unbenutztes Schlagwort aus der Liste`,
  },

  relation: {
    groups: {
      person: "Personen",
      event: "Ereignisse",
      period: "Epochen",
      card: "Fragen zu dieser Notiz",
    },
    incoming: (title) => `${title} mit Beziehung zu dieser Notiz`,
    about: "Zu den Beziehungen",
    aboutStar: (max) =>
      `Beziehungen mit ★ sind auf der Anki-Karte: höchstens je ${n(max)} Personen, Ereignisse und Epochen.`,
    aboutArrows:
      "→ führt von dieser Notiz zur anderen, ← ist die Beziehung zurück. Beide können verschiedene Texte haben.",
    room: "Wichtige; so viele haben auf der Anki-Karte Platz",
    hasRoom: (count) =>
      `Auf der Karte ist Platz: ${num(count, "weitere Beziehung kann", "weitere Beziehungen können")} wichtig sein.`,
    newQuestion: "Neue Frage zu dieser Notiz:",
    self: "Eine Notiz kann keine Beziehung zu sich selbst haben",
    already: (title) => `Zu „${title}“ gibt es schon eine Beziehung`,
    choose: "Wähle eine Person, ein Ereignis oder eine Epoche aus der Liste",
    notImportant: (max) =>
      `Hinzugefügt, aber nicht als wichtig: Die Karte hat schon ${n(max)} von diesem Typ.`,
    oneWay: "Einseitig",
    oneWayTitle: "Absichtlich einseitig: keine Rückbeziehung nötig",
    removeOneWay: (title) => `Markierung als einseitig entfernen: ${title}`,
    removeMark: "Diese Markierung entfernen",
    reverseLabel: {
      to: (title) => `Beschreibung der Rückbeziehung zu ${title}`,
      from: (title) => `Beschreibung der Rückbeziehung von ${title}`,
    },
    reverse: "Beschreibung der Rückbeziehung",
    createReverse: "Rückbeziehung anlegen",
    createLabel: {
      to: (title) => `Rückbeziehung zu ${title} anlegen`,
      from: (title) => `Rückbeziehung von ${title} anlegen`,
    },
    createTitle: {
      to: "Die Beziehung von dieser Notiz zurück zur anderen hinzufügen",
      from: "Die Beziehung von der anderen Notiz zurück zu dieser hinzufügen",
    },
    keepOneWay: "Einseitig lassen",
    keepLabel: (title) => `Einseitig lassen: ${title}`,
    keepTitle: "Keine Rückbeziehung nötig; nicht als fehlend anzeigen",
    descriptionOf: {
      to: (title) => `Beschreibung für ${title}`,
      from: (title) => `Beschreibung von ${title}`,
    },
    editDescription: {
      to: (title) => `Beschreibung für ${title} bearbeiten`,
      from: (title) => `Beschreibung von ${title} bearbeiten`,
    },
    important: (title) => `Wichtig: ${title}`,
    importantTitle:
      "Wichtige Beziehungen sind auf der Anki-Karte (höchstens 5 Personen, 5 Ereignisse und 5 Epochen)",
    removeOnly:
      "Die Beziehung → von dieser Notiz entfernen; die Beziehung ← bleibt",
    remove: "Diese Beziehung entfernen",
    removeLabel: (title) => `Beziehung zu ${title} entfernen`,
    add: "Beziehung hinzufügen",
    addTo: "Beziehung hinzufügen zu",
    alsoReverse: "Auch Rückbeziehung hinzufügen",
    noteGone: "Notiz nicht gefunden",
    relationGone: "Beziehung nicht gefunden",
  },

  graphView: {
    title: "Graph der Nachbarn",
    important: "wichtig",
    oneWay: "einseitig",
    oneWayTitle: (from, to) => `Einseitig: ${from} → ${to}`,
    way: (from, to) => `${from} zu ${to}`,
    noBack: "Einseitig: Es gibt keine Beziehung zurück.",
    none: "Noch keine Beziehungen.",
    about: "Zum Graphen",
    hint1:
      "Zeige auf eine Notiz oder tippe sie an, um ihre Beziehung zu lesen.",
    hint2: "★ ist eine wichtige Beziehung: Sie ist auf der Anki-Karte.",
    hint3: "Ein Pfeil in einem Kreis ist eine einseitige Beziehung.",
  },

  time: {
    allTime: "Alle Zeiten",
    linear: "Linear",
    linearTitle:
      "Jedes Jahr ist gleich breit, so lassen sich Längen vergleichen (l)",
    log: "Log",
    logTitle:
      "Alle Zeiten seit der Entstehung der Erde: Jede Zehnerpotenz an Jahren vor heute ist gleich breit. Längen lassen sich nicht nach Augenmaß vergleichen. (l)",
    ruler: "Skala",
    rulerLabel: "Skala:",
    about: "Zur Zeitleiste",
    about1:
      "<b>Linear:</b> Jedes Jahr ist gleich breit, so lassen sich Längen vergleichen. <b>Log:</b> Alte Zeiten sind zusammengedrückt, wie im Balken oben, so passen alle Zeiten auf den Bildschirm.",
    about2:
      "Klicke auf ein Jahr der Skala, um es in die Mitte zu holen. Ziehen verschiebt die Zeitleiste. Strg und Mausrad oder zwei Finger ändern den Zoom.",
    about3: "?2 an einer Notiz: Es gibt 2 Fragen dazu.",
    barAbout: "Zum Balken mit allen Zeiten",
    bar1: "<b>Alle Zeiten in einem Balken.</b> Jeder Schritt nach links geht 10-mal weiter zurück: vor 100 Jahren, 1.000, 10.000 und so weiter bis zur Entstehung der Erde. Jeder Schritt ist etwa gleich breit, daher bekommen die letzten Jahrhunderte viel mehr Platz als ihren wirklichen Anteil.",
    bar2: "Maßstabsgetreu wären bei einem 1 km langen Balken die letzten 5.000 Jahre etwa der letzte Millimeter.",
    bar3: "Das blaue Fenster zeigt die Jahre, die du unten siehst. Ziehe es, um dich in der Zeit zu bewegen, oder ziehe an seinen Rändern, um zu zoomen. Bei gleich vielen Jahren ist es in älteren Zeiten schmaler.",
    bar3Touch:
      "Das blaue Fenster zeigt die Jahre, die du unten siehst. Ziehe es, um dich in der Zeit zu bewegen. Bei gleich vielen Jahren ist es in älteren Zeiten schmaler.",
    bar4: "Die grauen Striche zeigen, wo die Notizen sind. Klicke neben einen, um zu seiner Notiz zu gehen.",
    questions: (count) => num(count, "Frage", "Fragen"),
    dot: {
      event: (count) => `${num(count, "Ereignis", "Ereignisse")}, hineinzoomen`,
      person: (count) => `${num(count, "Person", "Personen")}, hineinzoomen`,
    },
    more: (count) => `und ${n(count)} weitere: Klicken zoomt hinein`,
    shortYears: false,
    years: "Jahre",
    yearsTitle:
      "Klicken holt ein Jahr in die Mitte, Ziehen verschiebt die Zeitleiste",
    zoom: "Zoom",
    zoomOut: "Herauszoomen",
    zoomOutTitle: "Herauszoomen (-)",
    zoomIn: "Hineinzoomen",
    zoomInTitle: "Hineinzoomen (+, Strg+Mausrad)",
    fit: "Einpassen",
    fitPeriod: (period) => `${period} in das Fenster einpassen (0)`,
    fitAll: "Alle Zeiten zeigen (0)",
    fitHistory: "Die überlieferte Geschichte dieser Notizen zeigen (0)",
    axis: "Zeitachse",
    noMatch: "Keine Notiz passt zu den Filtern.",
    undated: (count) => `${n(count)} nicht gezeigt: kein Datum`,
    hiddenByFilters: "Durch die Filter ausgeblendet",
    atRelated: "Bei den verbundenen Notizen gezeigt",
    noDate: "Nicht auf der Zeitleiste: kein Datum",
    born: (date) => `geboren ${date}`,
    died: (date) => `gestorben ${date}`,
    until: (date) => `bis ${date}`,
    clear: "Auswahl aufheben (Esc)",
    next: "Zeitlich nächste Notiz",
    previous: "Zeitlich vorherige Notiz",
    nextTitle: "Zeitlich nächste Notiz (→)",
    previousTitle: "Zeitlich vorherige Notiz (←)",
    selected: "Ausgewählte Notiz",
    showMore: "Mehr zeigen über",
    showLess: "Weniger zeigen",
    questionsAbout: "Fragen zu dieser Notiz",
    related: (count) => `${n(count)} verbunden`,
    oneWay: (count) => `, ${n(count)} einseitig`,
    hidden: (count) => `, ${n(count)} durch die Filter ausgeblendet`,
    keep: "Klicke auf die Notiz, um sie hier zu behalten.",
    jump: "Hinspringen",
    jumpTitle: "Die Zeitleiste zu dieser Notiz bewegen",
    onlyPeriod: "Nur diese Epoche",
    onlyPeriodTitle: "Notizen nach den Jahren dieser Epoche filtern",
    openTitle: "Diese Notiz in der Liste öffnen (Enter oder Doppelklick)",
  },

  errors: {
    ambiguous_description:
      "Diese Beschreibung passt zu mehreren Notizen auf der Karte",
    ambiguous_name: "Dieser Name ist nicht eindeutig",
    bad_cloze: "Der Lückentext ist nicht richtig geschrieben",
    bad_html: "Dieses HTML ist nicht erlaubt",
    bad_picture_target: "Nur Personen, Ereignisse und Epochen haben ein Bild",
    bad_target_type:
      "Das Ziel einer Beziehung muss eine Person, ein Ereignis oder eine Epoche sein",
    bad_upload: "Nur Bilder im Format JPG oder PNG sind erlaubt",
    cloze_differs:
      "Die Nummern der Lücken müssen die gleichen sein wie im englischen Text",
    draft_conflict:
      "Jemand anderes hat dasselbe geändert; entscheide zuerst jeden Konflikt",
    draft_sent:
      "Dein Entwurf ist in Prüfung; nimm ihn zurück, um ihn zu ändern",
    draft_too_large: "Der Entwurf ist zu groß; sende ihn zuerst",
    duplicate_picture: "Dieses Bild gibt es schon bei einer anderen Notiz",
    duplicate_relation: "Diese Beziehung gibt es schon",
    duplicate_tag: "Dieses Schlagwort ist doppelt",
    duplicate_value: "Diesen Text gibt es schon bei einer anderen Notiz",
    empty_draft: "Es gibt keine Änderung",
    end_before_start: "Das Ende liegt vor dem Beginn",
    files_invalid: "Die Datendateien haben Fehler; Schreiben ist gesperrt",
    has_incoming_relations: "Andere Notizen haben Beziehungen zu dieser Notiz",
    has_reverse: "Diese Beziehung hat eine Rückbeziehung",
    internal_error: "Ein Fehler auf dem Server",
    invalid_date: "Das ist kein gültiges Datum",
    invalid_request: "Der Server versteht diese Anfrage nicht",
    media_conflict: "Eine Datei mit diesem Namen gibt es schon",
    missing_date: "Ein Datum fehlt",
    missing_name: "Der Name fehlt",
    missing_period_tag: "Es fehlt ein Schlagwort für die Epoche",
    missing_region_tag: "Es fehlt ein Schlagwort für die Region",
    missing_source: "Quelle und Lizenz des Bildes fehlen",
    needs_note:
      "Eine Änderung braucht eine Notiz, die fehlt; nimm auch die neue Notiz an",
    no_free_slot:
      "Auf der Anki-Karte ist kein Platz mehr: höchstens 5 wichtige Beziehungen je Typ",
    no_picture: "Die Notiz hat kein Bild",
    not_an_editor: "Melde dich an, um zu bearbeiten",
    not_found: "Nicht gefunden",
    self_relation: "Eine Notiz kann keine Beziehung zu sich selbst haben",
    sync_failed: "Der Sync ist fehlgeschlagen",
    too_large: "Die Datei ist zu groß",
    too_soon:
      "Bitte warte 10 Sekunden zwischen zwei Nachrichten und sende noch einmal",
    inbox_full:
      "Es sind zu viele Nachrichten offen; versuche es später noch einmal",
    too_many: "Zu viele auf einmal; versuche es später noch einmal",
    too_many_important: "Höchstens 5 wichtige Beziehungen je Typ",
    unknown_note: "Diese Notiz gibt es nicht mehr",
    unknown_relation: "Diese Beziehung gibt es nicht mehr",
    unknown_tag: "Dieses Schlagwort ist nicht in der Liste",
    unknown_upload: "Das hochgeladene Bild ist nicht mehr da",
    version_conflict: "Die Notiz wurde inzwischen geändert",
    whitespace: "Leerzeichen am Anfang oder Ende",
  },
};
