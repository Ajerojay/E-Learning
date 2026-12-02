import "./StudentPage.css";
import logo from "../../../img/bear.jpg";
import { useLocation, useNavigate } from "react-router-dom";
import { useEffect, useState, useRef } from "react";
import { getOrCreateActiveChildId, getRememberedChildFirstName, rememberChildFirstName, getChildDisplayFirstName } from "../../../../backend/childProgress";
import { getStoredChildAvatar, normalizeChildAvatar, rememberChildAvatar } from "../../../../backend/childAvatar";
import { childAvatarById } from "./childAvatars";
import { getActiveChild } from "../../../../backend/supabaseData";
import { restoreQuestLevelResults, syncLocalQuestStars } from "../../../../backend/questLevelResults";
import { cacheOfflineChild, getOfflineChildById } from "../../../../backend/offlineSqlite";
import { getStudentGameAccess } from "../../../../backend/studentGameAccess";
import { isActivityOpen } from "../../../../backend/activityConfig";
import type { SubjectKey } from "../../../../backend/childProgress";
import { cancelNativeSpeech, speakKidPrompt } from "../../nativeTts";
import ChildLanguageSelect from "./ChildLanguageSelect";
import { getChildLanguage, saveChildLanguage, tagalogSubjectNames } from "../../../../backend/childLanguage";
import { holdChildMusic, releaseChildMusic } from "../../../../backend/childMusic";
import ChildMusicToggle from "./ChildMusicToggle";

import { Pencil } from "lucide-react";
import { FaFont, FaShapes, FaPuzzlePiece } from "react-icons/fa";
import { MdNumbers, MdColorLens } from "react-icons/md";
import { GiSoundWaves } from "react-icons/gi";

