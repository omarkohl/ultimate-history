import { ANKIWEB, REPOSITORY } from "../links";

export interface Numbers {
  persons: number;
  events: number;
  periods: number;
  /** At least so many, as text in the form of the language. */
  links: string;
}

interface CardText {
  title: string;
  question: string;
  answer: string;
}

/** The names that end in `Html` have links. */
export interface HomeText {
  title: string;
  description: (n: Numbers) => string;
  nav: { main: string; language: string; guide: string; app: string };
  heading: string;
  intro: (n: Numbers) => string;
  getDeck: string;
  deck: string;
  explore: string;
  chart: { life: string; event: string; story: string };
  story: { heading: string; first: string; second: string };
  cards: {
    heading: string;
    text: string;
    showQuestion: string;
    showAnswer: string;
    person: CardText;
    related: CardText;
    question: CardText;
  };
  app: {
    heading: string;
    text: string;
    open: string;
    timeline: string;
    phone: string;
  };
  start: {
    heading: string;
    text: string;
    steps: { heading: string; textHtml: string }[];
  };
  footer: { helpHtml: string; licenseHtml: string; pictures: string };
}

const LICENSE = "https://creativecommons.org/licenses/by-sa/4.0/";
const CODE_LICENSE = `${REPOSITORY}/blob/main/LICENSE-CODE`;

export const en: HomeText = {
  title: "Ultimate History: learn history by its connections",
  description: (n) =>
    `A free Anki deck of ${String(n.persons)} people, ${String(n.events)} events and ${String(n.periods)} periods, and the links between them.`,
  nav: { main: "Main", language: "Language", guide: "Guide", app: "App" },
  heading: "Learn history by its connections",
  intro: (n) =>
    `Ultimate History is a free Anki deck of ${String(n.persons)} people, ${String(n.events)} events and ${String(n.periods)} periods. More than ${n.links} links say, in one sentence each, what they have to do with each other.`,
  getDeck: "Get the deck",
  deck: ANKIWEB,
  explore: "Explore the timeline",
  chart: {
    life: "a life in the deck",
    event: "an event",
    story: "the people in the story below",
  },
  story: {
    heading: "From a music lesson to a world war in six links",
    first:
      "A date alone is easy to forget. It stays when you know who taught whom, who fought whom, and what came of it.",
    second:
      "Each sentence here is on a card of the deck. Follow a name to go on from there in the app.",
  },
  cards: {
    heading: "What the cards ask",
    text: "Names, faces, dates, and the links between them. The answer always shows more than you need, so that you see the context each time.",
    showQuestion: "Show question",
    showAnswer: "Show answer",
    person: {
      title: "Who is this?",
      question: "Anki card with a portrait and a question mark",
      answer:
        "The answer: Abraham Lincoln, what he is known for, his dates and related people",
    },
    related: {
      title: "Name one related event",
      question: "Anki card that asks for one event related to Charles Dickens",
      answer:
        "The answer: a list of related events that starts with the Great Exhibition, each with a reason",
    },
    question: {
      title: "What was it for?",
      question: "Anki card: What was the main goal of the Congress of Vienna?",
      answer:
        "The answer: to restore political stability in Europe after the Napoleonic Wars",
    },
  },
  app: {
    heading: "See it all on one timeline",
    text: "The web app shows the whole deck. Select Beethoven and you see his teacher, his contemporaries and the wars he lived through. You need no account and no Anki.",
    open: "Open the app",
    timeline:
      "Timeline of the app: Beethoven is selected, with lines to Bach, Haydn, Goethe, Schubert and Napoleon",
    phone:
      "The app on a phone: the note about Beethoven with his portrait, dates and what he is known for",
  },
  start: {
    heading: "Start today",
    text: "Anki shows you each card again just before you forget it. It is free for Windows, macOS, Linux and Android. The iPhone app is paid.",
    steps: [
      {
        heading: "Install Anki",
        textHtml:
          'Get it from <a href="https://apps.ankiweb.net/">apps.ankiweb.net</a>.',
      },
      {
        heading: "Add the deck",
        textHtml: `Download it <a href="${ANKIWEB}">from AnkiWeb</a> and open the file. Do you have an older version? Read <a href="/docs/update/">how to update</a> first.`,
      },
      {
        heading: "Choose a place and a century",
        textHtml:
          'Tags let you begin with the part that interests you. The <a href="/docs/study/">study tips</a> say how, and which settings help.',
      },
    ],
  },
  footer: {
    helpHtml:
      'Ultimate History is open source. <a href="/docs/corrections/">Report a mistake</a> or <a href="/docs/contribute/">help to improve the deck</a>.',
    licenseHtml: `Text: <a href="${LICENSE}">CC BY-SA 4.0</a>. Code: <a href="${CODE_LICENSE}">MIT</a>.`,
    pictures: "Pictures on this page",
  },
};
