import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useLocation } from "react-router-dom";
import "./StudentAccess.css";
import {
  activateChildPinSession,
  findChildrenByPin,
  getChildDisplayName,
  saveChildDeviceLabel,
  type PinChildMatch,
} from "../../../../backend/childProgress";
import { cancelNativeSpeech, speakNative, speakTrackedNative, subscribeAndroidTts, tryPlayTagalogPrompt } from "../../nativeTts";
import { recordChildLoginAttendance } from "../../../../backend/attendance";
import { childNeedsAvatarPick, getStoredChildAvatar, rememberChildAvatar } from "../../../../backend/childAvatar";
import { childAvatarById } from "./childAvatars";
import ChildLanguageSelect from "./ChildLanguageSelect";
import { getChildLanguage, saveChildLanguage, type ChildLanguage } from "../../../../backend/childLanguage";

function childName(child: PinChildMatch) {
  return getChildDisplayName({
    first_name: child.firstName,
    last_name: child.lastName,
    child_name: child.childName,
  });
}

type NameSpeechPart = { childId: string | null; text: string };
let nameSpeechSequence = 0;

function hasDuplicateName(child: PinChildMatch, matches: PinChildMatch[]) {
  const name = childName(child).toLowerCase();
  return matches.some((other) => other.id !== child.id && childName(other).toLowerCase() === name);
}

function nameSpeechParts(matches: PinChildMatch[], includeHeading: boolean): NameSpeechPart[] {
  const parts: NameSpeechPart[] = includeHeading ? [
    { childId: null, text: "Who is learning? Ask a parent to tap the correct name." },
  ] : [];
  matches.forEach((child, index) => {
    const name = childName(child);
    const last = index === matches.length - 1 && matches.length > 1;
    const label = hasDuplicateName(child, matches) ? `Option ${index + 1}. ${name}` : name;
    parts.push({ childId: child.id, text: last && label === name ? `Or ${name}.` : `${label}.` });
  });
  return parts;
}

function estimateSpeechMs(text: string, rate = 0.95) {
  const words = text.trim().split(/\s+/).filter(Boolean).length;
  const pauses = (text.match(/[.?!]/g) || []).length;
  return Math.max(700, Math.round((words / (2.4 * rate)) * 1000 + pauses * 280));
}

function pickKidVoice() {
  if (!("speechSynthesis" in window)) return null;
  const voices = window.speechSynthesis.getVoices();
  if (!voices.length) return null;
  return (
    voices.find((voice) => /en(-|_)us|english/i.test(voice.lang) && /(female|girl|kid|child|aria|jenny|samantha|zira)/i.test(voice.name)) ||
    voices.find((voice) => /(female|girl|kid|child|aria|jenny|samantha|zira)/i.test(voice.name)) ||
    voices.find((voice) => /en/i.test(voice.lang)) ||
    voices[0]
  );
}

function scheduleNameHighlights(
  parts: NameSpeechPart[],
  onHighlight: (childId: string | null) => void,
  onFinish: () => void,
  isStopped: () => boolean
) {
  const timers: number[] = [];
  let elapsed = 0;
  parts.forEach((part) => {
    const at = elapsed;
    timers.push(window.setTimeout(() => {
      if (!isStopped()) onHighlight(part.childId);
    }, at));
    elapsed += estimateSpeechMs(part.text);
  });
  timers.push(window.setTimeout(() => {
    if (!isStopped()) onFinish();
  }, elapsed + 280));
  return () => timers.forEach((timer) => window.clearTimeout(timer));
}

