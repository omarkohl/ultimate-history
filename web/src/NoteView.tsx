import { CommentButton } from "./CommentButton";
import { Html } from "./Html";
import type { Note, Relation } from "./lib/api";
import { editFields, fieldLabel, fieldValue, shownValue } from "./lib/editor";
import {
  isAbout,
  relationGroups,
  reverseOf,
  type RelationGroup,
} from "./lib/relations";
import { PreviewButton } from "./PreviewButton";
import { RelationList, RelationsTitle } from "./RelationList";
import { Way } from "./Way";
import { noteHash } from "./lib/route";
import { plainText, titleOf, withoutCloze } from "./lib/text";
import type { TagNames } from "./lib/tags";
import { messages } from "./lib/messages";

interface Props {
  note: Note | null;
  relations: Relation[];
  tagNames: TagNames;
  byGuid: Map<string, Note>;
  onFeedback: ((part: string | null) => void) | null;
}

/** The note for visitors: only what is filled in, and nothing to click by mistake. */
export function NoteView({
  note,
  relations,
  tagNames,
  byGuid,
  onFeedback,
}: Props) {
  const m = messages();
  if (note === null) {
    return <p>{m.selectNote}</p>;
  }
  const groups = relationGroups(relations, byGuid, note.guid);
  const way = (r: Relation | undefined) => {
    if (!r) {
      return null;
    }
    const to = r.source_guid === note.guid;
    return (
      <Way
        here={plainText(to ? r.source_title : r.target_title)}
        other={plainText(to ? r.target_title : r.source_title)}
        direction={to ? "to" : "from"}
      >
        <p>{plainText(r.description)}</p>
      </Way>
    );
  };
  const cards = groups.incoming.filter(isAbout);
  const others = groups.incoming.filter((g) => !isAbout(g));
  const incoming = (g: RelationGroup) => (
    <RelationList key={g.type} group={g} incoming>
      {g.relations.map((r) => (
        <li key={r.source_guid}>
          <span className="lead" />
          <div>
            <a href={noteHash(r.source_id)}>{plainText(r.source_title)}</a>
            {way(r)}
          </div>
        </li>
      ))}
    </RelationList>
  );

  return (
    <article>
      <h2>{titleOf(note)}</h2>
      {note.picture && (
        <section className="picture" aria-label={m.picture}>
          <img
            src={`/media/${encodeURIComponent(note.picture)}?v=${note.version}`}
            alt={note.picture_alt}
          />
        </section>
      )}
      <dl>
        {editFields(note.type)
          .filter((f) => f !== "name" && fieldValue(note, f) !== "")
          .map((field) => (
            <div key={field}>
              <dt>
                {fieldLabel(field, note.type)}
                {onFeedback && (
                  <CommentButton
                    label={fieldLabel(field, note.type)}
                    onClick={() => {
                      onFeedback(field);
                    }}
                  />
                )}
              </dt>
              <dd>
                <Html
                  html={withoutCloze(
                    shownValue(field, fieldValue(note, field)),
                  )}
                />
              </dd>
            </div>
          ))}
      </dl>
      <div className="tag-editor" role="group" aria-label={m.tags}>
        <ul>
          {note.tags.map((t) => (
            <li key={t}>
              {(tagNames.get(t) ?? t)
                .split("::")
                .slice(1)
                .join(" ")
                .replaceAll("_", " ")}
            </li>
          ))}
        </ul>
      </div>
      <section aria-label={m.relations} className="relations">
        <RelationsTitle />
        {groups.outgoing.map((g) => (
          <RelationList key={g.type} group={g}>
            {g.relations.map((r) => (
              <li key={r.target_guid}>
                <span
                  className="lead star"
                  title={r.important ? m.important : ""}
                >
                  {r.important && "★"}
                </span>
                <div>
                  <a href={noteHash(r.target_id)}>
                    {plainText(r.target_title)}
                  </a>
                  {way(r)}
                  {way(reverseOf(relations, note.guid, r.target_guid))}
                </div>
              </li>
            ))}
          </RelationList>
        ))}
        {cards.map(incoming)}
        {others.length > 0 && <h3>{m.oneWayHeading}</h3>}
        {others.map(incoming)}
      </section>
      <div className="note-actions">
        {onFeedback && (
          <button
            type="button"
            onClick={() => {
              onFeedback(null);
            }}
          >
            {m.reportMistake}
          </button>
        )}
        <PreviewButton note={note} title={titleOf(note)} />
      </div>
    </article>
  );
}
