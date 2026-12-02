import { useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { childLanguageLabel, type ChildLanguage } from "../../../../backend/childLanguage";
import "./ChildLanguageSelect.css";

type Props = {
  value: ChildLanguage | null;
  onChange: (language: ChildLanguage) => void;
  disabled?: boolean;
};

export default function ChildLanguageSelect({ value, onChange, disabled }: Props) {
  const group = useId();
  const [pending, setPending] = useState<ChildLanguage | null>(null);
  const timer = useRef<number | undefined>(undefined);
  const selected = value ?? "en";
  const choices: { language: ChildLanguage; label: string; flag: string }[] = [
    { language: "en", label: "English", flag: "🇺🇸" },
    { language: "tl", label: "Tagalog", flag: "🇵🇭" },
  ];
  useEffect(() => () => window.clearTimeout(timer.current), []);

  function choose(language: ChildLanguage) {
    if (timer.current !== undefined) return;
    if (language === selected) {
      onChange(language);
      return;
    }
    setPending(language);
    timer.current = window.setTimeout(() => {
      timer.current = undefined;
      onChange(language);
      setPending(null);
    }, 400);
  }

  return (
    <fieldset className="child-language-select" disabled={disabled || pending !== null}>
      <legend lang={value === "tl" ? "tl" : undefined}>{childLanguageLabel(value)}</legend>
      <div className="child-language-options">
        {choices.map(({ language, label, flag }) => (
          <label key={label}>
            <input
              type="radio"
              name={group}
              checked={selected === language}
              onChange={() => choose(language)}
              onClick={() => {
                if (value === null && language === "en") onChange(language);
              }}
            />
            <span lang={language === "tl" ? "tl" : "en"}><b aria-hidden="true">{flag}</b>{label}</span>
          </label>
        ))}
      </div>
      {pending && createPortal(
        <div className="child-language-transition" role="status" lang={pending}>
          <span aria-hidden="true">{pending === "tl" ? "🇵🇭" : "🇺🇸"}</span>
          {pending === "tl" ? "Sandali lang…" : "One moment…"}
        </div>,
        document.body,
      )}
    </fieldset>
  );
}
