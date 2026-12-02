import { getChildLanguage, type ChildLanguage } from "../../../../backend/childLanguage";

const recordings = import.meta.glob<string>("./sounds/tagalog/*.m4a", {
  eager: true,
  query: "?url",
  import: "default",
});

export function getTagalogInstructionUrl(
  key: string,
  language: ChildLanguage = getChildLanguage(localStorage.getItem("activeChildId")),
): string | undefined {
  if (language !== "tl") return;
  return recordings[`./sounds/tagalog/${key}.m4a`];
}
