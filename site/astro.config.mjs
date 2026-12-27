import starlight from "@astrojs/starlight";
import { defineConfig } from "astro/config";
import { PREVIEW } from "./src/preview.mjs";

const page = (label, slug) => ({ label, slug });

export default defineConfig({
  site: "https://ultimatehistory.org",
  devToolbar: { enabled: false },
  // The pictures of the deck are in ../src/media.
  vite: { server: { fs: { allow: [".."] } } },
  integrations: [
    starlight({
      title: "Ultimate History",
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
        page("Overview", "docs"),
        {
          label: "Get the deck",
          items: [
            page("Install", "docs/install"),
            page("Update", "docs/update"),
            page("From 0.4.0 to 0.5.0", "docs/update-to-0-5"),
            page("Use CrowdAnki", "docs/crowdanki"),
          ],
        },
        {
          label: "Learn",
          items: [
            page("Study tips", "docs/study"),
            page("Choose a topic", "docs/topics"),
            page("All card types", "docs/cards"),
          ],
        },
        {
          label: "Contribute",
          items: [
            page("Correct a mistake", "docs/corrections"),
            page("Suggest a change", "docs/contribute"),
          ],
        },
        {
          label: "Help",
          items: [page("Solve problems", "docs/help")],
        },
      ],
    }),
  ],
});
