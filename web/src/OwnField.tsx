import type { ComponentProps } from "react";
import { Field } from "./Field";
import { useLanguage } from "./hooks";
import { shownText } from "./lib/content";
import { editedField, fieldLabel } from "./lib/editor";

type Props = Omit<ComponentProps<typeof Field>, "label" | "fallback">;

/** A field in the language of the app; a save changes only the text in it. */
export function OwnField({ note, field, ...props }: Props) {
  const language = useLanguage();
  return (
    <div>
      <Field
        {...props}
        note={note}
        field={editedField(field, language)}
        label={fieldLabel(field, note.type)}
        fallback={shownText(note, field, language)}
      />
    </div>
  );
}
