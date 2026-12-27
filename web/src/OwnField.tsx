import type { ComponentProps } from "react";
import { Field } from "./Field";
import { useLanguage } from "./hooks";
import { englishLabel } from "./lib/content";
import { editedField, fieldLabel, fieldValue } from "./lib/editor";

type Props = Omit<ComponentProps<typeof Field>, "label" | "fallback">;

/** A field in the language of the app; a save changes only the text in it. */
export function OwnField({ note, field, ...props }: Props) {
  const language = useLanguage();
  const own = editedField(note, field, language);
  const label = fieldLabel(field, note.type);
  return (
    <div>
      <Field
        {...props}
        note={note}
        field={own}
        label={own === field ? englishLabel(label, field) : label}
        fallback={fieldValue(note, field)}
      />
    </div>
  );
}
