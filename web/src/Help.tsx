import { useDialogFocus } from "./hooks";
import { helpRows } from "./lib/keymap";

export function Help({ onClose }: { onClose: () => void }) {
  const dialog = useDialogFocus();
  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        ref={dialog}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Keyboard shortcuts"
      >
        <table>
          <tbody>
            {helpRows().map((r) => (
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
