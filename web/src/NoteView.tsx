import { Html } from "./Html";
import type { Note, Relation } from "./lib/api";
import { editFields, fieldLabel, fieldValue } from "./lib/editor";
import { relationGroups, reverseOf } from "./lib/relations";
import { RelationList } from "./RelationList";
import { noteHash } from "./lib/route";
import { plainText, titleOf, withoutCloze } from "./lib/text";

interface Props {
  note: Note | null;
  relations: Relation[];
  byGuid: Map<string, Note>;
}

/** The note for visitors: only what is filled in, and nothing to click by mistake. */
export function NoteView({ note, relations, byGuid }: Props) {
  if (note === null) {
    return <p>Select a note.</p>;
  }
  const groups = relationGroups(relations, byGuid, note.guid);
  const incoming = groups.incoming
    .map((g) => ({
      ...g,
      relations: g.relations.filter(
        (r) => !reverseOf(relations, r.source_guid, note.guid),
      ),
    }))
    .filter((g) => g.relations.length > 0);
  return (
    <article>
      <h2>{titleOf(note)}</h2>
      {note.picture && (
        <section className="picture" aria-label="Picture">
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
              <dt>{fieldLabel(field, note.type)}</dt>
              <dd>
                <Html html={withoutCloze(fieldValue(note, field))} />
              </dd>
            </div>
          ))}
      </dl>
      <div className="tag-editor" role="group" aria-label="Tags">
        <ul>
          {note.tags.map((t) => (
            <li key={t}>
              {t.split("::").slice(1).join(" ").replaceAll("_", " ")}
            </li>
          ))}
        </ul>
      </div>
      <section aria-label="Relations" className="relations">
        <h3>Relations</h3>
        {groups.outgoing.map((g) => (
          <RelationList key={g.type} group={g}>
            {g.relations.map((r) => (
              <li key={r.target_guid}>
                <span
                  className="lead star"
                  title={r.important ? "Important: on the Anki card" : ""}
                >
                  {r.important && "★"}
                </span>
                <div>
                  <a href={noteHash(r.target_id)}>
                    {plainText(r.target_title)}
                  </a>
                  <p>{plainText(r.description)}</p>
                </div>
              </li>
            ))}
          </RelationList>
        ))}
        {incoming.length > 0 && <h3>From other notes to this one</h3>}
        {incoming.map((g) => (
          <RelationList key={g.type} group={g} incoming>
            {g.relations.map((r) => (
              <li key={r.source_guid}>
                <span className="lead" aria-hidden="true">
                  ←
                </span>
                <div>
                  <a href={noteHash(r.source_id)}>
                    {plainText(r.source_title)}
                  </a>
                  <p>{plainText(r.description)}</p>
                </div>
              </li>
            ))}
          </RelationList>
        ))}
      </section>
    </article>
  );
}
