import type { Messages } from "./en";

const n = String;
const num = (count: number, one: string, more: string) =>
  `${n(count)} ${count === 1 ? one : more}`;

/** European Portuguese. */
export const pt: Messages = {
  locale: "pt-PT",
  save: "Guardar",
  cancel: "Cancelar",
  close: "Fechar",
  open: "Abrir",
  edit: "Editar",
  remove: "Retirar",
  delete: "Eliminar",
  add: "Adicionar",
  description: "Descrição",
  noDescription: "(sem descrição)",
  loading: "A carregar…",
  retry: "Tentar novamente",
  selectNote: "Seleciona uma nota.",
  picture: "Imagem",
  relations: "Relações",
  tags: "Etiquetas",
  timeline: "Cronologia",
  list: "Lista",
  graph: "Grafo",
  note: "Nota",
  about: "Acerca",
  privacy: "Privacidade",
  reportMistake: "Comunicar um erro",
  previewCards: "Ver as fichas do Anki",
  oneWayHeading: "Unilaterais a partir de outras notas",
  important: "Importante: na ficha do Anki",

  types: {
    person: "Pessoas",
    event: "Acontecimentos",
    qa: "Perguntas",
    cloze: "Lacunas",
    period: "Épocas",
  },
  type: {
    person: "pessoa",
    event: "acontecimento",
    qa: "pergunta",
    cloze: "texto com lacunas",
    period: "época",
  },
  newNote: {
    person: "Nova pessoa",
    event: "Novo acontecimento",
    qa: "Nova pergunta",
    cloze: "Novo texto com lacunas",
    period: "Nova época",
  },
  aboutNote: (title) => `Sobre ${title}`,
  typeOfNew: "Tipo da nova nota",
  create: "Criar",

  fields: {
    name: "Nome",
    known_for: "Conhecido por",
    summary: "Resumo",
    question: "Pergunta",
    answer: "Resposta",
    text: "Texto",
    notes: "Notas",
    date_start: "Início",
    date_end: "Fim",
    birth: "Nascimento",
    death: "Morte",
    source_license: "Fonte e licença",
    picture_alt: "Descrição da imagem",
    picture: "Imagem",
    tags: "Etiquetas",
    relations: "Relações",
  },
  altHint:
    "O que a imagem mostra, para quem não a pode ver (texto alternativo)",
  dateHint:
    "1815, junho de 1815, 18 de junho de 1815 ou 44 a. C.; c. antes de uma estimativa: c. junho de 1815",
  empty: "(vazio)",
  editField: (label) => `Editar ${label}`,
  commentOn: (label) => `Comentar ${label}`,
  notSaved: (label, reason) => `${label} não foi guardado: ${reason}`,

  app: {
    toMain: "Ir para a página principal",
    backTo: "Voltar à ",
    view: "Vista",
    switchView: "Mudar de vista (v)",
    revision: (revision) => `Revisão ${n(revision)}`,
    menu: "Menu",
    undo: "Anular a última alteração",
    nothingToUndo: "Não há nada para anular",
    undone: "Anulado",
    undoRefused: (reason) => `Não é possível anular: ${reason}`,
    syncDone: "Sincronizado: sem erros de validação",
    notes: (count) => num(count, "nota", "notas"),
    detail: "Detalhe",
    newButton: "+ Nova",
    newTitle: "Nova nota (n)",
    resizeList: "Mudar a largura da lista",
    resizeGraph: "Mudar a largura do grafo",
    resizeHint: "Arrasta para mudar a largura; duplo clique para a repor",
    notesLabel: "Notas",
    signIn: "Inicia sessão com o GitHub para editar",
    signOut: "Terminar sessão",
    readOnly: "(só de leitura)",
    showList: "Mostrar a lista",
    hideList: "Ocultar a lista",
    showGraph: "Mostrar o grafo",
    hideGraph: "Ocultar o grafo",
    showHeader: "Mostrar o cabeçalho",
    hideHeader: "Ocultar o cabeçalho",
    lost: "Perdeu-se a ligação ao servidor; a tentar novamente.",
    loadFailed: (reason) => `Não foi possível carregar os dados: ${reason}`,
  },

  language: {
    title: "Idioma",
    missingNote: "Os textos sem tradução ficam no idioma original.",
  },

  palette: {
    title: "Paleta de comandos",
    search: "Procurar notas e ações",
    placeholder: "Ir para uma nota ou executar uma ação",
    action: "ação",
    help: "Mostrar os atalhos de teclado",
    timeline: "Alternar entre a cronologia e a lista (v)",
    sync: "Sincronizar com o Anki (Ctrl+S)",
    onlyType: (type) => `Mostrar só ${type}, ou tudo de novo`,
  },

  keys: {
    title: "Atalhos de teclado",
    palette: "Ir para uma nota ou executar uma ação",
    filter: "Procurar e filtrar",
    next: "Seguinte na lista",
    prev: "Anterior na lista",
    types:
      "Mostrar só um tipo, ou tudo de novo (pessoa, acontecimento, pergunta, lacunas, época)",
    edit: "Editar o campo selecionado",
    save: "Guardar",
    cancel: "Cancelar",
    addRelation: "Adicionar relação",
    graph: "Ir para o grafo",
    newNote: "Nova nota",
    toggleAnki: "Marcar como importante a relação selecionada",
    undo: "Anular a última alteração",
    timeline: "Alternar entre a cronologia e a lista",
    toggleList: "Mostrar ou ocultar a lista",
    toggleGraph: "Mostrar ou ocultar o grafo",
    sync: "Sincronizar",
    help: "Mostrar esta ajuda",
  },

  sync: {
    sync: "Sincronizar",
    syncing: "A sincronizar…",
    dataErrors: "Concluído, mas os dados têm erros:",
    more: (count) => `e mais ${n(count)} (GET /api/validate mostra todos)`,
    invalid: (count) =>
      `Os ficheiros de dados não são válidos (${num(count, "erro", "erros")}); não é possível escrever`,
    allPublished: "Todas as alterações publicadas estão no ramo de revisão",
    onTheWay: (count) =>
      `Publicado; ${num(count, "alteração", "alterações")} a caminho do ramo de revisão`,
    mergeFailed:
      "Não foi possível integrar a última versão de main: consulta o registo do servidor",
    never: "Ainda sem sincronização",
    noErrors: "sem erros de validação",
    errors: (count) => num(count, "erro de validação", "erros de validação"),
    last: (time, result) => `Última sincronização ${time}: ${result}`,
    statusFailed: (reason) => `Não foi possível ler o estado: ${reason}`,
    failed: (reason) => `A sincronização falhou: ${reason}`,
  },

  aboutPage: {
    title: "Acerca do Ultimate History",
    intro:
      "A história é mais fácil de recordar quando se sabe como as coisas se ligam. Este site mostra pessoas, acontecimentos e épocas, e diz numa frase que relação existe entre eles. Página inicial do projeto: <home>ultimatehistory.org</home>.",
    look: "Explora",
    lookText:
      "A <b>Cronologia</b> mostra quem viveu quando e o que aconteceu. Seleciona uma barra para ver as suas relações. A <b>Lista</b> tem o texto completo de cada nota, com um grafo das suas vizinhas. Com o filtro em cima podes ver só uma região, um século ou um tema.",
    learn: "Aprende",
    learnText:
      "Tudo isto é também um baralho gratuito para o <anki>Anki</anki>, um programa de fichas que te volta a mostrar cada ficha mesmo antes de a esqueceres. <deck>Obtém o baralho</deck>.",
    mistake: "Encontraste um erro?",
    tellUs:
      "<tell>Diz-nos</tell>, sem precisares de conta, ou inicia sessão com o GitHub e propõe uma correção. ",
    openSource:
      "O projeto é de código aberto: também podes <issues>comunicar o erro no GitHub</issues> ou <help>ajudar a melhorar o conteúdo</help>.",
    rights:
      "Código-fonte e dados no <code>GitHub</code>. Texto: <license>CC BY-SA 4.0</license>. Imagens: ver «Fonte e licença» de cada nota.",
    version: (version) => `Versão ${version}`,
    development: "Versão de desenvolvimento",
  },

  privacyPage: {
    responsible: "Responsável por este site:",
    read: "Quando lês",
    readText:
      "Não precisas de conta. Não há cookies para leitores, nem estatísticas, nem conteúdo de outros servidores. A disposição da página, o idioma e o contacto que escreves numa mensagem ficam guardados no teu navegador. O teu navegador envia o seu endereço IP, porque o servidor precisa dele para responder. A aplicação não o guarda.",
    feedback: "Quando envias comentários",
    feedbackText:
      "O servidor guarda o teu texto, a hora, a nota a que se refere e o teu contacto, se escreveres um. O contacto é opcional; os editores só o usam para te responder. O servidor não guarda o teu endereço IP. O endereço fica em memória durante cerca de um minuto, para que ninguém possa enviar muitas mensagens de uma vez. Só os editores deste site leem a tua mensagem. Apagam-na quando já não precisam dela, o mais tardar após 12 meses.",
    feedbackMail:
      "Também a recebem por e-mail e apagam essa cópia ao mesmo tempo.",
    backups:
      "As cópias de segurança podem conservá-la mais 30 dias. Não escrevas dados pessoais que não sejam necessários.",
    signIn: "Quando inicias sessão para propor ou editar",
    signInText:
      "Inicias sessão com o GitHub. O teu nome e o teu número do GitHub ficam num cookie no teu navegador durante 30 dias, ou até terminares a sessão. As tuas alterações ficam num rascunho no servidor, com o teu nome e o teu número do GitHub, até serem publicadas, rejeitadas ou descartadas. Os editores só leem um rascunho depois de o enviares para revisão.",
    signInMail:
      "Recebem então um e-mail com o teu nome do GitHub e a tua mensagem.",
    drafts:
      "Um rascunho em que não mexes durante 12 meses é apagado. As alterações publicadas são públicas no histórico do projeto no GitHub, com o teu nome do GitHub. Permanecem lá.",
    why: "Porquê, e os teus direitos",
    whyText:
      "O motivo é o interesse legítimo em manter este site e corrigir os seus erros (artigo 6.º, n.º 1, alínea f), do RGPD). Podes perguntar que dados teus estão guardados, pedir que sejam corrigidos ou apagados e opor-te à sua utilização: escreve para o endereço acima. Também podes apresentar queixa a uma autoridade de proteção de dados.",
  },

  cards: {
    title: (note) => `Fichas do Anki de ${note}`,
    failed: "Não é possível carregar as fichas.",
    none: "O Anki não cria nenhuma ficha a partir desta nota.",
    count: (at, of) => `Ficha ${n(at)} de ${n(of)}:`,
    question: "pergunta",
    answer: "resposta",
    card: "Ficha",
    back: "‹ Voltar",
    backTitle: "Lado anterior (←)",
    nextTitle: "Lado seguinte (→)",
    showAnswer: "Mostrar a resposta",
    next: "Ficha seguinte ›",
  },

  changes: {
    newPicture: "Nova imagem",
    meantime: "Publicado entretanto:",
    relationTo: (title) => `Relação com ${title}`,
    deleted: "Nota eliminada",
    created: "Nova nota",
  },

  confirmDelete: {
    title: "Confirmar a eliminação",
    text: (title) => `Eliminar «${title}»?`,
    incoming: (count) =>
      count === 1
        ? " Também é eliminada 1 relação de outra nota com ela."
        : ` Também são eliminadas ${n(count)} relações de outras notas com ela.`,
    deleteNote: "Eliminar nota",
  },

  draft: {
    bar: "As tuas alterações",
    decided: "Os editores viram as tuas alterações.",
    unsent: (count) =>
      `Tens ${num(count, "alteração", "alterações")} que só tu podes ver.`,
    seeDecision: "Ver a decisão",
    reviewAndSend: "Rever e enviar",
    draft: "Rascunho",
    inReview: "em revisão",
    reviewed: "revisto",
    buttonTitle: "As tuas alterações que não estão publicadas",
    title: "O teu rascunho",
    keepMine: "Manter a minha",
    discard: "Descartar",
    discardMine: "Descartar a minha",
    decision: "Decisão dos editores",
    outcome: (accepted, rejected) =>
      `<b>Revisto:</b> publicadas: ${n(accepted)}; não aceites: ${n(rejected)}. Obrigado!`,
    ok: "OK",
    published: "Publicado. Agora toda a gente pode ver as tuas alterações.",
    noneEditor:
      "Não há alterações. O que editas fica guardado aqui e só tu o podes ver até o publicares.",
    noneGuest:
      "Não há alterações. O que editas fica guardado aqui e só tu o podes ver até o enviares aos editores.",
    sent: "Os editores já têm as tuas alterações. Vês aqui a decisão deles. Para continuares a editar, retira o rascunho da revisão.",
    onlyYou: "Só tu podes ver estas alterações.",
    conflicts: "Outra pessoa alterou o mesmo. Resolve primeiro cada conflito.",
    why: "O que alteraste e porquê?",
    optional: "(opcional)",
    source: "Uma fonte ajuda os editores.",
    takeBack: "Retirar da revisão",
    publish: "Publicar",
    send: "Enviar para revisão",
  },

  feedback: {
    title: "Enviar comentários",
    thanks: "Obrigado! Um editor vai ler a tua mensagem.",
    about: "Sobre",
    whole: "Toda a nota",
    message: "A tua mensagem",
    wrong: (title) =>
      `O que está errado ou falta em «${title}»? Uma fonte ajuda.`,
    contact: "Como te podemos contactar? (opcional)",
    contactHint: "E-mail ou nome do GitHub",
    only: "Só os editores veem isto. O teu navegador guarda o contacto para a próxima mensagem.",
    send: "Enviar",
    noAnswer: "O servidor não responde. Tenta mais tarde.",
  },

  inbox: {
    filter: "Filtrar as mensagens",
    note: "Nota",
    allNotes: "Todas as notas",
    search: "Procurar nas mensagens",
    selectAll: "Selecionar todas",
    select: "Selecionar esta mensagem",
    selectHint: "Shift + clique seleciona um intervalo.",
    noMatch: "Nenhuma mensagem corresponde.",
    deleteSelected: (count) => `Eliminar as selecionadas (${n(count)})`,
    confirm: (count) =>
      count === 1
        ? "Eliminar esta mensagem? Não é possível anular."
        : `Eliminar ${n(count)} mensagens? Não é possível anular.`,
    button: "Comentários",
    title: "Comentários e sugestões",
    none: "Não há nada pendente.",
    open: "Mensagens pendentes",
    contact: "Contacto:",
    done: "Concluído",
    doneTitle: "Elimina esta mensagem",
    suggestionOf: (login) => `Sugestão de ${login}`,
    suggestion: "<b>Sugestão</b> de",
    accept: "Aceitar",
    reject: "Rejeitar",
    answerTo: (login) => `Resposta a ${login} (opcional)`,
    decideMore: (count) => `Falta decidir ${n(count)}`,
    decide: (yes, no) => `Publicar ${n(yes)}, rejeitar ${n(no)}`,
  },

  editor: {
    simpleHint:
      "*itálico*, **negrito**, [texto da ligação](https://…), linhas com - ou 1. para uma lista",
    editAs: "Editar como",
    text: "Texto",
    asText: "Editar como texto simples com quebras de linha",
    onlyHtml: "Este HTML tem partes que só o editor de HTML conserva",
    asHtml: "Editar o HTML diretamente",
    newCloze: "Nova lacuna",
    newClozeTitle: "Ocultar a parte selecionada numa nova ficha (Ctrl+Shift+C)",
    sameCloze: "Mesma lacuna",
    sameClozeTitle:
      "Ocultar a parte selecionada na mesma ficha que a última (Ctrl+Shift+Alt+C)",
    clozeHint:
      "Seleciona uma parte e clica. Com uma pista: {{c1::Roma::uma cidade}}",
    preview: "Pré-visualização",
  },

  cloze: {
    needsNumber: (part) => `${part} precisa de um número: {{c1::resposta}}`,
    needsColons: (part) =>
      `${part} precisa de :: (dois sinais de dois pontos) depois do número: {{c1::resposta}}`,
    isEmpty: (part) => `${part} está vazia: escreve a resposta depois de ::`,
    nested:
      "Uma lacuna não pode estar dentro de outra: fecha a primeira com }}",
    notClosed: "Uma lacuna não está fechada com }}",
    notOpened: "Há um }} sem um {{ antes",
    none: "Oculta pelo menos uma parte: seleciona-a e clica em «Nova lacuna»",
  },

  pictures: {
    none: "Sem imagem.",
    drop: "Sem imagem. Arrasta uma imagem para aqui, escolhe um ficheiro ou cola-a com Ctrl+V.",
    file: "Ficheiro de imagem",
    replace: "Substituir a imagem",
    choose: "Escolher imagem",
    remove: "Retirar a imagem",
    uploading: "A enviar…",
    needsSource: "Preenche «Fonte e licença» para esta imagem.",
    format: "Só são permitidas imagens JPG ou PNG.",
    tooLarge: "A imagem tem mais de 10 MB.",
  },

  filter: {
    title: "Filtros",
    noteTypes: "Tipos de notas",
    onlyType: (type, key) =>
      `Mostrar só ${type}; pode haver vários tipos ativos (${n(key)})`,
    of: (some, all) => `${n(some)} de ${n(all)}`,
    time: "Tempo",
    timeTitle: "Escolher anos ou uma época",
    tagsTitle: "Escolher etiquetas",
    todo: "Por fazer",
    todoTitle: "Escolher falhas nos dados",
    status: (shown, total) =>
      `Filtro ativo: ${n(shown)} de ${n(total)} visíveis, ${n(total - shown)} ocultas`,
    active: "Filtros ativos",
    remove: (label) => `Retirar o filtro ${label}`,
    clear: "Limpar",
    clearAll: "Limpar os filtros",
    search: "Procurar e filtrar",
    placeholder: "Nome, etiqueta, época ou anos",
    placeholderKeys: "Nome, etiqueta, época ou anos: 1789-1815 (/)",
    clearText: "Limpar o texto da pesquisa",
    instead: "Filtrar antes por isto",
    matching: "Filtros que correspondem",
    type: "Tipo",
    searchTags: "Procurar etiquetas",
    tagsHint: "Sobre a escolha de etiquetas",
    tagsHint1: "Duas etiquetas de um grupo: notas com qualquer uma delas.",
    tagsHint2: "Etiquetas de grupos diferentes: notas com ambas.",
    noTag: "Nenhuma etiqueta corresponde.",
    from: "De",
    to: "Até",
    show: "Mostrar",
    yearExample: "500 a. C.",
    yearsHint: "Sobre os anos",
    yearsHintText:
      "Escreve 1815, 44 a. C. ou 7 milhões a. C., ou escolhe uma época em baixo.",
    periods: "Épocas da história",
  },

  gaps: {
    "no-relations": "Sem relações",
    "missing-reverse": "Falta a relação inversa",
    "free-slots": "Espaço na ficha",
    "missing-english": "Falta o texto em inglês",
    "missing-translation": "Falta a tradução",
    "old-translation": "Tradução antiga",
  },
  gapHints: {
    "no-relations": "Notas sem nenhuma relação",
    "missing-reverse":
      "Outra nota tem uma relação com estas notas, mas não há nenhuma de volta e não está marcada como unilateral",
    "free-slots":
      "Uma ficha do Anki mostra no máximo 5 pessoas, 5 acontecimentos e 5 épocas importantes. Estas notas têm espaço livre e relações guardadas que o podem ocupar: marca-as com uma estrela.",
    "missing-english":
      "Notas com um texto que só existe noutro idioma. O baralho em inglês mostra esse texto até alguém o traduzir",
    "missing-translation":
      "Notas com um texto sem tradução para o idioma das notas",
    "old-translation": "O texto inglês mudou depois da sua tradução",
  },

  translation: {
    title: "Traduções",
    missing: "sem tradução",
    old: "o texto inglês mudou",
    stillCorrect: "Continua correta",
    stillCorrectTitle:
      "A tradução também está correta para o novo texto inglês",
    label: (field, language) => `${field} (${language})`,
  },

  tagEditor: {
    add: "Adicionar etiqueta",
    remove: (tag) => `Retirar a etiqueta ${tag}`,
    unknown: (tag) => `«${tag}» não é uma etiqueta disponível da lista`,
  },

  relation: {
    groups: {
      person: "Pessoas",
      event: "Acontecimentos",
      period: "Épocas",
      card: "Perguntas sobre esta nota",
    },
    incoming: (title) => `${title} com uma relação com esta nota`,
    about: "Sobre as relações",
    aboutStar: (max) =>
      `As relações com ★ estão na ficha do Anki: no máximo ${n(max)} pessoas, ${n(max)} acontecimentos e ${n(max)} épocas.`,
    aboutArrows:
      "→ vai desta nota para a outra, ← é a relação de volta. Podem ter textos diferentes.",
    room: "Importantes; a ficha do Anki tem espaço para esta quantidade",
    hasRoom: (count) =>
      `A ficha tem espaço: ${count === 1 ? "pode" : "podem"} ser importante${count === 1 ? "" : "s"} mais ${num(count, "relação", "relações")}.`,
    newQuestion: "Nova pergunta sobre esta nota:",
    self: "Uma nota não pode ter uma relação consigo própria",
    already: (title) => `Já existe uma relação com «${title}»`,
    choose: "Escolhe na lista uma pessoa, um acontecimento ou uma época",
    notImportant: (max) =>
      `Adicionada, mas não como importante: a ficha já tem ${n(max)} deste tipo.`,
    oneWay: "Unilateral",
    oneWayTitle: "Unilateral de propósito: não é precisa a inversa",
    removeOneWay: (title) => `Retirar a marca de unilateral: ${title}`,
    removeMark: "Retirar esta marca",
    reverseLabel: {
      to: (title) => `Descrição da relação inversa com ${title}`,
      from: (title) => `Descrição da relação inversa a partir de ${title}`,
    },
    reverse: "Descrição da relação inversa",
    createReverse: "Criar a inversa",
    createLabel: {
      to: (title) => `Criar a relação inversa com ${title}`,
      from: (title) => `Criar a relação inversa a partir de ${title}`,
    },
    createTitle: {
      to: "Adicionar a relação de volta desta nota para a outra",
      from: "Adicionar a relação de volta da outra nota para esta",
    },
    keepOneWay: "Deixar unilateral",
    keepLabel: (title) => `Deixar unilateral: ${title}`,
    keepTitle: "A relação inversa não é precisa; não a mostrar como em falta",
    descriptionOf: {
      to: (title) => `Descrição para ${title}`,
      from: (title) => `Descrição a partir de ${title}`,
    },
    editDescription: {
      to: (title) => `Editar a descrição para ${title}`,
      from: (title) => `Editar a descrição a partir de ${title}`,
    },
    important: (title) => `Importante: ${title}`,
    importantTitle:
      "As relações importantes estão na ficha do Anki (no máximo 5 pessoas, 5 acontecimentos e 5 épocas)",
    removeOnly: "Retirar a relação → desta nota; a relação ← mantém-se",
    remove: "Retirar esta relação",
    removeLabel: (title) => `Retirar a relação com ${title}`,
    add: "Adicionar relação",
    addTo: "Adicionar relação com",
    alsoReverse: "Adicionar também a inversa",
    noteGone: "Nota não encontrada",
    relationGone: "Relação não encontrada",
  },

  graphView: {
    title: "Grafo das notas vizinhas",
    important: "importante",
    oneWay: "unilateral",
    oneWayTitle: (from, to) => `Unilateral: ${from} → ${to}`,
    way: (from, to) => `De ${from} para ${to}`,
    noBack: "Unilateral: não há relação de volta.",
    none: "Ainda não há relações.",
    about: "Sobre o grafo",
    hint1: "Aponta para uma nota ou toca nela para ler a sua relação.",
    hint2: "★ é uma relação importante: está na ficha do Anki.",
    hint3: "Uma seta num círculo é uma relação unilateral.",
  },

  time: {
    allTime: "Todos os tempos",
    linear: "Linear",
    linearTitle:
      "Todos os anos têm a mesma largura, por isso podes comparar durações (l)",
    log: "Log",
    logTitle:
      "Todos os tempos desde a formação da Terra: cada potência de dez de anos atrás tem a mesma largura. As durações não se podem comparar a olho. (l)",
    ruler: "Escala",
    rulerLabel: "Escala:",
    about: "Sobre a cronologia",
    about1:
      "<b>Linear:</b> todos os anos têm a mesma largura, por isso podes comparar durações. <b>Log:</b> os tempos antigos estão comprimidos, como na barra em cima, por isso todos os tempos cabem no ecrã.",
    about2:
      "Clica num ano da escala para o centrar. Arrasta para te moveres. Ctrl e a roda do rato, ou dois dedos, mudam o zoom.",
    about3: "?2 numa nota: há 2 perguntas sobre ela.",
    barAbout: "Sobre a barra com todos os tempos",
    bar1: "<b>Todos os tempos numa barra.</b> Cada passo para a esquerda recua 10 vezes mais: há 100 anos, 1000, 10 000, e assim por diante até à formação da Terra. Cada passo tem mais ou menos a mesma largura, por isso os últimos séculos ocupam muito mais espaço do que lhes caberia.",
    bar2: "À escala real, se a barra tivesse 1 km, os últimos 5000 anos seriam o seu último milímetro.",
    bar3: "A janela azul mostra os anos que vês em baixo. Arrasta-a para te moveres no tempo, ou arrasta as suas margens para mudar o zoom. Para o mesmo número de anos, é mais estreita em tempos mais antigos.",
    bar3Touch:
      "A janela azul mostra os anos que vês em baixo. Arrasta-a para te moveres no tempo. Para o mesmo número de anos, é mais estreita em tempos mais antigos.",
    bar4: "As barras cinzentas mostram onde estão as notas. Clica perto de uma para ires para a sua nota.",
    questions: (count) => num(count, "pergunta", "perguntas"),
    dot: {
      event: (count) =>
        `${num(count, "acontecimento", "acontecimentos")}, ampliar`,
      person: (count) => `${num(count, "pessoa", "pessoas")}, ampliar`,
    },
    more: (count) => `e mais ${n(count)}: clica para ampliar`,
    shortYears: false,
    years: "Anos",
    yearsTitle: "Clica num ano para o centrar; arrasta para mover a cronologia",
    zoom: "Zoom",
    zoomOut: "Reduzir",
    zoomOutTitle: "Reduzir (-)",
    zoomIn: "Ampliar",
    zoomInTitle: "Ampliar (+, Ctrl+roda)",
    fit: "Ajustar",
    fitPeriod: (period) => `Ajustar ${period} à janela (0)`,
    fitAll: "Mostrar todos os tempos (0)",
    fitHistory: "Mostrar a história registada destas notas (0)",
    axis: "Eixo do tempo",
    noMatch: "Nenhuma nota corresponde aos filtros.",
    undated: (count) => `${n(count)} por mostrar: sem data`,
    hiddenByFilters: "Oculta pelos filtros",
    atRelated: "É mostrada nas suas notas relacionadas",
    noDate: "Não está na cronologia: sem data",
    born: (date) => `nascimento: ${date}`,
    died: (date) => `morte: ${date}`,
    until: (date) => `até ${date}`,
    clear: "Anular a seleção (Esc)",
    next: "Nota seguinte no tempo",
    previous: "Nota anterior no tempo",
    nextTitle: "Nota seguinte no tempo (→)",
    previousTitle: "Nota anterior no tempo (←)",
    selected: "Nota selecionada",
    showMore: "Mostrar mais sobre",
    showLess: "Mostrar menos",
    questionsAbout: "Perguntas sobre esta nota",
    related: (count) => num(count, "relacionada", "relacionadas"),
    oneWay: (count) => `, ${num(count, "unilateral", "unilaterais")}`,
    hidden: (count) => `, ${num(count, "oculta", "ocultas")} pelos filtros`,
    keep: "Clica na nota para a manter aqui.",
    jump: "Ir para ela",
    jumpTitle: "Mover a cronologia até esta nota",
    onlyPeriod: "Só esta época",
    onlyPeriodTitle: "Filtrar as notas pelos anos desta época",
    openTitle: "Abrir esta nota na lista (Enter ou duplo clique)",
  },

  errors: {
    ambiguous_description: "Esta descrição serve para várias notas da ficha",
    ambiguous_name: "Este nome não é inequívoco",
    bad_cloze: "O texto com lacunas não está bem escrito",
    bad_html: "Este HTML não é permitido",
    bad_picture_target:
      "Só as pessoas, os acontecimentos e as épocas têm imagem",
    bad_target_type:
      "O destino de uma relação tem de ser uma pessoa, um acontecimento ou uma época",
    bad_upload: "Só são permitidas imagens JPG ou PNG",
    cloze_differs:
      "Os números das lacunas têm de ser os mesmos que no texto inglês",
    draft_conflict:
      "Outra pessoa alterou o mesmo; resolve primeiro cada conflito",
    draft_sent: "O teu rascunho está em revisão; retira-o para o alterares",
    draft_too_large: "O rascunho é demasiado grande; envia-o primeiro",
    duplicate_picture: "Outra nota já tem esta imagem",
    duplicate_relation: "Esta relação já existe",
    duplicate_tag: "Esta etiqueta está repetida",
    duplicate_value: "Outra nota já tem este texto",
    empty_draft: "Não há nenhuma alteração",
    end_before_start: "O fim é anterior ao início",
    files_invalid: "Os ficheiros de dados têm erros; não é possível escrever",
    has_incoming_relations: "Outras notas têm relações com esta nota",
    has_reverse: "Esta relação tem uma inversa",
    internal_error: "Um erro no servidor",
    invalid_date: "Esta data não é válida",
    invalid_request: "O servidor não compreende este pedido",
    media_conflict: "Já existe um ficheiro com este nome",
    missing_date: "Falta uma data",
    missing_name: "Falta o nome",
    missing_period_tag: "Falta uma etiqueta de época",
    missing_region_tag: "Falta uma etiqueta de região",
    missing_source: "Faltam a fonte e a licença da imagem",
    needs_note:
      "Uma alteração precisa de uma nota que não existe; aceita também a nova nota",
    no_free_slot:
      "Não há espaço na ficha do Anki: no máximo 5 relações importantes de cada tipo",
    no_picture: "A nota não tem imagem",
    not_an_editor: "Inicia sessão para editar",
    not_found: "Não encontrado",
    self_relation: "Uma nota não pode ter uma relação consigo própria",
    sync_failed: "A sincronização falhou",
    too_large: "O ficheiro é demasiado grande",
    too_soon: "Espera 10 segundos entre duas mensagens e envia de novo",
    inbox_full: "Há demasiadas mensagens pendentes; tenta mais tarde",
    too_many: "Demasiados de uma vez; tenta mais tarde",
    too_many_important: "No máximo 5 relações importantes de cada tipo",
    unknown_note: "Esta nota já não existe",
    unknown_relation: "Esta relação já não existe",
    unknown_tag: "Esta etiqueta não está na lista",
    unknown_upload: "A imagem enviada já não está disponível",
    version_conflict: "A nota mudou entretanto",
    whitespace: "Espaços no início ou no fim",
  },
};