function startWhoIsLearningSpeech(
  matches: PinChildMatch[],
  onHighlight: (childId: string | null) => void,
  onFinish: () => void,
  includeHeading: boolean,
) {
  const parts = nameSpeechParts(matches, includeHeading);
  let stopped = false;
  const isStopped = () => stopped;
  let cleanup = () => {};

  const finish = () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    onFinish();
  };

  cancelNativeSpeech();
  if ("speechSynthesis" in window) window.speechSynthesis.cancel();

  const nativeReady = Boolean(window.AndroidTts?.isReady?.());
  if (nativeReady && typeof window.AndroidTts?.speakTracked === "function") {
    const sequence = ++nameSpeechSequence;
    let index = 0;
    let watchdog = 0;
    const utteranceId = () => `who-${sequence}-${index}`;
    const advance = () => {
      window.clearTimeout(watchdog);
      index += 1;
      speakNext();
    };
    const unsubscribe = subscribeAndroidTts((id, event) => {
      if (stopped || id !== utteranceId()) return;
      if (event !== "start") advance();
    });
    cleanup = () => {
      window.clearTimeout(watchdog);
      unsubscribe();
    };
    function speakNext() {
      if (stopped) return;
      const part = parts[index];
      if (!part) return finish();
      onHighlight(part.childId);
      watchdog = window.setTimeout(advance, estimateSpeechMs(part.text) * 2 + 2000);
      speakTrackedNative(part.text, utteranceId(), { interrupt: true, rate: 0.95, pitch: 1.3, force: true });
    }
    speakNext();
  } else if (nativeReady && window.AndroidTts) {
    const text = parts.map((part) => part.text).join(" ");
    if (speakNative(text, { interrupt: true, rate: 0.95, pitch: 1.3 })) {
      cleanup = scheduleNameHighlights(parts, onHighlight, finish, isStopped);
    } else {
      finish();
    }
  } else if ("speechSynthesis" in window) {
    let index = 0;
    let watchdog = 0;
    let voicesHandler: (() => void) | null = null;
    const clearWatchdog = () => {
      if (watchdog) window.clearTimeout(watchdog);
      watchdog = 0;
    };
    const step = () => {
      if (stopped) return;
      if (index >= parts.length) {
        finish();
        return;
      }
      const part = parts[index];
      let moved = false;
      const next = () => {
        if (moved || stopped) return;
        moved = true;
        clearWatchdog();
        index += 1;
        step();
      };
      const utterance = new SpeechSynthesisUtterance(part.text);
      const voice = pickKidVoice();
      if (voice) utterance.voice = voice;
      utterance.lang = voice?.lang || "en-US";
      utterance.rate = 0.95;
      utterance.pitch = 1.25;
      utterance.onstart = () => {
        if (!stopped) onHighlight(part.childId);
      };
      utterance.onend = next;
      utterance.onerror = next;
      watchdog = window.setTimeout(next, estimateSpeechMs(part.text) * 2 + 1200);
      window.speechSynthesis.speak(utterance);
    };
    const begin = () => {
      if (stopped) return;
      window.speechSynthesis.cancel();
      window.setTimeout(() => {
        if (!stopped) step();
      }, 70);
    };
    if (pickKidVoice()) {
      begin();
    } else {
      voicesHandler = () => {
        if (!voicesHandler) return;
        window.speechSynthesis.removeEventListener("voiceschanged", voicesHandler);
        voicesHandler = null;
        begin();
      };
      window.speechSynthesis.addEventListener("voiceschanged", voicesHandler);
      void window.speechSynthesis.getVoices();
      window.setTimeout(() => {
        if (!voicesHandler) return;
        window.speechSynthesis.removeEventListener("voiceschanged", voicesHandler);
        voicesHandler = null;
        begin();
      }, 300);
    }
    cleanup = () => {
      clearWatchdog();
      if (voicesHandler) {
        window.speechSynthesis.removeEventListener("voiceschanged", voicesHandler);
        voicesHandler = null;
      }
    };
  } else {
    finish();
  }

  return () => {
    if (stopped) return;
    stopped = true;
    cleanup();
    cancelNativeSpeech();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
  };
}

function SpeakerIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <path fill="currentColor" d="M3.5 9.2v5.6h4.1L13 19.8V4.2L7.6 9.2H3.5z" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M16 8.5a4.4 4.4 0 0 1 0 7" />
      <path fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" d="M18.3 6.1a8 8 0 0 1 0 11.8" />
    </svg>
  );
}

