import { useDialogFocus } from "./hooks";
import { helpRows, type Action } from "./lib/keymap";
import { messages } from "./lib/messages";

interface Props {
  allowed: (action: Action) => boolean;
  onClose: () => void;
}

export function Help({ allowed, onClose }: Props) {
  const dialog = useDialogFocus();
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={messages().keys.title}
      >
        <table>
          <tbody>
            {helpRows(allowed).map((r) => (
              <tr key={r.keys}>
                <th scope="row">
                  <kbd>{r.keys}</kbd>
                </th>
                <td>{r.description}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
