import type { Messages } from "./en";

const n = String;
const num = (count: number, one: string, more: string) =>
  `${n(count)} ${count === 1 ? one : more}`;

export const es: Messages = {
  locale: "es",
  save: "Guardar",
  cancel: "Cancelar",
  close: "Cerrar",
  open: "Abrir",
  edit: "Editar",
  remove: "Quitar",
  delete: "Eliminar",
  add: "Añadir",
  description: "Descripción",
  noDescription: "(sin descripción)",
  loading: "Cargando…",
  retry: "Reintentar",
  selectNote: "Selecciona una nota.",
  picture: "Imagen",
  relations: "Relaciones",
  tags: "Etiquetas",
  timeline: "Cronología",
  list: "Lista",
  graph: "Grafo",
  note: "Nota",
  about: "Acerca de",
  privacy: "Privacidad",
  reportMistake: "Informar de un error",
  previewCards: "Ver las tarjetas de Anki",
  oneWayHeading: "Unilaterales desde otras notas",
  important: "Importante: en la tarjeta de Anki",

  types: {
    person: "Personas",
    event: "Acontecimientos",
    qa: "Preguntas",
    cloze: "Huecos",
    period: "Épocas",
  },
  type: {
    person: "persona",
    event: "acontecimiento",
    qa: "pregunta",
    cloze: "texto con huecos",
    period: "época",
  },
  newNote: {
    person: "Nueva persona",
    event: "Nuevo acontecimiento",
    qa: "Nueva pregunta",
    cloze: "Nuevo texto con huecos",
    period: "Nueva época",
  },
  aboutNote: (title) => `Sobre ${title}`,
  typeOfNew: "Tipo de la nota nueva",
  create: "Crear",

  fields: {
    name: "Nombre",
    known_for: "Conocido por",
    summary: "Resumen",
    question: "Pregunta",
    answer: "Respuesta",
    text: "Texto",
    notes: "Notas",
    date_start: "Inicio",
    date_end: "Fin",
    birth: "Nacimiento",
    death: "Muerte",
    source_license: "Fuente y licencia",
    picture_alt: "Descripción de la imagen",
    picture: "Imagen",
    tags: "Etiquetas",
    relations: "Relaciones",
  },
  altHint:
    "Lo que muestra la imagen, para quien no puede verla (texto alternativo)",
  dateHint:
    "1815, junio de 1815, 18 de junio de 1815 o 44 a. C.; c. delante de una estimación: c. junio de 1815",
  empty: "(vacío)",
  editField: (label) => `Editar ${label}`,
  commentOn: (label) => `Comentar ${label}`,
  notSaved: (label, reason) => `${label} no se ha guardado: ${reason}`,

  app: {
    toMain: "Ir a la página principal",
    backTo: "Volver a la ",
    view: "Vista",
    switchView: "Cambiar de vista (v)",
    revision: (revision) => `Revisión ${n(revision)}`,
    menu: "Menú",
    undo: "Deshacer el último cambio",
    nothingToUndo: "No hay nada que deshacer",
    undone: "Deshecho",
    undoRefused: (reason) => `No se puede deshacer: ${reason}`,
    syncDone: "Sincronizado: sin errores de validación",
    notes: (count) => num(count, "nota", "notas"),
    detail: "Detalle",
    newButton: "+ Nueva",
    newTitle: "Nueva nota (n)",
    resizeList: "Cambiar el ancho de la lista",
    resizeGraph: "Cambiar el ancho del grafo",
    resizeHint: "Arrastra para cambiar el ancho; doble clic para restablecerlo",
    notesLabel: "Notas",
    signIn: "Inicia sesión con GitHub para editar",
    signOut: "Cerrar sesión",
    readOnly: "(solo lectura)",
    showList: "Mostrar la lista",
    hideList: "Ocultar la lista",
    showGraph: "Mostrar el grafo",
    hideGraph: "Ocultar el grafo",
    showHeader: "Mostrar la cabecera",
    hideHeader: "Ocultar la cabecera",
    lost: "Se ha perdido la conexión con el servidor; reintentando.",
    loadFailed: (reason) => `No se han podido cargar los datos: ${reason}`,
  },

  language: {
    title: "Idioma",
    missingNote: "Los textos sin traducción quedan en su idioma original.",
  },

  palette: {
    title: "Paleta de comandos",
    search: "Buscar notas y acciones",
    placeholder: "Ir a una nota o ejecutar una acción",
    action: "acción",
    help: "Mostrar los atajos de teclado",
    timeline: "Cambiar entre la cronología y la lista (v)",
    sync: "Sincronizar con Anki (Ctrl+S)",
    onlyType: (type) => `Mostrar solo ${type}, o todo de nuevo`,
  },

  keys: {
    title: "Atajos de teclado",
    palette: "Ir a una nota o ejecutar una acción",
    filter: "Buscar y filtrar",
    next: "Siguiente de la lista",
    prev: "Anterior de la lista",
    types:
      "Mostrar solo un tipo, o todo de nuevo (persona, acontecimiento, pregunta, huecos, época)",
    edit: "Editar el campo seleccionado",
    save: "Guardar",
    cancel: "Cancelar",
    addRelation: "Añadir relación",
    graph: "Ir al grafo",
    newNote: "Nueva nota",
    toggleAnki: "Marcar como importante la relación seleccionada",
    undo: "Deshacer el último cambio",
    timeline: "Cambiar entre la cronología y la lista",
    toggleList: "Mostrar u ocultar la lista",
    toggleGraph: "Mostrar u ocultar el grafo",
    sync: "Sincronizar",
    help: "Mostrar esta ayuda",
  },

  sync: {
    sync: "Sincronizar",
    syncing: "Sincronizando…",
    dataErrors: "Hecho, pero los datos tienen errores:",
    more: (count) => `y ${n(count)} más (GET /api/validate los muestra todos)`,
    invalid: (count) =>
      `Los archivos de datos no son válidos (${num(count, "error", "errores")}); no se puede escribir`,
    allPublished: "Todos los cambios publicados están en la rama de revisión",
    onTheWay: (count) =>
      `Publicado; ${num(count, "cambio", "cambios")} en camino a la rama de revisión`,
    mergeFailed:
      "No se ha podido integrar la última versión de main: consulta el registro del servidor",
    never: "Aún sin sincronizar",
    noErrors: "sin errores de validación",
    errors: (count) =>
      num(count, "error de validación", "errores de validación"),
    last: (time, result) => `Última sincronización ${time}: ${result}`,
    statusFailed: (reason) => `No se ha podido leer el estado: ${reason}`,
    failed: (reason) => `La sincronización ha fallado: ${reason}`,
  },

  aboutPage: {
    title: "Acerca de Ultimate History",
    intro:
      "La historia se recuerda mejor cuando se sabe cómo se conectan las cosas. Este sitio muestra personas, acontecimientos y épocas, y dice en una frase qué relación hay entre ellos. Página de inicio del proyecto: <home>ultimatehistory.org</home>.",
    look: "Explora",
    lookText:
      "La <b>Cronología</b> muestra quién vivió cuándo y qué ocurrió. Selecciona una barra para ver sus relaciones. La <b>Lista</b> tiene el texto completo de cada nota, con un grafo de sus vecinas. Con el filtro de arriba puedes ver solo una región, un siglo o un tema.",
    learn: "Apréndelo",
    learnText:
      "Todo esto es también un mazo gratuito para <anki>Anki</anki>, un programa de tarjetas que te vuelve a mostrar cada tarjeta justo antes de que la olvides. <deck>Consigue el mazo</deck>.",
    mistake: "¿Has encontrado un error?",
    tellUs:
      "<tell>Cuéntanoslo</tell>, sin necesidad de cuenta, o inicia sesión con GitHub y propón una corrección. ",
    openSource:
      "El proyecto es de código abierto: también puedes <issues>informar del error en GitHub</issues> o <help>ayudar a mejorar el contenido</help>.",
    rights:
      "Código fuente y datos en <code>GitHub</code>. Texto: <license>CC BY-SA 4.0</license>. Imágenes: véase «Fuente y licencia» de cada nota.",
    version: (version) => `Versión ${version}`,
    development: "Versión de desarrollo",
  },

  privacyPage: {
    responsible: "Responsable de este sitio:",
    read: "Cuando lees",
    readText:
      "No necesitas cuenta. No hay cookies para lectores, ni estadísticas, ni contenido de otros servidores. La disposición de la página, el idioma y el contacto que escribes en un mensaje se guardan en tu navegador. Tu navegador envía su dirección IP, porque el servidor la necesita para responder. La aplicación no la guarda.",
    feedback: "Cuando envías comentarios",
    feedbackText:
      "El servidor guarda tu texto, la hora, la nota de la que trata y tu contacto, si escribes uno. El contacto es opcional; los editores solo lo usan para responderte. El servidor no guarda tu dirección IP. La dirección permanece en memoria alrededor de un minuto, para que nadie pueda enviar muchos mensajes a la vez. Solo los editores de este sitio leen tu mensaje. Lo borran cuando han terminado con él, a más tardar después de 12 meses.",
    feedbackMail:
      "También lo reciben por correo electrónico y borran esa copia al mismo tiempo.",
    backups:
      "Las copias de seguridad pueden conservarlo 30 días más. No escribas datos personales que no sean necesarios.",
    signIn: "Cuando inicias sesión para proponer o editar",
    signInText:
      "Inicias sesión con GitHub. Tu nombre y tu número de GitHub están en una cookie en tu navegador durante 30 días, o hasta que cierres la sesión. Tus cambios están en un borrador en el servidor, con tu nombre y tu número de GitHub, hasta que se publican, se rechazan o se descartan. Los editores solo leen un borrador después de que lo envíes a revisión.",
    signInMail:
      "Entonces reciben un correo electrónico con tu nombre de GitHub y tu mensaje.",
    drafts:
      "Un borrador que no tocas durante 12 meses se borra. Los cambios publicados son públicos en el historial del proyecto en GitHub, con tu nombre de GitHub. Permanecen allí.",
    why: "Por qué, y tus derechos",
    whyText:
      "El motivo es el interés legítimo de mantener este sitio y corregir sus errores (art. 6.1.f del RGPD). Puedes preguntar qué datos tuyos se guardan, hacer que se corrijan o se borren y oponerte a su uso: escribe a la dirección de arriba. También puedes reclamar ante una autoridad de protección de datos.",
  },

  cards: {
    title: (note) => `Tarjetas de Anki de ${note}`,
    failed: "No se pueden cargar las tarjetas.",
    none: "Anki no crea ninguna tarjeta de esta nota.",
    count: (at, of) => `Tarjeta ${n(at)} de ${n(of)}:`,
    question: "pregunta",
    answer: "respuesta",
    card: "Tarjeta",
    back: "‹ Atrás",
    backTitle: "Cara anterior (←)",
    nextTitle: "Cara siguiente (→)",
    showAnswer: "Mostrar la respuesta",
    next: "Tarjeta siguiente ›",
  },

  changes: {
    newPicture: "Imagen nueva",
    meantime: "Publicado entretanto:",
    relationTo: (title) => `Relación con ${title}`,
    deleted: "Nota eliminada",
    created: "Nota nueva",
  },

  confirmDelete: {
    title: "Confirmar la eliminación",
    text: (title) => `¿Eliminar «${title}»?`,
    incoming: (count) =>
      count === 1
        ? " También se elimina 1 relación de otra nota con ella."
        : ` También se eliminan ${n(count)} relaciones de otras notas con ella.`,
    deleteNote: "Eliminar nota",
  },

  draft: {
    bar: "Tus cambios",
    decided: "Los editores han visto tus cambios.",
    unsent: (count) =>
      `Tienes ${num(count, "cambio", "cambios")} que solo tú puedes ver.`,
    seeDecision: "Ver la decisión",
    reviewAndSend: "Revisar y enviar",
    draft: "Borrador",
    inReview: "en revisión",
    reviewed: "revisado",
    buttonTitle: "Tus cambios que no están publicados",
    title: "Tu borrador",
    keepMine: "Conservar el mío",
    discard: "Descartar",
    discardMine: "Descartar el mío",
    decision: "Decisión de los editores",
    outcome: (accepted, rejected) =>
      `<b>Revisado:</b> publicados: ${n(accepted)}; no aceptados: ${n(rejected)}. ¡Gracias!`,
    ok: "Aceptar",
    published: "Publicado. Ahora todo el mundo puede ver tus cambios.",
    noneEditor:
      "No hay cambios. Lo que editas se guarda aquí y solo tú puedes verlo hasta que lo publiques.",
    noneGuest:
      "No hay cambios. Lo que editas se guarda aquí y solo tú puedes verlo hasta que lo envíes a los editores.",
    sent: "Los editores ya tienen tus cambios. Aquí verás su decisión. Para seguir editando, retira el borrador.",
    onlyYou: "Solo tú puedes ver estos cambios.",
    conflicts:
      "Otra persona ha cambiado lo mismo. Resuelve primero cada conflicto.",
    why: "¿Qué has cambiado y por qué?",
    optional: "(opcional)",
    source: "Una fuente ayuda a los editores.",
    takeBack: "Retirar",
    publish: "Publicar",
    send: "Enviar a revisión",
  },

  feedback: {
    title: "Enviar comentarios",
    thanks: "¡Gracias! Un editor leerá tu mensaje.",
    about: "Sobre",
    whole: "Toda la nota",
    message: "Tu mensaje",
    wrong: (title) => `¿Qué está mal o falta en «${title}»? Una fuente ayuda.`,
    contact: "¿Cómo podemos contactarte? (opcional)",
    contactHint: "Correo electrónico o nombre de GitHub",
    only: "Solo lo ven los editores. Tu navegador recuerda el contacto para tu próximo mensaje.",
    send: "Enviar",
    noAnswer: "El servidor no responde. Inténtalo más tarde.",
  },

  inbox: {
    filter: "Filtrar los mensajes",
    note: "Nota",
    allNotes: "Todas las notas",
    search: "Buscar en los mensajes",
    selectAll: "Seleccionar todos",
    select: "Seleccionar este mensaje",
    selectHint: "Mayús + clic selecciona un rango.",
    noMatch: "Ningún mensaje coincide.",
    deleteSelected: (count) => `Borrar los seleccionados (${n(count)})`,
    confirm: (count) =>
      count === 1
        ? "¿Borrar este mensaje? No se puede deshacer."
        : `¿Borrar ${n(count)} mensajes? No se puede deshacer.`,
    button: "Comentarios",
    title: "Comentarios y sugerencias",
    none: "No hay nada pendiente.",
    open: "Mensajes pendientes",
    contact: "Contacto:",
    done: "Hecho",
    doneTitle: "Borra este mensaje",
    suggestionOf: (login) => `Sugerencia de ${login}`,
    suggestion: "<b>Sugerencia</b> de",
    accept: "Aceptar",
    reject: "Rechazar",
    answerTo: (login) => `Respuesta a ${login} (opcional)`,
    decideMore: (count) => `Faltan ${n(count)} por decidir`,
    decide: (yes, no) => `Publicar ${n(yes)}, rechazar ${n(no)}`,
  },

  editor: {
    simpleHint:
      "*cursiva*, **negrita**, [texto del enlace](https://…), líneas con - o 1. para una lista",
    editAs: "Editar como",
    text: "Texto",
    asText: "Editar como texto sin formato con saltos de línea",
    onlyHtml: "Este HTML tiene partes que solo conserva el editor de HTML",
    asHtml: "Editar el HTML directamente",
    newCloze: "Nuevo hueco",
    newClozeTitle:
      "Ocultar la parte seleccionada en una tarjeta nueva (Ctrl+Mayús+C)",
    sameCloze: "Mismo hueco",
    sameClozeTitle:
      "Ocultar la parte seleccionada en la misma tarjeta que la última (Ctrl+Mayús+Alt+C)",
    clozeHint:
      "Selecciona una parte y haz clic. Con pista: {{c1::Roma::una ciudad}}",
    preview: "Vista previa",
  },

  cloze: {
    needsNumber: (part) => `${part} necesita un número: {{c1::respuesta}}`,
    needsColons: (part) =>
      `${part} necesita cuatro puntos (::) después del número: {{c1::respuesta}}`,
    isEmpty: (part) => `${part} está vacío: escribe la respuesta después de ::`,
    nested: "Un hueco no puede estar dentro de otro: cierra el primero con }}",
    notClosed: "Un hueco no está cerrado con }}",
    notOpened: "Hay un }} sin un {{ delante",
    none: "Oculta al menos una parte: selecciónala y haz clic en «Nuevo hueco»",
  },

  pictures: {
    none: "Sin imagen.",
    drop: "Sin imagen. Arrastra una imagen aquí, elige un archivo o pégala con Ctrl+V.",
    file: "Archivo de imagen",
    replace: "Cambiar imagen",
    choose: "Elegir imagen",
    remove: "Quitar imagen",
    uploading: "Subiendo…",
    needsSource: "Rellena «Fuente y licencia» para esta imagen.",
    format: "Solo se admiten imágenes JPG o PNG.",
    tooLarge: "La imagen ocupa más de 10 MB.",
  },

  filter: {
    title: "Filtros",
    noteTypes: "Tipos de notas",
    onlyType: (type, key) =>
      `Mostrar solo ${type}; puede haber varios tipos activos (${n(key)})`,
    of: (some, all) => `${n(some)} de ${n(all)}`,
    time: "Tiempo",
    timeTitle: "Elegir años o una época",
    tagsTitle: "Elegir etiquetas",
    todo: "Pendiente",
    todoTitle: "Elegir lagunas en los datos",
    status: (shown, total) =>
      `Filtro activo: ${n(shown)} de ${n(total)} visibles, ${n(total - shown)} ocultas`,
    active: "Filtros activos",
    remove: (label) => `Quitar el filtro ${label}`,
    clear: "Quitar",
    clearAll: "Quitar los filtros",
    search: "Buscar y filtrar",
    placeholder: "Nombre, etiqueta, época o años",
    placeholderKeys: "Nombre, etiqueta, época o años: 1789-1815 (/)",
    clearText: "Borrar el texto de búsqueda",
    instead: "Filtrar por esto",
    matching: "Filtros que coinciden",
    type: "Tipo",
    searchTags: "Buscar etiquetas",
    tagsHint: "Sobre la elección de etiquetas",
    tagsHint1: "Dos etiquetas de un grupo: notas con cualquiera de ellas.",
    tagsHint2: "Etiquetas de grupos distintos: notas con ambas.",
    noTag: "No coincide ninguna etiqueta.",
    from: "Desde",
    to: "Hasta",
    show: "Mostrar",
    yearExample: "500 a. C.",
    yearsHint: "Sobre los años",
    yearsHintText:
      "Escribe 1815, 44 a. C. o 7 millones a. C., o elige una época abajo.",
    periods: "Épocas de la historia",
  },

  gaps: {
    "no-relations": "Sin relaciones",
    "missing-reverse": "Falta la relación inversa",
    "free-slots": "Espacio en la tarjeta",
    "missing-english": "Falta el texto en inglés",
    "missing-translation": "Falta la traducción",
    "old-translation": "Traducción antigua",
  },
  gapHints: {
    "no-relations": "Notas sin ninguna relación",
    "missing-reverse":
      "Otra nota tiene una relación con estas notas, pero no hay ninguna de vuelta y no está marcada como unilateral",
    "free-slots":
      "Una tarjeta de Anki muestra como máximo 5 personas, 5 acontecimientos y 5 épocas importantes. Estas notas tienen espacio libre y relaciones guardadas que podrían ocuparlo: márcalas con una estrella.",
    "missing-english":
      "Notas con un texto que solo está en otro idioma. El mazo en inglés muestra ese texto hasta que alguien lo traduzca",
    "missing-translation":
      "Notas con un texto sin traducción al idioma de las notas",
    "old-translation": "El texto inglés cambió después de su traducción",
  },

  translation: {
    title: "Traducciones",
    missing: "sin traducir",
    old: "el texto inglés ha cambiado",
    stillCorrect: "Sigue siendo correcta",
    stillCorrectTitle:
      "La traducción también es correcta para el nuevo texto inglés",
    label: (field, language) => `${field} (${language})`,
  },

  tagEditor: {
    add: "Añadir etiqueta",
    remove: (tag) => `Quitar la etiqueta ${tag}`,
    unknown: (tag) => `«${tag}» no es una etiqueta disponible de la lista`,
  },

  relation: {
    groups: {
      person: "Personas",
      event: "Acontecimientos",
      period: "Épocas",
      card: "Preguntas sobre esta nota",
    },
    incoming: (title) => `${title} con una relación con esta nota`,
    about: "Sobre las relaciones",
    aboutStar: (max) =>
      `Las relaciones con ★ están en la tarjeta de Anki: como máximo ${n(max)} personas, ${n(max)} acontecimientos y ${n(max)} épocas.`,
    aboutArrows:
      "→ va de esta nota a la otra, ← es la relación de vuelta. Pueden tener textos distintos.",
    room: "Importantes; la tarjeta de Anki tiene espacio para esta cantidad",
    hasRoom: (count) =>
      `La tarjeta tiene espacio: ${num(count, "relación más puede", "relaciones más pueden")} ser importante${count === 1 ? "" : "s"}.`,
    newQuestion: "Nueva pregunta sobre esta nota:",
    self: "Una nota no puede tener una relación consigo misma",
    already: (title) => `Ya hay una relación con «${title}»`,
    choose: "Elige de la lista una persona, un acontecimiento o una época",
    notImportant: (max) =>
      `Añadida, pero no como importante: la tarjeta ya tiene ${n(max)} de este tipo.`,
    oneWay: "Unilateral",
    oneWayTitle: "Unilateral a propósito: no hace falta la inversa",
    removeOneWay: (title) => `Quitar la marca de unilateral: ${title}`,
    removeMark: "Quitar esta marca",
    reverseLabel: {
      to: (title) => `Descripción de la relación inversa con ${title}`,
      from: (title) => `Descripción de la relación inversa desde ${title}`,
    },
    reverse: "Descripción de la relación inversa",
    createReverse: "Crear la inversa",
    createLabel: {
      to: (title) => `Crear la relación inversa con ${title}`,
      from: (title) => `Crear la relación inversa desde ${title}`,
    },
    createTitle: {
      to: "Añadir la relación de vuelta de esta nota a la otra",
      from: "Añadir la relación de vuelta de la otra nota a esta",
    },
    keepOneWay: "Dejar unilateral",
    keepLabel: (title) => `Dejar unilateral: ${title}`,
    keepTitle: "No hace falta la relación inversa; no mostrarla como pendiente",
    descriptionOf: {
      to: (title) => `Descripción para ${title}`,
      from: (title) => `Descripción desde ${title}`,
    },
    editDescription: {
      to: (title) => `Editar la descripción para ${title}`,
      from: (title) => `Editar la descripción desde ${title}`,
    },
    important: (title) => `Importante: ${title}`,
    importantTitle:
      "Las relaciones importantes están en la tarjeta de Anki (como máximo 5 personas, 5 acontecimientos y 5 épocas)",
    removeOnly: "Quitar la relación → de esta nota; la relación ← se conserva",
    remove: "Quitar esta relación",
    removeLabel: (title) => `Quitar la relación con ${title}`,
    add: "Añadir relación",
    addTo: "Añadir relación con",
    alsoReverse: "Añadir también la inversa",
    noteGone: "No se encuentra la nota",
    relationGone: "No se encuentra la relación",
  },

  graphView: {
    title: "Grafo de las notas vecinas",
    important: "importante",
    oneWay: "unilateral",
    oneWayTitle: (from, to) => `Unilateral: ${from} → ${to}`,
    way: (from, to) => `De ${from} a ${to}`,
    noBack: "Unilateral: no hay relación de vuelta.",
    none: "Aún no hay relaciones.",
    about: "Sobre el grafo",
    hint1: "Señala una nota o tócala para leer su relación.",
    hint2: "★ es una relación importante: está en la tarjeta de Anki.",
    hint3: "Una flecha en un círculo es una relación unilateral.",
  },

  time: {
    allTime: "Todos los tiempos",
    linear: "Lineal",
    linearTitle:
      "Todos los años tienen el mismo ancho, así se pueden comparar duraciones (l)",
    log: "Log",
    logTitle:
      "Todos los tiempos desde la formación de la Tierra: cada potencia de diez de años atrás tiene el mismo ancho. Las duraciones no se pueden comparar a ojo. (l)",
    ruler: "Escala",
    rulerLabel: "Escala:",
    about: "Sobre la cronología",
    about1:
      "<b>Lineal:</b> todos los años tienen el mismo ancho, así se pueden comparar duraciones. <b>Log:</b> los tiempos antiguos están comprimidos, como en la barra de arriba, así todos los tiempos caben en la pantalla.",
    about2:
      "Haz clic en un año de la escala para centrarlo. Arrastra para moverte. Ctrl y la rueda del ratón, o dos dedos, cambian el zoom.",
    about3: "?2 en una nota: hay 2 preguntas sobre ella.",
    barAbout: "Sobre la barra con todos los tiempos",
    bar1: "<b>Todos los tiempos en una barra.</b> Cada paso a la izquierda retrocede 10 veces más: hace 100 años, 1000, 10 000, y así hasta la formación de la Tierra. Cada paso tiene más o menos el mismo ancho, por eso los últimos siglos ocupan mucho más espacio del que les corresponde.",
    bar2: "A escala real, si la barra midiera 1 km, los últimos 5000 años serían su último milímetro.",
    bar3: "La ventana azul muestra los años que ves abajo. Arrástrala para moverte en el tiempo, o arrastra sus bordes para cambiar el zoom. Con el mismo número de años, es más estrecha en tiempos más antiguos.",
    bar3Touch:
      "La ventana azul muestra los años que ves abajo. Arrástrala para moverte en el tiempo. Con el mismo número de años, es más estrecha en tiempos más antiguos.",
    bar4: "Las barras grises muestran dónde están las notas. Haz clic cerca de una para ir a su nota.",
    questions: (count) => num(count, "pregunta", "preguntas"),
    dot: {
      event: (count) =>
        `${num(count, "acontecimiento", "acontecimientos")}, acercar`,
      person: (count) => `${num(count, "persona", "personas")}, acercar`,
    },
    more: (count) => `y ${n(count)} más: haz clic para acercar`,
    shortYears: false,
    years: "Años",
    yearsTitle:
      "Haz clic en un año para centrarlo; arrastra para mover la cronología",
    zoom: "Zoom",
    zoomOut: "Alejar",
    zoomOutTitle: "Alejar (-)",
    zoomIn: "Acercar",
    zoomInTitle: "Acercar (+, Ctrl+rueda)",
    fit: "Ajustar",
    fitPeriod: (period) => `Ajustar ${period} a la ventana (0)`,
    fitAll: "Mostrar todos los tiempos (0)",
    fitHistory: "Mostrar la historia registrada de estas notas (0)",
    axis: "Eje de tiempo",
    noMatch: "Ninguna nota coincide con los filtros.",
    undated: (count) => `${n(count)} sin mostrar: sin fecha`,
    hiddenByFilters: "Oculta por los filtros",
    atRelated: "Se muestra en sus notas relacionadas",
    noDate: "No está en la cronología: sin fecha",
    born: (date) => `nació: ${date}`,
    died: (date) => `murió: ${date}`,
    until: (date) => `hasta ${date}`,
    clear: "Quitar la selección (Esc)",
    next: "Nota siguiente en el tiempo",
    previous: "Nota anterior en el tiempo",
    nextTitle: "Nota siguiente en el tiempo (→)",
    previousTitle: "Nota anterior en el tiempo (←)",
    selected: "Nota seleccionada",
    showMore: "Mostrar más sobre",
    showLess: "Mostrar menos",
    questionsAbout: "Preguntas sobre esta nota",
    related: (count) => num(count, "relacionada", "relacionadas"),
    oneWay: (count) => `, ${num(count, "unilateral", "unilaterales")}`,
    hidden: (count) => `, ${num(count, "oculta", "ocultas")} por los filtros`,
    keep: "Haz clic en la nota para mantenerla aquí.",
    jump: "Ir a ella",
    jumpTitle: "Mover la cronología hasta esta nota",
    onlyPeriod: "Solo esta época",
    onlyPeriodTitle: "Filtrar las notas por los años de esta época",
    openTitle: "Abrir esta nota en la lista (Intro o doble clic)",
  },

  errors: {
    ambiguous_description:
      "Esta descripción vale para varias notas de la tarjeta",
    ambiguous_name: "Este nombre no es inequívoco",
    bad_cloze: "El texto con huecos no está bien escrito",
    bad_html: "Este HTML no está permitido",
    bad_picture_target:
      "Solo las personas, los acontecimientos y las épocas tienen imagen",
    bad_target_type:
      "El destino de una relación debe ser una persona, un acontecimiento o una época",
    bad_upload: "Solo se admiten imágenes JPG o PNG",
    cloze_differs:
      "Los números de los huecos deben ser los mismos que en el texto inglés",
    draft_conflict:
      "Otra persona ha cambiado lo mismo; resuelve primero cada conflicto",
    draft_sent: "Tu borrador está en revisión; retíralo para cambiarlo",
    draft_too_large: "El borrador es demasiado grande; envíalo primero",
    duplicate_picture: "Otra nota ya tiene esta imagen",
    duplicate_relation: "Esta relación ya existe",
    duplicate_tag: "Esta etiqueta está repetida",
    duplicate_value: "Otra nota ya tiene este texto",
    empty_draft: "No hay ningún cambio",
    end_before_start: "El fin es anterior al inicio",
    files_invalid: "Los archivos de datos tienen errores; no se puede escribir",
    has_incoming_relations: "Otras notas tienen relaciones con esta nota",
    has_reverse: "Esta relación tiene una inversa",
    internal_error: "Un error en el servidor",
    invalid_date: "Esta fecha no es válida",
    invalid_request: "El servidor no entiende esta petición",
    media_conflict: "Ya existe un archivo con este nombre",
    missing_date: "Falta una fecha",
    missing_name: "Falta el nombre",
    missing_period_tag: "Falta una etiqueta de época",
    missing_region_tag: "Falta una etiqueta de región",
    missing_source: "Faltan la fuente y la licencia de la imagen",
    needs_note:
      "Un cambio necesita una nota que no existe; acepta también la nota nueva",
    no_free_slot:
      "No queda espacio en la tarjeta de Anki: como máximo 5 relaciones importantes de cada tipo",
    no_picture: "La nota no tiene imagen",
    not_an_editor: "Inicia sesión para editar",
    not_found: "No encontrado",
    self_relation: "Una nota no puede tener una relación consigo misma",
    sync_failed: "La sincronización ha fallado",
    too_large: "El archivo es demasiado grande",
    too_soon: "Espera 10 segundos entre dos mensajes y envía otra vez",
    inbox_full: "Hay demasiados mensajes pendientes; inténtalo más tarde",
    too_many: "Demasiados a la vez; inténtalo más tarde",
    too_many_important: "Como máximo 5 relaciones importantes de cada tipo",
    unknown_note: "Esta nota ya no existe",
    unknown_relation: "Esta relación ya no existe",
    unknown_tag: "Esta etiqueta no está en la lista",
    unknown_upload: "La imagen subida ya no está",
    version_conflict: "La nota ha cambiado entretanto",
    whitespace: "Espacios al principio o al final",
  },
};
