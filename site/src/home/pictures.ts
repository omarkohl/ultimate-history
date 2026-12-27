import type { ImageMetadata } from "astro";
import type { Language } from "../lib/language";

const files = import.meta.glob<{ default: ImageMetadata }>(
  [
    "../assets/*.png",
    "../assets/home/**/*.webp",
    "../../../docs/imgs/{person-picture-to-name,person-related-event,qa}-*.png",
  ],
  { eager: true },
);

export interface Themes {
  light: ImageMetadata;
  dark: ImageMetadata;
}

function file(path: string): ImageMetadata {
  const found = files[path];
  if (!found) {
    throw new Error(`no picture ${path}`);
  }
  return found.default;
}

/** A picture of the app. */
export function screen(language: Language, name: "timeline" | "phone"): Themes {
  const path = (theme: string) =>
    language === "en"
      ? `../assets/${name}-${theme}.png`
      : `../assets/home/${language}/${name}-${theme}.webp`;
  return { light: file(path("light")), dark: file(path("dark")) };
}

/** The two sides of a card; the README shows the English ones too. */
export function sides(language: Language, name: string) {
  const side = (number: string, title: string): Themes => {
    const english = `../../../docs/imgs/${name}-${number}-${title}`;
    const own = `../assets/home/${language}/${name}-${title}`;
    return language === "en"
      ? { light: file(`${english}.png`), dark: file(`${english}-dark.png`) }
      : { light: file(`${own}-light.webp`), dark: file(`${own}-dark.webp`) };
  };
  return { question: side("01", "question"), answer: side("02", "answer") };
}
