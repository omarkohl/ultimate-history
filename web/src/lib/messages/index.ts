import type { Language } from "../language";
import { de } from "./de";
import { en, type Messages } from "./en";
import { es } from "./es";

export const CATALOGS: Record<Language, Messages> = { en, de, es };
