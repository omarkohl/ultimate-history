# Ultimate History

The aim of this project is collaborating in the creation of high quality, free and open source Anki decks on the topic of human history.

[Anki](https://apps.ankiweb.net/) is open-source [spaced repetition](https://en.wikipedia.org/wiki/Spaced_repetition) software available for Windows, macOS, Linux, Android and iOS. Check the [Anki installations instructions](https://apps.ankiweb.net/#downloads). Spaced repetition is an improvement over classic _flashcards_ that allows for more flexible and efficient learning.

The underlying idea of this project is to view history as a **graph of events and people** who are connected. The Anki cards not only query you about individual events and people but also about the **relationships** between them.

<p>
  <a href="https://app.ultimatehistory.org/#/timeline/S3I9QVBfZGp1UA"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/relations-dark.webp">
    <img src="docs/imgs/relations-light.webp" width="70%" alt="The timeline of the web app with the filter Americas, North. Abraham Lincoln is selected, with lines to related people and events, for example Frederick Douglass and the American Civil War">
  </picture></a>
  <a href="https://ultimatehistory.org/docs/cards/"><picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/person-related-person-02-answer-dark.png">
    <img src="docs/imgs/person-related-person-02-answer.png" width="27%" alt="The Anki card about the same relations: Abraham Lincoln and his related people, each with a reason">
  </picture></a>
</p>

Left: how Abraham Lincoln relates to other people and events in North America, in the [web app](https://app.ultimatehistory.org). Right: the same relations on an Anki card.

Project site: [ultimatehistory.org](https://ultimatehistory.org) ([user guide](https://ultimatehistory.org/docs/))

## Screenshots

<div class="grid" markdown>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/person-picture-to-name-01-question-dark.png">
      <img src="docs/imgs/person-picture-to-name-01-question.png" width="400" alt="Person card example">
    </picture>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/event-name-to-summary-01-question-dark.png">
      <img src="docs/imgs/event-name-to-summary-01-question.png" width="400" alt="Event card example">
    </picture>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/qa-01-question-dark.png">
      <img src="docs/imgs/qa-01-question.png" width="400" alt="Q&A card example">
    </picture>
    <picture>
      <source media="(prefers-color-scheme: dark)" srcset="docs/imgs/person-related-event-01-question-dark.png">
      <img src="docs/imgs/person-related-event-01-question.png" width="400" alt="Person to related event example">
    </picture>
</div>

[View all card types](https://ultimatehistory.org/docs/cards/)

## Deck Installation & Update

The user guide says how to [install](https://ultimatehistory.org/docs/install/) and [update](https://ultimatehistory.org/docs/update/) the deck.

## Learning with this Deck

See the [study tips](https://ultimatehistory.org/docs/study/) and how to [choose a topic](https://ultimatehistory.org/docs/topics/).

## Web App

A web app shows the deck as a graph and a timeline. See [docs/hosting.md](docs/hosting.md) to run it with Docker.

## Contributing

Want to add historical figures, events, or improve existing cards? You can [suggest a change in the web app](https://ultimatehistory.org/docs/contribute/). See [CONTRIBUTING.md](CONTRIBUTING.md) for the details and the other ways.

## Changelog

See [CHANGELOG.md](CHANGELOG.md) for the changes of the deck and [CHANGELOG-APP.md](CHANGELOG-APP.md) for those of the app.

## Development

See [docs/development.md](docs/development.md) for technical details on development and releasing new versions.

## Inspiration & Credits

The note templates, the name and the general idea of collaboratively editing
high quality Anki decks are based on [Ultimate
Geography](https://github.com/anki-geo/ultimate-geography).

## License

This project uses a dual licensing approach:

- **Code** (Python scripts, templates, build tools): [MIT License](LICENSE-CODE)
- **Content** (historical data, text, card content): [CC BY-SA 4.0](LICENSE-CONTENT)

Third-party content such as images whose source is indicated on the Anki notes is not covered by these licenses and remains subject to its original copyright and licensing terms.
