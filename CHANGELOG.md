# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added
- Taiwan before 1895 and since 1949: 19 notes in all four languages, from Dutch Formosa, Koxinga and the Mudan Incident to the
  White Terror, the Taiwan Miracle, TSMC and the Sunflower Movement, with questions about the rulers of Taiwan, the three
  Strait crises, "one China" and the status quo
- Modern China and Taiwan: 64 notes in all four languages, from the Treaty of Shimonoseki and Taiwan under Japanese rule to
  the Chinese Civil War, martial law in Taiwan, its democratization and Tsai Ing-wen, with questions about Chinese and
  Taiwanese nationalism
- Chinese names in traditional characters with their romanizations, in the new notes and for Chiang Kai-shek
  and Sun Yat-sen

### Fixed
- The picture of Tycho Brahe no longer shows his name

## [0.6.0] - 2026-12-27

A normal import updates the notes of 0.5.0. From 0.4.0 or older, follow the
[steps for this update](https://ultimatehistory.org/docs/update-to-0-5/), one time only.

### Added
- A German, a Portuguese and a Spanish deck, also on AnkiWeb. They can be next to the English one in a collection
- The 16th century: 24 persons, 19 events, 3 periods and 5 questions, from Martin Luther to the fall of the Aztecs and the
  unification of Japan

### Changed
- The files for CrowdAnki are a ZIP file of each release. They are no longer in the Git repository
- The cards use the normal font of each system instead of Verdana
- The link of an English card always opens the app in English, also in a browser with another language

### Fixed
- Links are readable in night mode, also on Android
- Some relations described the wrong person, and Commodus was the only son of Faustina who survived to adulthood
- Five, not six, conspirators were executed for the assassination of Alexander II

### Removed
- The font file `_GentiumPlus-Regular.ttf` (0.9 MB): no card used it

## [0.5.0] - 2026-12-25

**A normal import does not update the notes of 0.4.0, because the note types have new fields.** Follow the
[steps for this update](https://ultimatehistory.org/docs/update-to-0-5/),
one time only. You keep your learning progress.

### Added
- Dates can be exact (`18 June 1815`) or have a month (`June 1815`); `c.` marks an estimated year, month or day
- Exact dates for 200 persons and events
- 59 relations, mainly for persons and events that had few; 210 more stored relations are on the cards
- Date cards remind you that you choose the precision of your answer
- Between the wars: Weimar Republic, League of Nations, Turkish War of Independence, Treaty of Lausanne, Formation of the Soviet Union, March on Rome, Beer Hall Putsch, Locarno Treaties, Great Depression, Japanese Invasion of Manchuria, Appointment of Hitler as Chancellor, New Deal, Great Purge, Second Italo-Ethiopian War, Spanish Civil War, Second Sino-Japanese War, Anschluss, Munich Agreement, Kristallnacht, Molotov–Ribbentrop Pact
- World War II: World War II, Battle of France, Battle of Britain, Operation Barbarossa, Attack on Pearl Harbor, The Holocaust, Battle of Stalingrad, Normandy Landings, Yalta Conference, Atomic Bombings of Hiroshima and Nagasaki
- Leaders of that time: Joseph Stalin, Benito Mussolini, Adolf Hitler, Gustav Stresemann, Franklin D. Roosevelt, Hirohito, Chiang Kai-shek, Haile Selassie, Francisco Franco, Neville Chamberlain, Winston Churchill, Charles de Gaulle, Georgy Zhukov, Dwight D. Eisenhower, Harry S. Truman
- 18th century: Seven Years' War, American Revolutionary War, Declaration of Independence of the United States, Haitian Revolution, Voltaire, Jean-Jacques Rousseau, Frederick the Great, Catherine the Great, George Washington, Lafayette, Toussaint Louverture
- Modern East Asia: Meiji Restoration, Xinhai Revolution, Emperor Meiji, Sun Yat-sen
- Roman Republic: Hannibal, Scipio Africanus, Second Punic War, Third Punic War, Spartacus, Third Servile War, Julius Caesar, Pompey, Cicero, Mark Antony, Cleopatra, Gallic Wars, Caesar's Civil War, Assassination of Julius Caesar, Battle of Actium
- Roman Empire: Augustus, Battle of the Teutoburg Forest, Tiberius, Jesus of Nazareth, Claudius, Nero, Seneca the Younger, Great Fire of Rome, First Jewish–Roman War, Vespasian, Eruption of Mount Vesuvius, Trajan, Hadrian, Septimius Severus, Crisis of the Third Century, Diocletian, Constantine the Great, Battle of the Milvian Bridge, Edict of Milan, First Council of Nicaea, Theodosius I, Augustine of Hippo, Sack of Rome by the Visigoths, Fall of the Western Roman Empire
- Thirty Years' War and Louis XIV: Second Defenestration of Prague, Thirty Years' War, Gustavus Adolphus, Cardinal Richelieu, Peace of Westphalia, Louis XIV, Revocation of the Edict of Nantes, Battle of Vienna
- England in the 17th century: English Civil War, Execution of Charles I, Oliver Cromwell, Glorious Revolution, William III of Orange, John Locke
- Scientific Revolution: Johannes Kepler, Galileo Galilei, Trial of Galileo, René Descartes, Isaac Newton, Publication of Newton's Principia
- More of the 17th century: Henry IV of France, Edict of Nantes, Louis XIII, Cardinal Mazarin, Ferdinand II (Holy Roman Emperor), Albrecht von Wallenstein, Battle of Lützen, John III Sobieski, William Shakespeare, James VI and I, Gunpowder Plot, Voyage of the Mayflower, Charles I of England, Thomas Hobbes, Stuart Restoration, Charles II of England, Great Fire of London, James II of England
- Around 1700: Gottfried Wilhelm Leibniz, Peter the Great, Great Northern War, War of the Spanish Succession, Johann Sebastian Bach, Maria Theresa
- Japan: Battle of Sekigahara, Tokugawa Ieyasu
- 11 questions and 9 cloze cards that connect existing notes: causes, sequences and differences, from the first hominins to World War II
- Events can have a picture, on the backs of their cards. The event note type has a new field `Picture`.
- 28 periods of history and prehistory, from the Hadean to the Cold War (Pax Romana, Victorian Era, Age of Enlightenment and Classical period (music) were events before), with cards for their dates and meaning, one important person, one important event, and one period before, after or around them (new note type)
- Pictures for 144 events and 27 periods, with a description, the source and the license
- Persons, events and questions can relate to periods; the backs of the person and event cards show them (new fields `Related Period 1` to `5`)
- The back of each card has a link to its note on [app.ultimatehistory.org](https://app.ultimatehistory.org), where you can see all its relations and correct it (new field `ID` in all note types)

### Changed
- Each relation is important or not; the important ones are on the cards
- Period tags follow a fixed rule (persons: from the age of 20); 24 notes changed
- Corrected facts in more than 20 notes and several relations, for example the origin of "They shall not pass" and Cavour's role at the Congress of Paris
- Specific region tags and theme tags for 143 notes

### Development
- Periods are also time filters and bars on the timeline of the web app
- Log scale on the timeline: all time since the formation of the Earth
- The normal scale of the timeline is true to length; a strip with all time leads to any year without a change of the zoom
- Preview of the Anki cards of a note in the web app
- Cloze notes: buttons to hide a part, a check of the format before saving, and lists in the text editor
- Neo4j and its scripts removed; a local web app with an HTTP API replaces them
- The web app can be hosted: visitors browse, listed GitHub users edit (docs/hosting.md)
- Visitors of the web app can read what it is, and find the source code and the license
- Project site for ultimatehistory.org (site/), with the user guide: how to install, update and study, with search

## [0.4.0] - 2026-01-20

### Added
- Ancient Rome: Marcus Aurelius, Antoninus Pius, Lucius Verus, Faustina the Younger, Lucilla, Bruttia Crispina, Commodus, Epictetus, Pax Romana, Antonine Plague, Marcomannic Wars
- Classical composers: Wolfgang Amadeus Mozart, Franz Schubert
- WWI: World War I, Battle of Tannenberg, First Battle of the Marne, Battle of Verdun, Battle of the Somme, Gallipoli Campaign, German Spring Offensive (Kaiserschlacht), Armistice of 11 November 1918
- WWI leaders: Wilhelm II, Theobald von Bethmann Hollweg, Erich von Falkenhayn, Paul von Hindenburg, Erich Ludendorff, Helmuth von Moltke the Younger, Alfred von Tirpitz, Ferdinand Foch, Philippe Pétain, Douglas Haig, David Lloyd George, Georges Clemenceau, Woodrow Wilson, John J. Pershing, Gavrilo Princip
- WWI diplomatic buildup: Franco-Russian Alliance (1894), Entente Cordiale (1904), Anglo-Russian Entente (1907), First Moroccan Crisis, Bosnian Crisis, Second Moroccan Crisis, Balkan Wars, July Crisis
- Russian Revolution: Russian Revolution of 1905, February Revolution, October Revolution, Vladimir Lenin, Leon Trotsky, Alexander Kerensky, Alexandra Feodorovna (Alix of Hesse), Grigori Rasputin, Treaty of Brest-Litovsk, Russian Civil War, Execution of the Romanovs
- Post-WWI: Paris Peace Conference, Treaty of Versailles, Mustafa Kemal Atatürk
- Early 20th century diplomacy: Edward VII, Russo-Japanese War, Dismissal of Bismarck
- Pronunciations for many names

### Changed
- Improved relationships for many existing persons and events
- Cleaned up region tags (consolidated Americas regions)

### Development
- Neo4j integration improvements: tag support, picture field support
- Enhanced entity-manager skill documentation
- Added historical accuracy policy
- Added ADR explaining Neo4j choice

## [0.3.0] - 2025-12-31

### Added
- Prehistoric hominins: Toumaï, Lucy, Taung Child, Mrs Ples, Zinj, Homo habilis, Turkana Boy
- French Revolution figures: Georges Danton, Jean-Paul Marat, Maximilien Robespierre, Marie Antoinette, Louis XVI
- French Revolution events: Storming of the Bastille, Reign of Terror, Thermidorian Reaction

### Changed
- Cards now display source/license information and tags on the back
- Date of death only shown when available (instead of showing empty dash)
- Improved and expanded information for many existing persons and events
- Image source links now clickable
- Fixed some incorrect tags on persons

### Development
- Added Neo4j integration for querying and managing historical data
- Added image validation script
- Renamed all images to consistent naming convention

## [0.2.1] - 2025-12-09

### Fixed
- Missing image for Robert Stephenson

## [0.2.0] - 2025-12-08

### Added
- License information
- Missing person images with proper attribution
- Installation and update instructions
- Learning tips documentation
- Contributing documentation
- Tags to notes for better organization

### Changed
- Deck renamed from "Ultimate History | 19th Century" to "Ultimate History" to reflect broader scope
- Improved and extended event data
- Improved person data with missing information
- Improved README

## [0.1.0] - 2025-12-03

### Added
- Initial release

[Unreleased]: https://github.com/omarkohl/ultimate-history/compare/v0.6.0...HEAD
[0.6.0]: https://github.com/omarkohl/ultimate-history/compare/v0.5.0...v0.6.0
[0.5.0]: https://github.com/omarkohl/ultimate-history/compare/v0.4.0...v0.5.0
[0.4.0]: https://github.com/omarkohl/ultimate-history/compare/v0.3.0...v0.4.0
[0.3.0]: https://github.com/omarkohl/ultimate-history/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/omarkohl/ultimate-history/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/omarkohl/ultimate-history/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/omarkohl/ultimate-history/releases/tag/v0.1.0