export default function StudentAccess() {
  const [pin, setPin] = useState("");
  const [language, setLanguage] = useState<ChildLanguage | null>(null);
  const [busy, setBusy] = useState(false);
  const [pinError, setPinError] = useState<"incorrect" | "setup" | "retry" | null>(null);
  const [pinMatches, setPinMatches] = useState<PinChildMatch[] | null>(null);
  const [spokenChildId, setSpokenChildId] = useState<string | null>(null);
  const [namesPlaying, setNamesPlaying] = useState(false);
  const navigate = useNavigate();
  const location = useLocation();

  const fromStudent = location.state?.fromStudent;
  const choosingName = Boolean(pinMatches && pinMatches.length > 1);
  const attemptedPin = useRef("");
  const speechStopRef = useRef<(() => void) | null>(null);
  const speechGeneration = useRef(0);
  const cardRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const stopNameSpeech = useCallback(() => {
    speechGeneration.current += 1;
    speechStopRef.current?.();
    speechStopRef.current = null;
    setSpokenChildId(null);
    setNamesPlaying(false);
  }, []);

  const playNames = useCallback((matches: PinChildMatch[]) => {
    speechStopRef.current?.();
    const generation = ++speechGeneration.current;
    setNamesPlaying(true);
    setSpokenChildId(null);
    const speakNames = (includeHeading: boolean) => {
      if (speechGeneration.current !== generation) return;
      speechStopRef.current = startWhoIsLearningSpeech(
        matches,
        (childId) => {
          if (speechGeneration.current === generation) setSpokenChildId(childId);
        },
        () => {
          if (speechGeneration.current !== generation) return;
          speechStopRef.current = null;
          setNamesPlaying(false);
          setSpokenChildId(null);
        },
        includeHeading,
      );
    };
    const promptLanguage = language ?? (matches.every((child) => getChildLanguage(child.id) === "tl") ? "tl" : "en");
    if (tryPlayTagalogPrompt(["whos_learning"], () => speakNames(false), () => speakNames(true), {
      language: promptLanguage,
    })) {
      speechStopRef.current = cancelNativeSpeech;
    } else {
      speakNames(true);
    }
  }, [language]);

  const enterChild = useCallback(async (child: PinChildMatch, childPin: string) => {
    await activateChildPinSession(child, childPin);
    if (language) saveChildLanguage(child.id, language);
    saveChildDeviceLabel(child.id);
    rememberChildAvatar(child.id, child.avatar);
    sessionStorage.setItem(`studentGreetingPending:${child.id}`, "1");
    void recordChildLoginAttendance(child.id).catch(error => console.warn("PIN attendance could not sync:", error));
    const childFirstName = getChildDisplayName({
      first_name: child.firstName,
      last_name: child.lastName,
      child_name: child.childName,
    });
    const needsAvatar = await childNeedsAvatarPick(child.id);
    navigate(needsAvatar ? "/student/pick-avatar" : "/student", {
      replace: true,
      state: {
        childId: child.id,
        childFirstName,
        needsAvatar,
      },
    });
  }, [language, navigate]);

  const handleInput = (num: string) => {
    if (choosingName || busy || pin.length >= 4) return;
    setPinError(null);
    setPin(current => current.length < 4 ? current + num : current);
  };

  const handleDelete = () => {
    if (choosingName || busy) return;
    setPinError(null);
    setPin((p) => p.slice(0, -1));
  };

  const handleSubmit = useCallback(async () => {
    if (pin.length !== 4 || busy || choosingName) return;
    if (attemptedPin.current === pin) return;
    attemptedPin.current = pin;

    setBusy(true);
    try {
      localStorage.removeItem("temporaryStudentAccess");

      const matches = await findChildrenByPin(pin);
      if (matches.length === 1) {
        await enterChild(matches[0], pin);
        return;
      }
      if (matches.length > 1) {
        setPinMatches(matches);
        playNames(matches);
        return;
      }

      attemptedPin.current = "";
      setPin("");
      const storedPin = localStorage.getItem("studentPin");
      setPinError(navigator.onLine || storedPin ? "incorrect" : "setup");
    } catch (error) {
      console.warn("PIN sign-in could not finish:", error);
      attemptedPin.current = "";
      setPin("");
      setPinError("retry");
    } finally {
      setBusy(false);
    }
  }, [pin, busy, choosingName, enterChild, playNames]);

  const handlePickChild = async (child: PinChildMatch) => {
    if (busy) return;
    setBusy(true);
    stopNameSpeech();
    try {
      await enterChild(child, pin);
    } catch (error) {
      console.warn("PIN sign-in could not finish:", error);
      attemptedPin.current = "";
      setPinMatches(null);
      setPin("");
      setPinError("retry");
    } finally {
      setBusy(false);
    }
  };

  const handleChooseDifferentPin = () => {
    stopNameSpeech();
    attemptedPin.current = "";
    setPinMatches(null);
    setPin("");
  };

  useEffect(() => {
    if (pin.length !== 4) return;
    const timer = window.setTimeout(() => void handleSubmit(), 0);
    return () => window.clearTimeout(timer);
  }, [pin, handleSubmit]);

  useEffect(() => {
    if (!spokenChildId) return;
    cardRefs.current[spokenChildId]?.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }, [spokenChildId]);

  useEffect(() => {
    if (!choosingName) return;
    return () => {
      speechStopRef.current?.();
      speechStopRef.current = null;
    };
  }, [choosingName]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (choosingName || busy) return;

      if (event.key >= "0" && event.key <= "9") {
        setPinError(null);
        setPin((prev) => (prev.length < 4 ? prev + event.key : prev));
        return;
      }

      if (event.key === "Backspace" || event.key === "Delete") {
        setPinError(null);
        setPin((prev) => prev.slice(0, -1));
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [busy, choosingName]);

  const textLanguage = language ?? (choosingName && pinMatches?.every((child) => getChildLanguage(child.id) === "tl") ? "tl" : "en");
  const t = (english: string, tagalog: string) => textLanguage === "tl" ? tagalog : english;

  return (
    <div className="lockscreen" lang={textLanguage}>
      <div className="access-top-actions">
        <button
          className="access-back-btn"
          onClick={() => (choosingName ? handleChooseDifferentPin() : navigate("/"))}
        >
          {"\u2190 "}{choosingName ? t("Different PIN", "Ibang PIN") : fromStudent ? t("Exit Student Mode", "Lumabas sa Student Mode") : t("Parent Login", "Login ng Magulang")}
        </button>
        {!choosingName && (
          <div className="access-language">
            <ChildLanguageSelect value={language} disabled={busy} onChange={setLanguage} />
          </div>
        )}
      </div>

      {choosingName ? (
        <section className="child-chooser" aria-labelledby="child-chooser-title">
          <div className="access-heading">
            <span className="access-mascot" aria-hidden="true">&#128107;</span>
            <h1 className="lock-title" id="child-chooser-title">{t("Who is learning?", "Sino ang mag-aaral?")}</h1>
            <p>{t("Ask a parent to choose your profile.", "Magpatulong sa magulang na piliin ang profile mo.")}</p>
            <button
              type="button"
              className={`hear-names-btn${namesPlaying ? " is-playing" : ""}`}
              onClick={() => pinMatches && playNames(pinMatches)}
            >
              <span className="hear-names-icon"><SpeakerIcon /></span>
              {namesPlaying ? t("Replay names", "Ulitin ang mga pangalan") : t("Hear names", "Pakinggan ang mga pangalan")}
            </button>
          </div>

          <ul className="child-name-list">
            {pinMatches?.map((child, index) => {
              const name = childName(child);
              const avatar = childAvatarById(child.avatar || getStoredChildAvatar(child.id));
              const spoken = spokenChildId === child.id;
              const duplicate = hasDuplicateName(child, pinMatches);
              return (
                <li key={child.id}>
                  <button
                    ref={(node) => { cardRefs.current[child.id] = node; }}
                    type="button"
                    className={`child-name-btn${spoken ? " is-spoken" : ""}`}
                    aria-current={spoken ? "true" : undefined}
                    disabled={busy}
                    onClick={() => void handlePickChild(child)}
                  >
                    {avatar
                      ? <img className="child-name-avatar" src={avatar.src} alt="" />
                      : <span className="child-name-avatar child-name-initial" aria-hidden="true">{Array.from(name)[0]}</span>}
                    <span className="child-name-label">
                      {name}
                      {duplicate && <small>{t("Option", "Pagpipilian")} {index + 1}</small>}
                    </span>
                    <span className="child-name-speaking" aria-hidden="true">{spoken ? <SpeakerIcon /> : "›"}</span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ) : (
        <>
          <div className="access-heading">
            <span className="access-mascot" aria-hidden="true">&#129528;</span>
            <h1 className="lock-title">{t("Enter Your PIN", "Ilagay ang iyong PIN")}</h1>
            <p>{busy ? t("Checking your PIN...", "Sinusuri ang PIN mo…") : t("Tap the four numbers to start learning!", "Pindutin ang apat na numero para magsimulang mag-aral!")}</p>
          </div>

          <div className={`pin-dots ${pinError ? "has-error" : ""}`}>
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`dot ${pin.length > i ? "filled" : ""}`}
              />
            ))}
          </div>

          {pinError && (
            <div className="pin-error-overlay" role="presentation">
              <section className="pin-error-card" role="alertdialog" aria-modal="true" aria-live="assertive" aria-labelledby="pin-error-title">
                <span className="pin-error-mascot" aria-hidden="true">🧸</span>
                <span>
                <strong id="pin-error-title">{pinError === "incorrect" ? t("Oops! That PIN doesn't match", "Oops! Mali ang PIN") : pinError === "retry" ? t("Could not check your PIN", "Hindi nasuri ang PIN mo") : t("Let's ask a parent", "Magpatulong tayo sa magulang")}</strong>
                <small>
                  {pinError === "incorrect"
                    ? t("Try your four numbers again, or ask your parent for help.", "Subukan ulit ang apat na numero, o magpatulong sa magulang.")
                    : pinError === "retry" ? t("Please try entering your four-digit PIN again.", "Ilagay ulit ang apat na numero ng PIN mo.")
                    : t("A parent needs to sign in online once to set up your PIN on this device.", "Kailangang mag-login online ang magulang para i-set up ang PIN mo sa device na ito.")}
                </small>
                </span>
                <button type="button" onClick={() => setPinError(null)}>
                  {pinError === "setup" ? t("Got It", "Sige") : t("Try Again", "Subukan ulit")}
                </button>
              </section>
            </div>
          )}

          <div className="keypad">
            {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((num) => (
              <button key={num} type="button" onClick={() => handleInput(num.toString())}>
                {num}
              </button>
            ))}

            <button type="button" className="empty" aria-hidden="true" />
            <button type="button" onClick={() => handleInput("0")}>0</button>
            <button type="button" onClick={handleDelete}>⌫</button>
          </div>
        </>
      )}
    </div>
  );
}
