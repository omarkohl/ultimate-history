import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { PREVIEW } from "./src/preview.mjs";

const page = (label, slug, de, es) => ({
  label,
  slug,
  translations: { de, es },
});

export default defineConfig({
  site: "https://ultimatehistory.org",
  devToolbar: { enabled: false },
  // The pictures of the deck are in ../src/media.
  vite: { server: { fs: { allow: [".."] } } },
  integrations: [
    starlight({
      title: "Ultimate History",
      defaultLocale: "root",
      locales: {
        root: { label: "English", lang: "en" },
        de: { label: "Deutsch", lang: "de" },
        es: { label: "Español", lang: "es" },
      },
      logo: { src: "./public/favicon.svg", alt: "" },
      favicon: "/favicon.svg",
      customCss: [
        "@fontsource/libre-caslon-condensed/latin-600.css",
        "@fontsource-variable/instrument-sans/wght.css",
        "./src/docs.css",
      ],
      components: { SocialIcons: "./src/components/DocsNav.astro" },
      head: Object.entries(PREVIEW).map(([property, content]) => ({
        tag: "meta",
        attrs: { property, content },
      })),
      editLink: {
        baseUrl: "https://github.com/omarkohl/ultimate-history/edit/main/site/",
      },
      sidebar: [
        page("Overview", "docs", "Überblick", "Resumen"),
        {
          label: "Get the deck",
          translations: { de: "Deck holen", es: "Conseguir el mazo" },
          items: [
            page("Install", "docs/install", "Installieren", "Instalar"),
            page("Update", "docs/update", "Aktualisieren", "Actualizar"),
            page(
              "From 0.4.0 to 0.5.0",
              "docs/update-to-0-5",
              "Von 0.4.0 auf 0.5.0",
              "De 0.4.0 a 0.5.0",
            ),
            page(
              "Use CrowdAnki",
              "docs/crowdanki",
              "CrowdAnki verwenden",
              "Usar CrowdAnki",
            ),
          ],
        },
        {
          label: "Learn",
          translations: { de: "Lernen", es: "Aprender" },
          items: [
            page(
              "Study tips",
              "docs/study",
              "Lerntipps",
              "Consejos de estudio",
            ),
            page(
              "Choose a topic",
              "docs/topics",
              "Ein Thema wählen",
              "Elegir un tema",
            ),
            page(
              "All card types",
              "docs/cards",
              "Alle Kartentypen",
              "Todos los tipos de tarjeta",
            ),
          ],
        },
        {
          label: "Contribute",
          translations: { de: "Mitmachen", es: "Participar" },
          items: [
            page(
              "Correct a mistake",
              "docs/corrections",
              "Einen Fehler korrigieren",
              "Corregir un error",
            ),
            page(
              "Suggest a change",
              "docs/contribute",
              "Eine Änderung vorschlagen",
              "Proponer un cambio",
            ),
          ],
        },
        {
          label: "Help",
          translations: { de: "Hilfe", es: "Ayuda" },
          items: [
            page(
              "Solve problems",
              "docs/help",
              "Probleme lösen",
              "Resolver problemas",
            ),
          ],
        },
      ],
    }),
  ],
});
