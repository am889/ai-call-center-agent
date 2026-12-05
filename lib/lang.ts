import type { Lang } from "./types";

export const isArabic = (s: string) => /[؀-ۿ]/.test(s);
export const detectLang = (s: string, fallback: Lang = "en"): Lang => {
  const ar = (s.match(/[؀-ۿ]/g) || []).length;
  const en = (s.match(/[a-zA-Z]/g) || []).length;
  if (!ar && !en) return fallback;
  return ar >= en * 0.6 ? "ar" : "en";
};

/** Arabic-Indic and Persian digits to ASCII. */
export const asciiDigits = (s: string) =>
  s.replace(/[٠-٩]/g, (c) => String(c.charCodeAt(0) - 0x660)).replace(/[۰-۹]/g, (c) => String(c.charCodeAt(0) - 0x6f0));

/** ASCII digits to Arabic-Indic, for spoken Arabic replies. */
export const arDigits = (s: string) => s.replace(/[0-9]/g, (c) => "٠١٢٣٤٥٦٧٨٩"[+c]);

/** Lower-case, strip Arabic diacritics/tatweel and unify common letter variants. */
export function normalize(s: string) {
  return asciiDigits(s)
    .toLowerCase()
    .replace(/[ً-ْـ]/g, "")
    .replace(/[إأآا]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ة/g, "ه")
    .replace(/ؤ/g, "و")
    .replace(/ئ/g, "ي")
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .replace(/\s+/g, " ")
    .trim();
}

const STOP = new Set(
  "the a an is are i my me you your to of for and or in on it this that what how can do does with be at from please hi hello want need ال في من على عن ان انا انت ده دي اللي عايز عاوز محتاج ممكن لو يا هو هي ايه ازاي و مع بس".split(" ")
);

/** Very light stemmer: Arabic article, attached pronouns and common prefixes; English plural/-ed/-ing. */
function stem(w: string) {
  if (/[\u0600-\u06FF]/.test(w)) {
    if (w.length > 4 && /^(وال|بال|لل|فال|كال)/.test(w)) w = w.replace(/^(وال|بال|فال|كال)/, "").replace(/^لل/, "");
    else if (w.length > 3 && w.startsWith("ال")) w = w.slice(2);
    if (w.length > 4) w = w.replace(/(هم|هن|كم|نا|ها|ين|ون|ات)$/, "");
    if (w.length > 4) w = w.replace(/[يكه]$/, "");
    return w;
  }
  if (w.length > 5) w = w.replace(/(ing|ed|ion|ions|es)$/, "");
  if (w.length > 3) w = w.replace(/s$/, "");
  return w;
}

export function tokens(s: string) {
  return normalize(s)
    .split(" ")
    .filter((w) => w && !STOP.has(w))
    .map(stem)
    .filter(Boolean);
}

/** Pull a phone number (Egyptian mobile or any 8+ digit run) from spoken/typed text. */
export function extractPhone(s: string) {
  const digits = asciiDigits(s).replace(/[^\d]/g, "");
  const m = digits.match(/01[0125]\d{8}/);
  if (m) return m[0];
  return digits.length >= 8 ? digits : null;
}

export const fill = (tpl: string, vars: Record<string, string | number | undefined>) =>
  tpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined ? String(vars[k]) : ""));
