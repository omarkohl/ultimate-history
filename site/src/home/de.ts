import { REPOSITORY } from "../links";
import type { HomeText } from "./en";

export const de: HomeText = {
  title: "Ultimate History: Geschichte in Zusammenhängen lernen",
  description: (n) =>
    `Ein kostenloses Anki-Deck mit ${String(n.persons)} Personen, ${String(n.events)} Ereignissen und ${String(n.periods)} Epochen und den Verbindungen zwischen ihnen.`,
  nav: {
    main: "Hauptmenü",
    language: "Sprache",
    guide: "Anleitung",
    app: "App",
  },
  heading: "Lerne Geschichte in Zusammenhängen",
  intro: (n) =>
    `Ultimate History ist ein kostenloses Anki-Deck mit ${String(n.persons)} Personen, ${String(n.events)} Ereignissen und ${String(n.periods)} Epochen. Mehr als ${n.links} Verbindungen sagen in je einem Satz, was sie miteinander zu tun haben.`,
  getDeck: "Deck holen",
  deck: "/de/docs/install/",
  explore: "Zeitleiste ansehen",
  chart: {
    life: "ein Leben im Deck",
    event: "ein Ereignis",
    story: "die Personen in der Geschichte unten",
  },
  story: {
    heading: "Vom Musikunterricht zum Weltkrieg in sechs Schritten",
    first:
      "Ein Datum allein vergisst man leicht. Es bleibt, wenn du weißt, wer wen unterrichtet hat, wer gegen wen gekämpft hat und was daraus wurde.",
    second:
      "Jeder Satz hier steht auf einer Karte des Decks. Folge einem Namen, um von dort aus in der App weiterzugehen.",
  },
  cards: {
    heading: "Was die Karten fragen",
    text: "Namen, Gesichter, Daten und die Verbindungen dazwischen. Die Antwort zeigt immer mehr, als du brauchst, damit du jedes Mal den Zusammenhang siehst.",
    showQuestion: "Frage zeigen",
    showAnswer: "Antwort zeigen",
    person: {
      title: "Wer ist das?",
      question: "Anki-Karte mit einem Porträt und einem Fragezeichen",
      answer:
        "Die Antwort: Abraham Lincoln, wofür er bekannt ist, seine Lebensdaten und Personen dazu",
    },
    related: {
      title: "Nenne ein Ereignis dazu",
      question:
        "Anki-Karte, die nach einem Ereignis mit Bezug zu Charles Dickens fragt",
      answer:
        "Die Antwort: eine Liste von Ereignissen, die mit der Great Exhibition beginnt, jeweils mit einem Grund",
    },
    question: {
      title: "Wozu war das gut?",
      question: "Anki-Karte: Was war das Hauptziel des Wiener Kongresses?",
      answer:
        "Die Antwort: nach den Napoleonischen Kriegen die politische Stabilität in Europa wiederherzustellen",
    },
  },
  app: {
    heading: "Alles auf einer Zeitleiste",
    text: "Die Web-App zeigt das ganze Deck. Wähle Beethoven aus, und du siehst seinen Lehrer, seine Zeitgenossen und die Kriege, die er erlebt hat. Du brauchst weder ein Konto noch Anki.",
    open: "App öffnen",
    timeline:
      "Zeitleiste der App: Beethoven ist ausgewählt, mit Linien zu Bach, Haydn, Goethe, Schubert und Napoleon",
    phone:
      "Die App auf einem Handy: die Notiz zu Beethoven mit Porträt, Lebensdaten und wofür er bekannt ist",
  },
  start: {
    heading: "Fang heute an",
    text: "Anki zeigt dir jede Karte wieder, kurz bevor du sie vergisst. Es ist kostenlos für Windows, macOS, Linux und Android. Die App für das iPhone kostet Geld.",
    steps: [
      {
        heading: "Anki installieren",
        textHtml:
          'Du bekommst es auf <a href="https://apps.ankiweb.net/">apps.ankiweb.net</a>.',
      },
      {
        heading: "Deck hinzufügen",
        textHtml:
          'Die Anleitung zeigt, <a href="/de/docs/install/">wie du das deutsche Deck installierst</a>. Hast du schon eine ältere Version? Lies zuerst, <a href="/de/docs/update/">wie du sie aktualisierst</a>.',
      },
      {
        heading: "Einen Ort und ein Jahrhundert wählen",
        textHtml:
          'Mit Tags beginnst du mit dem Teil, der dich interessiert. Die <a href="/de/docs/study/">Lerntipps</a> sagen, wie das geht und welche Einstellungen helfen.',
      },
    ],
  },
  footer: {
    helpHtml:
      'Ultimate History ist Open Source. <a href="/de/docs/corrections/">Melde einen Fehler</a> oder <a href="/de/docs/contribute/">hilf mit, das Deck zu verbessern</a>.',
    licenseHtml: `Text: <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.de">CC BY-SA 4.0</a>. Code: <a href="${REPOSITORY}/blob/main/LICENSE-CODE">MIT</a>.`,
    pictures: "Bilder auf dieser Seite",
  },
};
