import { REPOSITORY } from "../links";
import type { HomeText } from "./en";

export const pt: HomeText = {
  title: "Ultimate History: aprende história através das suas ligações",
  description: (n) =>
    `Um baralho gratuito do Anki com ${String(n.persons)} pessoas, ${String(n.events)} acontecimentos e ${String(n.periods)} épocas, e as relações entre eles.`,
  nav: { main: "Principal", language: "Idioma", guide: "Guia", app: "App" },
  heading: "Aprende história através das suas ligações",
  intro: (n) =>
    `O Ultimate History é um baralho gratuito do Anki com ${String(n.persons)} pessoas, ${String(n.events)} acontecimentos e ${String(n.periods)} épocas. Mais de ${n.links} relações explicam, com uma frase cada uma, o que têm a ver entre si.`,
  getDeck: "Obter o baralho",
  deck: "/pt/docs/install/",
  explore: "Explorar a cronologia",
  chart: {
    life: "uma vida no baralho",
    event: "um acontecimento",
    story: "as pessoas da história abaixo",
  },
  story: {
    heading: "De uma aula de música a uma guerra mundial em seis passos",
    first:
      "Uma data sozinha esquece-se facilmente. Fica na memória quando sabes quem ensinou quem, quem lutou contra quem e o que aconteceu depois.",
    second:
      "Cada frase daqui está numa ficha do baralho. Segue um nome para continuares a partir daí na app.",
  },
  cards: {
    heading: "O que as fichas perguntam",
    text: "Nomes, rostos, datas e as relações entre eles. A resposta mostra sempre mais do que o necessário, para veres o contexto de cada vez.",
    showQuestion: "Mostrar a pergunta",
    showAnswer: "Mostrar a resposta",
    person: {
      title: "Quem é?",
      question: "Ficha do Anki com um retrato e um ponto de interrogação",
      answer:
        "A resposta: Abraham Lincoln, por que é conhecido, as suas datas e pessoas relacionadas",
    },
    related: {
      title: "Diz um acontecimento relacionado",
      question:
        "Ficha do Anki que pede um acontecimento relacionado com Charles Dickens",
      answer:
        "A resposta: uma lista de acontecimentos relacionados que começa com a Grande Exposição, cada um com um motivo",
    },
    question: {
      title: "Para que serviu?",
      question:
        "Ficha do Anki: Qual era o objetivo principal do Congresso de Viena?",
      answer:
        "A resposta: restabelecer a estabilidade política na Europa após as Guerras Napoleónicas",
    },
  },
  app: {
    heading: "Tudo numa só cronologia",
    text: "A app web mostra o baralho completo. Seleciona Beethoven e vês o seu professor, os seus contemporâneos e as guerras que viveu. Não precisas de conta nem do Anki.",
    open: "Abrir a app",
    timeline:
      "Cronologia da app: Beethoven está selecionado, com linhas para Bach, Haydn, Goethe, Schubert e Napoleão",
    phone:
      "A app num telemóvel: a nota sobre Beethoven com o seu retrato, as suas datas e por que é conhecido",
  },
  start: {
    heading: "Começa hoje",
    text: "O Anki mostra-te cada ficha outra vez mesmo antes de a esqueceres. É gratuito para Windows, macOS, Linux e Android. A app para iPhone é paga.",
    steps: [
      {
        heading: "Instala o Anki",
        textHtml:
          'Descarrega-o de <a href="https://apps.ankiweb.net/">apps.ankiweb.net</a>.',
      },
      {
        heading: "Adiciona o baralho",
        textHtml:
          'O guia explica <a href="/pt/docs/install/">como instalar o baralho em português</a>. Já tens uma versão anterior? Lê primeiro <a href="/pt/docs/update/">como a atualizar</a>.',
      },
      {
        heading: "Escolhe um lugar e um século",
        textHtml:
          'Com as etiquetas começas pela parte que te interessa. Os <a href="/pt/docs/study/">conselhos de estudo</a> explicam como, e que opções ajudam.',
      },
    ],
  },
  footer: {
    helpHtml:
      'O Ultimate History é de código aberto. <a href="/pt/docs/corrections/">Comunica um erro</a> ou <a href="/pt/docs/contribute/">ajuda a melhorar o baralho</a>.',
    licenseHtml: `Texto: <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.pt">CC BY-SA 4.0</a>. Código: <a href="${REPOSITORY}/blob/main/LICENSE-CODE">MIT</a>.`,
    pictures: "Imagens desta página",
  },
};
