import { useEffect, useState } from "react";
import { getStatus, type Status } from "./lib/api";

export function App() {
  const [status, setStatus] = useState<Status | null>(null);

  useEffect(() => {
    getStatus().then(setStatus, () => {
      setStatus(null);
    });
  }, []);

  return (
    <main>
      <h1>Ultimate History</h1>
      <p>{status ? `Revision ${String(status.revision)}` : "Connecting..."}</p>
    </main>
  );
}
