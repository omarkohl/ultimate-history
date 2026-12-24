# Learning Recommendations

## Modifications

**DO NOT MODIFY** the content of the cards if you want to update the decks with improvements by the Ultimate History maintainers. The only exception is if you use the `CrowdAnki` plugin AND you only modify the personal fields. See the [installation and update](./installation.md) instructions for details.

If you have improvements for the decks please contribute them as described in the [contribution documentation](../CONTRIBUTING.md).

What you CAN do is adding new cards (notes) using the existing UH note types, even keeping them in the same deck.

## Settings

We strongly recommended that you enable **Burying** in the deck options. Otherwise the initial learning is too easy because you remember too much from a sibling card. A few weeks later you are then more likely to fail those cards.

!["Deck options / Burying"](imgs/options-burying.png)

We also recommend, albeit less strongly, that you randomize as much as possible to ensure that successful recall is due to strong memory connections and not due to overlap between cards from the same note. For example these are some suitable settings:

!["Deck options / Display Order"](imgs/options-display-order.png)

## Rating Cards

### Focus on the Main Question
Each card asks one specific thing, even though the back may show additional context information. Only mark a card incorrect if you get that **one specific thing** wrong—the extra context is there to help you build connections, not to test you.

For example when the card asks what a person is **known for**, it does **NOT** matter whether you remember their birth and death date.

<div class="grid" markdown>
    <img src="imgs/person-name-to-knownfor-01-question.png" width="300" alt="Person - Name to Known For - Question">
    <img src="imgs/person-name-to-knownfor-02-answer.png" width="300" alt="Person - Name to Known For - Answer">
</div>

### Related Events, People and Periods
When a card asks about related events, people or periods, you only need to name **one** correct example, not all of them. The goal is to build connections between concepts, not memorize exhaustive lists.

For example:

<div class="grid" markdown>
    <img src="imgs/event-to-related-person-01-question.png" width="300" alt="Event - Name to Related Person - Question">
    <img src="imgs/event-to-related-person-02-answer.png" width="300" alt="Event - Name to Related Person - Answer">
</div>

### Date Precision
Dates in the deck are as exact as the sources allow: `18 June 1815`, `June 1815`, `1815`, or `c. 1760` for an estimate. **You choose how precise your answer must be.** Decide it **before** reviewing and be consistent:
- **Exact dates** (e.g., 4 July 1776), if the card has one
- **Year** (e.g., 1776), a good default
- **Decade** (e.g., 1770s)
- **Half-century** (e.g., late 18th century)

For an estimate (`c.`), a near answer is correct: the real date is not known.

Rate your answers according to your chosen precision level. Be honest with yourself—consistency matters more than perfection.

## Study Strategy

### Use Filtered Decks
Create filtered decks by **region and period** to:
- Build strong mental networks between related events
- Understand regional context and connections
- Develop a coherent narrative within each time period

For example to learn only new cards for Europe in the 19th century: `tag:UH::Period::19th\_Century tag:UH::Region::Europe is:new`

Read more about filtered decks in the [Anki documentation](https://docs.ankiweb.net/filtered-decks.html).

!["Filtered deck creation screen"](imgs/filtered-deck.png)

### Transition to Mixed Review
Once cards enter regular review (after initial learning), it's fine to mix all cards together. By then, you'll have built the foundational connections through your filtered deck study.
