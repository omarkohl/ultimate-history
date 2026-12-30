import type { GapKind, GroupType, NoteType } from "../kinds";

const n = String;
const s = (count: number) => (count === 1 ? "" : "s");

/** The source of all texts; the other languages must have the same keys. */
export const en = {
  locale: "en",
  save: "Save",
  cancel: "Cancel",
  close: "Close",
  open: "Open",
  edit: "Edit",
  remove: "Remove",
  delete: "Delete",
  add: "Add",
  description: "Description",
  noDescription: "(no description)",
  loading: "Loading...",
  retry: "Retry",
  selectNote: "Select a note.",
  picture: "Picture",
  relations: "Relations",
  tags: "Tags",
  timeline: "Timeline",
  list: "List",
  graph: "Graph",
  note: "Note",
  about: "About",
  privacy: "Privacy",
  reportMistake: "Report a mistake",
  previewCards: "Preview Anki cards",
  oneWayHeading: "One-way from other notes",
  important: "Important: on the Anki card",

  types: {
    person: "Persons",
    event: "Events",
    qa: "QA",
    cloze: "Cloze",
    period: "Periods",
  } satisfies Record<NoteType, string> as Record<NoteType, string>,
  /** One note of this type, in a list of its properties. */
  type: {
    person: "person",
    event: "event",
    qa: "qa",
    cloze: "cloze",
    period: "period",
  } satisfies Record<NoteType, string> as Record<NoteType, string>,
  newNote: {
    person: "New person",
    event: "New event",
    qa: "New qa",
    cloze: "New cloze",
    period: "New period",
  } satisfies Record<NoteType, string> as Record<NoteType, string>,
  aboutNote: (title: string) => `About ${title}`,
  typeOfNew: "Type of the new note",
  create: "Create",

  fields: {
    name: "Name",
    known_for: "Known for",
    summary: "Summary",
    question: "Question",
    answer: "Answer",
    text: "Text",
    notes: "Notes",
    date_start: "Start date",
    date_end: "End date",
    birth: "Birth",
    death: "Death",
    source_license: "Source & license",
    picture_alt: "Picture description",
    picture: "Picture",
    tags: "Tags",
    relations: "Relations",
  },
  altHint: "What the picture shows, for people who cannot see it (alt text)",
  dateHint:
    "1815, June 1815, 18 June 1815 or 44 BCE; c. before an estimate: c. June 1815",
  empty: "(empty)",
  editField: (label: string) => `Edit ${label}`,
  commentOn: (label: string) => `Comment on ${label}`,
  notSaved: (label: string, reason: string) =>
    `${label} was not saved: ${reason}`,

  app: {
    toMain: "Go to the main page",
    backTo: "Back to the ",
    view: "View",
    switchView: "Switch the view (v)",
    revision: (revision: number) => `Revision ${n(revision)}`,
    menu: "Menu",
    undo: "Undo last change",
    nothingToUndo: "Nothing to undo",
    undone: "Undone",
    undoRefused: (reason: string) => `Undo refused: ${reason}`,
    syncDone: "Sync done: no validation errors",
    notes: (count: number) => `${n(count)} notes`,
    detail: "Detail",
    newButton: "+ New",
    newTitle: "New note (n)",
    resizeList: "Resize the list",
    resizeGraph: "Resize the graph",
    resizeHint: "Drag to resize, double-click to reset",
    notesLabel: "Notes",
    signIn: "Sign in with GitHub to edit",
    signOut: "Sign out",
    readOnly: "(read only)",
    showList: "Show the list",
    hideList: "Hide the list",
    showGraph: "Show the graph",
    hideGraph: "Hide the graph",
    showHeader: "Show the header",
    hideHeader: "Hide the header",
    lost: "Lost connection to the server; retrying.",
    loadFailed: (reason: string) => `Could not load data: ${reason}`,
  },

  language: {
    title: "Language",
    missingNote:
      "Texts that are not translated stay in their original language.",
  },

  palette: {
    title: "Command palette",
    search: "Search notes and actions",
    placeholder: "Jump to a note or run an action",
    action: "action",
    help: "Show keyboard help",
    timeline: "Switch between the timeline and the list (v)",
    sync: "Sync with Anki (Ctrl+S)",
    onlyType: (type: string) => `Show only ${type}, or all again`,
  },

  keys: {
    title: "Keyboard shortcuts",
    palette: "Jump to a note or run an action",
    filter: "Search and filter",
    next: "Next in list",
    prev: "Previous in list",
    types: "Show only a type, or all again (person, event, QA, cloze, period)",
    edit: "Edit focused field",
    save: "Save",
    cancel: "Cancel",
    addRelation: "Add relation",
    graph: "Focus graph",
    newNote: "New note",
    toggleAnki: "Mark the focused relation as important",
    undo: "Undo last change",
    timeline: "Switch between the timeline and the list",
    toggleList: "Hide or show the list",
    toggleGraph: "Hide or show the graph",
    sync: "Sync",
    help: "Show this help",
  },

  sync: {
    sync: "Sync",
    syncing: "Syncing...",
    dataErrors: "Done, but the data has errors:",
    more: (count: number) =>
      `and ${n(count)} more (GET /api/validate lists all)`,
    invalid: (count: number) =>
      `Data files are invalid (${n(count)} error${s(count)}); writes are refused`,
    allPublished: "All published edits are in the review branch",
    onTheWay: (count: number) =>
      `Published; ${n(count)} edit${s(count)} on the way to the review branch`,
    mergeFailed:
      "The latest main version could not be merged: see the server log",
    never: "No sync yet",
    noErrors: "no validation errors",
    errors: (count: number) => `${n(count)} validation error${s(count)}`,
    last: (time: string, result: string) => `Last sync ${time}: ${result}`,
    statusFailed: (reason: string) => `Could not read the status: ${reason}`,
    failed: (reason: string) => `Sync failed: ${reason}`,
  },

  aboutPage: {
    title: "About Ultimate History",
    intro:
      "History is easier to remember when you know how things connect. This site shows persons, events and periods, and says in one sentence how each one relates to the others. Start page of the project: <home>ultimatehistory.org</home>.",
    look: "Look around",
    lookText:
      "The <b>Timeline</b> shows who lived when, and what happened. Select a bar to see its relations. The <b>List</b> has the full text of each note, with a graph of its neighbors. Use the filter at the top to see only one region, century or topic.",
    learn: "Learn it",
    learnText:
      "All of this is also a free deck for <anki>Anki</anki>, a flashcard program that shows you each card again just before you forget it. <deck>Get the deck</deck>.",
    mistake: "Found a mistake?",
    tellUs:
      "<tell>Tell us</tell>, without an account, or sign in with GitHub and suggest a correction. ",
    openSource:
      "The project is open source: you can also <issues>report it on GitHub</issues>, or <help>help to improve the content</help>.",
    rights:
      "Source code and data on <code>GitHub</code>. Text: <license>CC BY-SA 4.0</license>. Pictures: see “Source & license” of each note.",
    version: (version: string) => `Version ${version}`,
    development: "Development version",
  },

  privacyPage: {
    responsible: "Responsible for this site:",
    read: "When you read",
    readText:
      "You need no account. There are no cookies for readers, no statistics and no content from other servers. The layout of the page, the language and the contact that you write in a message are saved in your browser. Your browser sends its IP address, because the server needs it for the answer. The app does not store it.",
    feedback: "When you send feedback",
    feedbackText:
      "The server stores your text, the time, the note that it is about, and your contact if you write one. The contact is optional; the editors use it only to answer you. The server does not store your IP address. The address stays in memory for about a minute, so that nobody can send many messages at once. Only the editors of this site read your message. They delete it when they are done with it, at the latest after 12 months.",
    feedbackMail:
      "They also get it by e-mail, and delete that copy at the same time.",
    backups:
      "Backups can keep it for 30 more days. Please write no personal data that is not necessary.",
    signIn: "When you sign in to suggest or edit",
    signInText:
      "You sign in with GitHub. Your GitHub name and number are in a cookie in your browser for 30 days, or until you sign out. Your changes are in a draft on the server, with your GitHub name and number, until they are published, rejected or discarded. The editors read a draft only after you send it for review.",
    signInMail:
      "They then get an e-mail with your GitHub name and your message.",
    drafts:
      "A draft that you do not touch for 12 months is deleted. Published changes are public in the history of the project on GitHub, with your GitHub name. They stay there.",
    why: "Why, and your rights",
    whyText:
      "The reason is the legitimate interest to run this site and to correct its mistakes (Art. 6(1)(f) GDPR). You can ask what is stored about you, have it corrected or deleted, and object to its use: write to the address above. You can also complain to a data protection authority.",
  },

  cards: {
    title: (note: string) => `Anki cards of ${note}`,
    failed: "The cards cannot be loaded.",
    none: "Anki makes no card from this note.",
    count: (at: number, of: number) => `Card ${n(at)} of ${n(of)}:`,
    question: "question",
    answer: "answer",
    card: "Card",
    back: "‹ Back",
    backTitle: "Previous side (←)",
    nextTitle: "Next side (→)",
    showAnswer: "Show answer",
    next: "Next card ›",
  },

  changes: {
    newPicture: "New picture",
    meantime: "Published in the meantime:",
    relationTo: (title: string) => `Relation to ${title}`,
    deleted: "Deleted note",
    created: "New note",
  },

  confirmDelete: {
    title: "Confirm delete",
    text: (title: string) => `Delete “${title}”?`,
    incoming: (count: number) =>
      ` ${n(count)} relation(s) from other notes to it are deleted too.`,
    deleteNote: "Delete note",
  },

  draft: {
    bar: "Your changes",
    decided: "The editors looked at your changes.",
    unsent: (count: number) =>
      `You have ${n(count)} change${s(count)} that only you can see.`,
    seeDecision: "See the decision",
    reviewAndSend: "Review and send",
    draft: "Draft",
    inReview: "in review",
    reviewed: "reviewed",
    buttonTitle: "Your changes that are not published",
    title: "Your draft",
    keepMine: "Keep mine",
    discard: "Discard",
    discardMine: "Discard mine",
    decision: "Decision of the editors",
    outcome: (accepted: number, rejected: number) =>
      `<b>Reviewed:</b> ${n(accepted)} published, ${n(rejected)} not accepted. Thank you!`,
    ok: "OK",
    published: "Published. Everybody can see your changes now.",
    noneEditor:
      "There are no changes. What you edit is saved here, and only you can see it until you publish it.",
    noneGuest:
      "There are no changes. What you edit is saved here, and only you can see it until you send it to the editors.",
    sent: "The editors have your changes now. You see their decision here. To edit more, take the draft back.",
    onlyYou: "Only you can see these changes.",
    conflicts: "Somebody else changed the same. Decide each conflict first.",
    why: "What did you change, and why?",
    optional: "(optional)",
    source: "A source helps the editors.",
    takeBack: "Take back",
    publish: "Publish",
    send: "Send for review",
  },

  feedback: {
    title: "Send feedback",
    thanks: "Thank you! An editor will read your message.",
    about: "About",
    whole: "The whole note",
    message: "Your message",
    wrong: (title: string) =>
      `What is wrong or missing in “${title}”? A source helps.`,
    contact: "How can we reach you? (optional)",
    contactHint: "E-mail address or GitHub name",
    only: "Only the editors see this. Your browser keeps the contact for your next message.",
    send: "Send",
    noAnswer: "The server does not answer. Try again later.",
  },

  inbox: {
    filter: "Filter the messages",
    note: "Note",
    allNotes: "All notes",
    search: "Search the messages",
    selectAll: "Select all",
    select: "Select this message",
    selectHint: "Shift + click selects a range.",
    noMatch: "No message matches.",
    deleteSelected: (count: number) => `Delete selected (${n(count)})`,
    confirm: (count: number) =>
      count === 1
        ? "Delete this message? You cannot undo it."
        : `Delete ${n(count)} messages? You cannot undo it.`,
    button: "Feedback",
    title: "Feedback and suggestions",
    none: "Nothing is open.",
    open: "Open messages",
    contact: "Contact:",
    done: "Done",
    doneTitle: "Deletes this message",
    suggestionOf: (login: string) => `Suggestion of ${login}`,
    suggestion: "<b>Suggestion</b> of",
    accept: "Accept",
    reject: "Reject",
    answerTo: (login: string) => `Answer to ${login} (optional)`,
    decideMore: (count: number) => `Decide ${n(count)} more`,
    decide: (yes: number, no: number) => `Publish ${n(yes)}, reject ${n(no)}`,
  },

  editor: {
    simpleHint:
      "*italic*, **bold**, [link text](https://…), lines with - or 1. for a list",
    editAs: "Edit as",
    text: "Text",
    asText: "Edit as plain text with line breaks",
    onlyHtml: "This HTML has parts that only the HTML editor keeps",
    asHtml: "Edit the raw HTML",
    newCloze: "New cloze",
    newClozeTitle: "Hide the selected part on a new card (Ctrl+Shift+C)",
    sameCloze: "Same cloze",
    sameClozeTitle:
      "Hide the selected part on the same card as the last one (Ctrl+Shift+Alt+C)",
    clozeHint: "Select a part, then click. With a hint: {{c1::Rome::a city}}",
    preview: "Preview",
  },

  cloze: {
    needsNumber: (part: string) => `${part} needs a number: {{c1::answer}}`,
    needsColons: (part: string) =>
      `${part} needs two colons after the number: {{c1::answer}}`,
    isEmpty: (part: string) =>
      `${part} is empty: write the answer after the two colons`,
    nested:
      "A hidden part cannot be inside another one: close the first with }}",
    notClosed: "A hidden part is not closed with }}",
    notOpened: "There is a }} with no {{ before it",
    none: "Hide at least one part: select it and click “New cloze”",
  },

  pictures: {
    none: "No picture.",
    drop: "No picture. Drop an image here, choose a file or paste with Ctrl+V.",
    file: "Picture file",
    replace: "Replace picture",
    choose: "Choose picture",
    remove: "Remove picture",
    uploading: "Uploading…",
    needsSource: "Fill in Source & license for this picture.",
    format: "Only JPG or PNG pictures are allowed.",
    tooLarge: "The picture is larger than 10 MB.",
  },

  filter: {
    title: "Filters",
    noteTypes: "Note types",
    onlyType: (type: string, key: number) =>
      `Show only ${type}; several types can be on (${n(key)})`,
    of: (some: number, all: number) => `${n(some)} of ${n(all)}`,
    time: "Time",
    timeTitle: "Choose years or a period",
    tagsTitle: "Choose tags",
    todo: "To do",
    todoTitle: "Choose data gaps",
    status: (shown: number, total: number) =>
      `Filter on: ${n(shown)} of ${n(total)} shown, ${n(total - shown)} hidden`,
    active: "Active filters",
    remove: (label: string) => `Remove filter ${label}`,
    clear: "Clear",
    clearAll: "Clear filters",
    search: "Search and filter",
    placeholder: "Name, tag, period or years",
    placeholderKeys: "Name, tag, period or years: 1789-1815 (/)",
    clearText: "Clear the search text",
    instead: "Filter by this instead",
    matching: "Matching filters",
    type: "Type",
    searchTags: "Search tags",
    tagsHint: "About the choice of tags",
    tagsHint1: "Two tags of one group: notes with any of them.",
    tagsHint2: "Tags of different groups: notes with both.",
    noTag: "No tag matches.",
    from: "From",
    to: "To",
    show: "Show",
    yearExample: "500 BCE",
    yearsHint: "About the years",
    yearsHintText:
      "Write 1815, 44 BCE or 7 million BCE, or choose a period below.",
    periods: "Periods of history",
  },

  gaps: {
    "no-relations": "No relations",
    "missing-reverse": "Missing reverse relation",
    "free-slots": "Room on the card",
    "missing-english": "No English text",
    "missing-translation": "Missing translation",
    "old-translation": "Old translation",
  } satisfies Record<GapKind, string> as Record<GapKind, string>,
  gapHints: {
    "no-relations": "Notes without any relation",
    "missing-reverse":
      "Another note has a relation to these notes, but there is none back, and it is not marked as one-way",
    "free-slots":
      "An Anki card shows at most 5 important persons, events and periods each. These notes have free places and stored relations that could fill them: mark those with a star.",
    "missing-english":
      "Notes with a text that is only in another language. The English deck shows that text until somebody translates it",
    "missing-translation":
      "Notes with a text that has no translation into the language of the notes",
    "old-translation": "The English text changed after its translation",
  } satisfies Record<GapKind, string> as Record<GapKind, string>,

  translation: {
    title: "Translations",
    missing: "not translated",
    old: "English text changed",
    stillCorrect: "Still correct",
    stillCorrectTitle: "The translation is right for the new English text",
    label: (field: string, language: string) => `${field} (${language})`,
  },

  tagEditor: {
    add: "Add tag",
    remove: (tag: string) => `Remove tag ${tag}`,
    unknown: (tag: string) => `"${tag}" is not an unused tag of the vocabulary`,
  },

  relation: {
    groups: {
      person: "Persons",
      event: "Events",
      period: "Periods",
      card: "Questions about this note",
    } satisfies Record<GroupType, string> as Record<GroupType, string>,
    incoming: (title: string) => `${title} that relate to this note`,
    about: "About relations",
    aboutStar: (max: number) =>
      `Relations with a ★ are on the Anki card: at most ${n(max)} persons, events and periods each.`,
    aboutArrows:
      "→ goes from this note to the other one, ← is the relation back. They can have different texts.",
    room: "Important ones; the Anki card has room for this many",
    hasRoom: (count: number) =>
      `The card has room: ${n(count)} more relation${s(count)} can be important.`,
    newQuestion: "New question about this note:",
    self: "A note cannot relate to itself",
    already: (title: string) => `"${title}" is already related`,
    choose: "Choose a person, an event or a period from the list",
    notImportant: (max: number) =>
      `Added, but not as important: the card already has ${n(max)} of this type.`,
    oneWay: "One-way",
    oneWayTitle: "One-way on purpose: no reverse is needed",
    removeOneWay: (title: string) => `Remove the one-way mark: ${title}`,
    removeMark: "Remove this mark",
    reverseLabel: {
      to: (title: string) => `Description of the reverse to ${title}`,
      from: (title: string) => `Description of the reverse from ${title}`,
    },
    reverse: "Reverse description",
    createReverse: "Create reverse",
    createLabel: {
      to: (title: string) => `Create reverse to ${title}`,
      from: (title: string) => `Create reverse from ${title}`,
    },
    createTitle: {
      to: "Add the relation from this note back to that one",
      from: "Add the relation from that note back to this one",
    },
    keepOneWay: "Keep one-way",
    keepLabel: (title: string) => `Keep one-way: ${title}`,
    keepTitle: "No reverse relation is needed; do not list it as missing",
    descriptionOf: {
      to: (title: string) => `Description for ${title}`,
      from: (title: string) => `Description from ${title}`,
    },
    editDescription: {
      to: (title: string) => `Edit description for ${title}`,
      from: (title: string) => `Edit description from ${title}`,
    },
    important: (title: string) => `Important: ${title}`,
    importantTitle:
      "Important relations are on the Anki card (at most 5 persons, 5 events and 5 periods)",
    removeOnly: "Remove the relation → from this note; the relation ← stays",
    remove: "Remove this relation",
    removeLabel: (title: string) => `Remove relation to ${title}`,
    add: "Add relation",
    addTo: "Add relation to",
    alsoReverse: "Also add reverse",
    noteGone: "Note not found",
    relationGone: "Relation not found",
  },

  graphView: {
    title: "Neighborhood graph",
    important: "important",
    oneWay: "one-way",
    oneWayTitle: (from: string, to: string) => `One-way: ${from} → ${to}`,
    way: (from: string, to: string) => `${from} to ${to}`,
    noBack: "One-way: there is no relation back.",
    none: "No relations yet.",
    about: "About the graph",
    hint1: "Point at a note or tap it to read its relation.",
    hint2: "★ is an important relation: it is on the Anki card.",
    hint3: "An arrow in a circle is a one-way relation.",
  },

  time: {
    allTime: "All time",
    linear: "Linear",
    linearTitle: "Each year has the same width, so you can compare lengths (l)",
    log: "Log",
    logTitle:
      "All time since the formation of the Earth: each power of ten of years ago has the same width. Lengths cannot be compared by eye. (l)",
    ruler: "Ruler",
    rulerLabel: "Ruler:",
    about: "About the timeline",
    about1:
      "<b>Linear:</b> each year has the same width, so you can compare lengths. <b>Log:</b> old times are pressed together, as in the bar at the top, so all time fits on the screen.",
    about2:
      "Click a year on the ruler to center it. Drag anywhere to move. Ctrl and the mouse wheel, or two fingers, change the zoom.",
    about3: "?2 on a note: there are 2 questions about it.",
    barAbout: "About the bar with all time",
    bar1: "<b>All of time in one bar.</b> Each step to the left goes back 10 times further: 100 years ago, 1,000, 10,000, and so on to the formation of the Earth. Each step has about the same width, so recent centuries get much more room than their real share.",
    bar2: "On a true scale, if the bar were 1 km long, the last 5,000 years would be its last millimeter.",
    bar3: "The blue window shows the years that you see below. Drag it to move in time, or drag its edges to zoom. For the same number of years, it is narrower in older times.",
    bar3Touch:
      "The blue window shows the years that you see below. Drag it to move in time. For the same number of years, it is narrower in older times.",
    bar4: "The gray bars show where the notes are. Click near one to go to its note.",
    questions: (count: number) => `${n(count)} questions`,
    dot: {
      event: (count: number) => `${n(count)} events, zoom in`,
      person: (count: number) => `${n(count)} persons, zoom in`,
    },
    more: (count: number) => `and ${n(count)} more: click to zoom in`,
    /** Room for one more year on the strip of a phone. */
    shortYears: true as boolean,
    years: "Years",
    yearsTitle: "Click a year to center it, drag to move the timeline",
    zoom: "Zoom",
    zoomOut: "Zoom out",
    zoomOutTitle: "Zoom out (-)",
    zoomIn: "Zoom in",
    zoomInTitle: "Zoom in (+, Ctrl+wheel)",
    fit: "Fit",
    fitPeriod: (period: string) => `Fit ${period} to the window (0)`,
    fitAll: "Show all time (0)",
    fitHistory: "Show the recorded history of these notes (0)",
    axis: "Time axis",
    noMatch: "No note matches the filters.",
    undated: (count: number) => `${n(count)} not shown: no date`,
    hiddenByFilters: "Hidden by the filters",
    atRelated: "Shown at its related notes",
    noDate: "Not on the timeline: no date",
    born: (date: string) => `born ${date}`,
    died: (date: string) => `died ${date}`,
    until: (date: string) => `until ${date}`,
    clear: "Clear the selection (Esc)",
    next: "Next note in time",
    previous: "Previous note in time",
    nextTitle: "Next note in time (→)",
    previousTitle: "Previous note in time (←)",
    selected: "Selected note",
    showMore: "Show more about",
    showLess: "Show less",
    questionsAbout: "Questions about this note",
    related: (count: number) => `${n(count)} related`,
    oneWay: (count: number) => `, ${n(count)} one-way`,
    hidden: (count: number) => `, ${n(count)} hidden by the filters`,
    keep: "Click the note to keep it here.",
    jump: "Jump to it",
    jumpTitle: "Scroll the timeline to this note",
    onlyPeriod: "Only this period",
    onlyPeriodTitle: "Filter the notes by the years of this period",
    openTitle: "Open this note in the list (Enter or double-click)",
  },

  /** By the code of the server; without one, its English message is shown. */
  errors: {} as Record<string, string>,
};

export type Messages = typeof en;
