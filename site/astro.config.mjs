import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://ultimatehistory.org",
  devToolbar: { enabled: false },
  // The pictures of the deck are in ../src/media.
  vite: { server: { fs: { allow: [".."] } } },
});
