import { Html } from "./Html";
import type { Note, Relation } from "./lib/api";
import { editFields, fieldLabel, fieldValue } from "./lib/editor";
import { relationGroups, reverseOf } from "./lib/relations";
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
  const related = [
    ...[...groups.important, ...groups.other].map((r) => ({
      id: r.target_id,
      title: r.target_title,
      text: r.description,
    })),
    ...groups.incoming
      .filter((r) => !reverseOf(relations, r.source_guid, note.guid))
      .map((r) => ({
        id: r.source_id,
        title: r.source_title,
        text: `(about this note) ${r.description}`,
      })),
  ];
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
        <h3>Related ({related.length})</h3>
        <ul aria-label="Related">
          {related.map((r) => (
            <li key={r.id}>
              <a href={noteHash(r.id)}>{plainText(r.title)}</a>{" "}
              <small>{plainText(r.text)}</small>
            </li>
          ))}
        </ul>
      </section>
    </article>
  );
}
