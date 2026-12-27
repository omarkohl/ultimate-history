import { StrictMode, useEffect } from "react";
import { createRoot } from "react-dom/client";
import { useStore } from "zustand";
import { App } from "./App";
import { firstLanguage, languageStore } from "./lib/language";
import "./style.css";

const root = document.getElementById("root");
if (!root) {
  throw new Error("missing #root element");
}
languageStore.setState({
  ui: firstLanguage(
    window.location.search,
    window.localStorage,
    navigator.languages,
  ),
});

/** A new key makes the app read all of its texts again. */
function Localized() {
  const ui = useStore(languageStore, (s) => s.ui);
  useEffect(() => {
    document.documentElement.lang = ui;
  }, [ui]);
  return <App key={ui} />;
}

createRoot(root).render(
  <StrictMode>
    <Localized />
  </StrictMode>,
);
