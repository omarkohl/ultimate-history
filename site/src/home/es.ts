import { REPOSITORY } from "../links";
import type { HomeText } from "./en";

export const es: HomeText = {
  title: "Ultimate History: aprende historia a través de sus conexiones",
  description: (n) =>
    `Un mazo gratuito de Anki con ${String(n.persons)} personas, ${String(n.events)} acontecimientos y ${String(n.periods)} épocas, y las relaciones entre ellos.`,
  nav: { main: "Principal", language: "Idioma", guide: "Guía", app: "App" },
  heading: "Aprende historia a través de sus conexiones",
  intro: (n) =>
    `Ultimate History es un mazo gratuito de Anki con ${String(n.persons)} personas, ${String(n.events)} acontecimientos y ${String(n.periods)} épocas. Más de ${n.links} relaciones explican, con una frase cada una, qué tienen que ver entre sí.`,
  getDeck: "Conseguir el mazo",
  deck: "/es/docs/install/",
  explore: "Explorar la cronología",
  chart: {
    life: "una vida en el mazo",
    event: "un acontecimiento",
    story: "las personas de la historia de abajo",
  },
  story: {
    heading: "De una clase de música a una guerra mundial en seis pasos",
    first:
      "Una fecha sola se olvida fácilmente. Se queda cuando sabes quién enseñó a quién, quién luchó contra quién y qué pasó después.",
    second:
      "Cada frase de aquí está en una tarjeta del mazo. Sigue un nombre para continuar desde ahí en la app.",
  },
  cards: {
    heading: "Qué preguntan las tarjetas",
    text: "Nombres, caras, fechas y las relaciones entre ellos. La respuesta siempre muestra más de lo necesario, para que veas el contexto cada vez.",
    showQuestion: "Mostrar la pregunta",
    showAnswer: "Mostrar la respuesta",
    person: {
      title: "¿Quién es?",
      question: "Tarjeta de Anki con un retrato y un signo de interrogación",
      answer:
        "La respuesta: Abraham Lincoln, por qué es conocido, sus fechas y personas relacionadas",
    },
    related: {
      title: "Nombra un acontecimiento relacionado",
      question:
        "Tarjeta de Anki que pide un acontecimiento relacionado con Charles Dickens",
      answer:
        "La respuesta: una lista de acontecimientos relacionados que empieza con la Gran Exposición, cada uno con un motivo",
    },
    question: {
      title: "¿Para qué sirvió?",
      question:
        "Tarjeta de Anki: ¿Cuál fue el objetivo principal del Congreso de Viena?",
      answer:
        "La respuesta: restaurar la estabilidad política en Europa tras las guerras napoleónicas",
    },
  },
  app: {
    heading: "Todo en una sola cronología",
    text: "La app web muestra el mazo completo. Selecciona a Beethoven y verás a su maestro, a sus contemporáneos y las guerras que vivió. No necesitas ni cuenta ni Anki.",
    open: "Abrir la app",
    timeline:
      "Cronología de la app: Beethoven está seleccionado, con líneas hacia Bach, Haydn, Goethe, Schubert y Napoleón",
    phone:
      "La app en un móvil: la nota sobre Beethoven con su retrato, sus fechas y por qué es conocido",
  },
  start: {
    heading: "Empieza hoy",
    text: "Anki te muestra cada tarjeta otra vez justo antes de que la olvides. Es gratis para Windows, macOS, Linux y Android. La app para iPhone es de pago.",
    steps: [
      {
        heading: "Instala Anki",
        textHtml:
          'Descárgalo de <a href="https://apps.ankiweb.net/">apps.ankiweb.net</a>.',
      },
      {
        heading: "Añade el mazo",
        textHtml:
          'La guía explica <a href="/es/docs/install/">cómo instalar el mazo en español</a>. ¿Ya tienes una versión anterior? Lee primero <a href="/es/docs/update/">cómo actualizarlo</a>.',
      },
      {
        heading: "Elige un lugar y un siglo",
        textHtml:
          'Con las etiquetas empiezas por la parte que te interesa. Los <a href="/es/docs/study/">consejos de estudio</a> explican cómo, y qué ajustes ayudan.',
      },
    ],
  },
  footer: {
    helpHtml:
      'Ultimate History es de código abierto. <a href="/es/docs/corrections/">Informa de un error</a> o <a href="/es/docs/contribute/">ayuda a mejorar el mazo</a>.',
    licenseHtml: `Texto: <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.es">CC BY-SA 4.0</a>. Código: <a href="${REPOSITORY}/blob/main/LICENSE-CODE">MIT</a>.`,
    pictures: "Imágenes de esta página",
  },
};
