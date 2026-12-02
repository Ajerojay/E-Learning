export type ChildLanguage = "en" | "tl";

export const tagalogSubjectNames = {
  letters: "Titik",
  colors: "Kulay",
  numbers: "Numero",
  shapes: "Hugis",
  phonics: "Tunog",
  logic: "Lohika",
};

export function childLanguageLabel(language: ChildLanguage | null) {
  return language === "tl" ? "Mamili ng language" : "Select language";
}

const languageKey = (childId: string) => `childInstructionLanguage:${childId}`;

export function getChildLanguage(childId: string | null): ChildLanguage {
  return childId && localStorage.getItem(languageKey(childId)) === "tl" ? "tl" : "en";
}

export function saveChildLanguage(childId: string, language: ChildLanguage) {
  localStorage.setItem(languageKey(childId), language);
}