export default function StudentPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const selectedChild = location.state as { childId?: string; childFirstName?: string } | null;
  const [instructionChildId, setInstructionChildId] = useState(() => localStorage.getItem("activeChildId"));
  const [instructionLanguage, setInstructionLanguage] = useState(() => getChildLanguage(instructionChildId));
  const [childFirstName, setChildFirstName] = useState(() => {
    const childId = localStorage.getItem("activeChildId");
    if (selectedChild?.childId && selectedChild.childId === childId && selectedChild.childFirstName) {
      return selectedChild.childFirstName;
    }
    return getRememberedChildFirstName(childId) || "Child";
  });
  const [allowedGames, setAllowedGames] = useState<string[]>(() => {
    const childId = localStorage.getItem("activeChildId");
    return childId ? getStudentGameAccess(childId) : [];
  });
  const [activityRevision, setActivityRevision] = useState(0);
  const [quitConfirmationOpen, setQuitConfirmationOpen] = useState(false);
  const [quitHighlight, setQuitHighlight] = useState<"stay" | "quit" | null>(null);
  const [avatarSrc, setAvatarSrc] = useState<string | null>(() => {
    const saved = childAvatarById(getStoredChildAvatar(localStorage.getItem("activeChildId")));
    return saved?.src ?? null;
  });
  const greetedRef = useRef(false);

  const lessons = [
    { name: "Letters", icon: <FaFont />, key: "letters" },
    { name: "Colors", icon: <MdColorLens />, key: "colors" },
    { name: "Numbers", icon: <MdNumbers />, key: "numbers" },
    { name: "Shapes", icon: <FaShapes />, key: "shapes" },
    { name: "Phonics", icon: <GiSoundWaves />, key: "phonics" },
    { name: "Logic", icon: <FaPuzzlePiece />, key: "logic" },
  ];

  useEffect(() => {
    const childId = localStorage.getItem("activeChildId");
    if (!childId) return;
    const saved = childAvatarById(getStoredChildAvatar(childId));
    if (saved) {
      setAvatarSrc(saved.src);
      return;
    }
    let active = true;
    void getActiveChild(childId).then((child) => {
      if (!active) return;
      const remote = childAvatarById(normalizeChildAvatar(child?.avatar));
      if (!remote) return;
      rememberChildAvatar(childId, remote.id);
      setAvatarSrc(remote.src);
    }).catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const refreshAccess = () => {
      const childId = localStorage.getItem("activeChildId");
      if (childId) setAllowedGames(getStudentGameAccess(childId));
      setActivityRevision(current => current + 1);
    };
    window.addEventListener("learnease-activity-config-change", refreshAccess);
    window.addEventListener("learnease-game-access-change", refreshAccess);
    return () => {
      window.removeEventListener("learnease-activity-config-change", refreshAccess);
      window.removeEventListener("learnease-game-access-change", refreshAccess);
    };
  }, []);

  useEffect(() => {
    const loadChildName = async () => {
      const cachedChildId = localStorage.getItem("activeChildId");
      if (cachedChildId) {
        // Restore the menu immediately when returning quickly from a game.
        // The online child lookup below can still reconcile the active account.
        setAllowedGames(getStudentGameAccess(cachedChildId));
      }
      const childId = await getOrCreateActiveChildId();
      if (!childId) return;
      setInstructionChildId(childId);
      setInstructionLanguage(getChildLanguage(childId));
      void restoreQuestLevelResults(childId).then(() => {
        if (typeof navigator === "undefined" || navigator.onLine) {
          void syncLocalQuestStars(childId);
        }
      });
      setAllowedGames(getStudentGameAccess(childId));

      const applyName = (name: string, allowPlaceholder = false) => {
        const clean = name.trim();
        if (!clean) return;
        if (!allowPlaceholder && clean === "Child") return;
        setChildFirstName(clean);
        rememberChildFirstName(childId, clean);
      };

      const remembered = getRememberedChildFirstName(childId);
      if (remembered) applyName(remembered, true);
      else if (selectedChild?.childId === childId && selectedChild.childFirstName) {
        applyName(selectedChild.childFirstName, true);
      }
      const cachedChild = await getOfflineChildById(childId);
      applyName(getChildDisplayFirstName({
        first_name: cachedChild?.firstName,
        child_name: cachedChild?.childName,
      }));

      try {
        const child = await Promise.race([
          getActiveChild(childId),
          new Promise<null>((_, reject) => window.setTimeout(() => reject(new Error("offline-timeout")), 2500)),
        ]);
        applyName(getChildDisplayFirstName({
          first_name: child?.firstName,
          child_name: child?.childName,
        }));
        if (child) {
          void cacheOfflineChild({
            id: childId,
            parentId: child.parentId,
            childName: child.childName,
            firstName: child.firstName,
            lastName: child.lastName,
            pinCode: child.pinCode,
            isActive: child.isActive,
          });
        }
      } catch {
        // Keep the locally remembered name when the network is gone.
      }
    };

    void loadChildName();
  }, []);

  useEffect(() => {
    const name = childFirstName.trim();
    const childId = localStorage.getItem("activeChildId");
    const greetingKey = childId ? `studentGreetingPending:${childId}` : "";
    const greetingPending = Boolean(greetingKey && sessionStorage.getItem(greetingKey) === "1");
    if (!name || name === "Child" || greetedRef.current || !greetingPending) return;

    let holding = false;
    let cancelled = false;
    const resumeMusic = () => {
      if (!holding) return;
      holding = false;
      releaseChildMusic();
    };

    const timer = window.setTimeout(() => {
      if (greetedRef.current) return;
      greetedRef.current = true;
      sessionStorage.removeItem(greetingKey);
      holdChildMusic();
      holding = true;
      if (getChildLanguage(childId) === "tl") {
        speakKidPrompt("Hi!", {
          recordings: ["hi_dashboard"],
          onEnd: () => {
            if (cancelled) return;
            speakKidPrompt(`${name}!`, {
              interrupt: false,
              onEnd: () => {
                if (cancelled) return;
                speakKidPrompt("What would you like to learn today?", {
                  recordings: ["what_learn"],
                  onEnd: resumeMusic,
                });
              },
            });
          },
        });
        return;
      }
      speakKidPrompt(`Hi, ${name}! What would you like to learn today?`, {
        interrupt: true,
        onEnd: resumeMusic,
      });
    }, 650);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      resumeMusic();
    };
  }, [childFirstName]);

  useEffect(() => {
    return () => {
      cancelNativeSpeech();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    };
  }, []);

  useEffect(() => {
    if (!quitConfirmationOpen) {
      setQuitHighlight(null);
      return;
    }

    let cancelled = false;
    holdChildMusic();
    const voice = { rate: 0.9, pitch: 1.15 };
    const show = (choice: "stay" | "quit" | null) => {
      if (!cancelled) setQuitHighlight(choice);
    };

    speakKidPrompt("Are you sure you want to quit?", {
      interrupt: true,
      recordings: ["quit"],
      ...voice,
      onEnd: () => {
        if (cancelled) return;
        show("stay");
        speakKidPrompt("Keep Learning.", {
          interrupt: false,
          recordings: ["stay"],
          ...voice,
          onStart: () => show("stay"),
          onEnd: () => {
            if (cancelled) return;
            show("quit");
            speakKidPrompt("Yes, Quit.", {
              interrupt: false,
              recordings: ["leave"],
              ...voice,
              onStart: () => show("quit"),
              onEnd: () => show(null),
            });
          },
        });
      },
    });

    return () => {
      cancelled = true;
      cancelNativeSpeech();
      if ("speechSynthesis" in window) window.speechSynthesis.cancel();
      releaseChildMusic();
      setQuitHighlight(null);
    };
  }, [quitConfirmationOpen]);

  const openAvatarPicker = () => {
    navigate("/student/pick-avatar", {
      state: {
        childId: localStorage.getItem("activeChildId"),
        childFirstName,
        chooseAvatar: true,
      },
    });
  };

  const confirmQuit = () => {
    setQuitConfirmationOpen(false);
    cancelNativeSpeech();
    if ("speechSynthesis" in window) window.speechSynthesis.cancel();
    navigate("/student-access", { state: { fromStudent: true } });
  };

  const t = (english: string, tagalog: string) => instructionLanguage === "tl" ? tagalog : english;

  return (
    <div className="student-page" lang={instructionLanguage ?? "en"}>

      {/* BACK BUTTON */}
      <button
        className="student-back-btn"
        onClick={() => setQuitConfirmationOpen(true)}
      >
        <span className="student-back-arrow" aria-hidden="true">&#8592;</span>
        <span className="student-back-label">{t("Back", "Bumalik")}</span>
      </button>

      {/* HEADER */}
      <header className="student-top-header">
        <div className="student-brand">
          <img src={logo} alt="LearnEase bear" className="student-logo" />
          <span className="student-brand-text">LearnEase</span>
        </div>
        <ChildMusicToggle className="student-music-toggle" />
      </header>

      <section className="student-welcome">
        <span className="welcome-sparkle" aria-hidden="true">&#10024;</span>
        <button type="button" className="student-avatar-btn" onClick={openAvatarPicker} aria-label={avatarSrc ? t("Change your avatar", "Palitan ang iyong avatar") : t("Choose your avatar", "Piliin ang iyong avatar")}>
          <img className="student-avatar-badge" src={avatarSrc || logo} alt="" />
          <span className="student-avatar-edit" aria-hidden="true"><Pencil strokeWidth={2.6} /></span>
        </button>
        <h1 className="student-title">{t("Hi,", "Kumusta,")} {childFirstName}! &#128400;</h1>
        <p>{t("What would you like to learn today?", "Ano ang gusto mong matutuhan ngayon?")}</p>
        <ChildLanguageSelect
          value={instructionLanguage}
          disabled={!instructionChildId}
          onChange={(language) => {
            if (!instructionChildId || !language) return;
            saveChildLanguage(instructionChildId, language);
            setInstructionLanguage(language);
          }}
        />
        {location.state?.blockedGame && <p className="student-access-note">{t("That activity is currently locked by your teacher.", "Naka-lock pa ng guro mo ang larong ito.")}</p>}
      </section>

      {/* GRID */}
      <div className="lesson-grid">
        {lessons.filter(item => activityRevision >= 0 && allowedGames.includes(item.key) && isActivityOpen(item.key as SubjectKey)).map((item, index) => (
          <button
            key={index}
            type="button"
            className={`cloud-card ${item.key}`}
            onClick={() => navigate(`/lesson/${item.key}`)}
            aria-label={t(`Open ${item.name} lesson`, `Buksan ang aralin sa ${tagalogSubjectNames[item.key as SubjectKey]}`)}
          >
            <div className="cloud-icon">{item.icon}</div>
            <div className="cloud-text">{t(item.name, tagalogSubjectNames[item.key as SubjectKey])}</div>
            <span className="lesson-go" aria-hidden="true">{t("Play", "Maglaro")} &#8594;</span>
          </button>
        ))}
      </div>

      {quitConfirmationOpen && (
        <div className="student-quit-overlay" role="presentation" onMouseDown={() => setQuitConfirmationOpen(false)}>
          <section className="student-quit-dialog" role="alertdialog" aria-modal="true" aria-labelledby="student-quit-title" onMouseDown={(event) => event.stopPropagation()}>
            <div className="student-quit-bear" aria-hidden="true">
              <img src={logo} alt="" />
            </div>
            <h2 id="student-quit-title">{t("Are you sure you want to quit?", "Sigurado ka bang gusto mong lumabas?")}</h2>
            <p>{t("Back to the PIN screen.", "Babalik ka sa PIN screen.")}</p>
            <div className="student-quit-actions">
              <button
                type="button"
                className={`student-quit-stay${quitHighlight === "stay" ? " is-lit" : ""}`}
                onClick={() => setQuitConfirmationOpen(false)}
              >
                {t("Keep Learning", "Magpatuloy sa pag-aaral")}
              </button>
              <button
                type="button"
                className={`student-quit-confirm${quitHighlight === "quit" ? " is-lit" : ""}`}
                onClick={confirmQuit}
              >
                {t("Yes, Quit", "Oo, lumabas")}
              </button>
            </div>
          </section>
        </div>
      )}

    </div>
  );
}
