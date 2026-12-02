import { useCallback, useEffect, useRef, useState } from "react";
import IdleAnswerHint from "../shared/IdleAnswerHint";
import { useNavigate } from "react-router-dom";
import "./LetterQuestPage.css";
import GameExitGesture from "../shared/GameExitGesture";
import { getOrCreateActiveChildId } from "../../../../../../backend/childProgress";
import {
  loadPrimaryGameCodeForCategory,
  recordGameProgressRpc,
} from "../../../../../../backend/gameProgressDb";
import { GameOverlay, GamePopup, Countdown, GamePauseButton, GamePausePopup, GameOverPopup } from "../shared/GamePopup";
import {
  useLevelIntro,
  LevelIntroOverlay,
  COUNTDOWN_READY_SUBTITLE,
  type LevelIntroContent,
} from "../shared/levelIntro";
import { speakNative, tryPlayTagalogPrompt } from "../../../../nativeTts";
import QuestLevelSelect from "../shared/QuestLevelSelect";
import ChildMusicToggle from "../../ChildMusicToggle";
import { useQuestLevelGate, useStarTimeUp, useWrongAttemptGameOver } from "../shared/questLevelMap";
import { LiveStarHud } from "../shared/LevelStars";
import { KidGameTitle } from "../shared/KidGameTitle";
import { shuffleDifferentFromLast } from "../shared/questionSequence";
import { letterMatchAssets } from "./letterMatchAssets";

import bear from "../../images/bear-2.png";

import appleA from "../../images/letter-match/a.png";
import appleB from "../../images/letter-match/b.png";
import appleC from "../../images/letter-match/c.png";

import basketSet from "../../images/letter-match/basket.png";

/* LEVELS */
const levels = [
  [
    { letter: "A", img: appleA, id: 1 },
    { letter: "B", img: appleB, id: 2 },
    { letter: "C", img: appleC, id: 3 },
  ],
];

const level3Pool = letterMatchAssets;
const LEVEL_SECONDS_PER_ITEM = [22, 16, 15] as const;
type AdvancedLevelPack = {
  items: typeof level3Pool;
  pageSizes: number[];
};
type AdvancedLevelPacks = [AdvancedLevelPack, AdvancedLevelPack];

export default function LetterQuestPage({ mobileApp = false }: { mobileApp?: boolean }) {
  const navigate = useNavigate();
  const warnedSecondsRef = useRef<Set<number>>(new Set());
  const lastSpokenRef = useRef<{ text: string; at: number } | null>(null);
  const bgMusicRef = useRef<HTMLAudioElement | null>(null);
  const isVoiceSpeakingRef = useRef(false);
  const [levelIndex, setLevelIndex] = useState(0);
  const { mapOpen, setMapOpen, unlockedCount, levelStars, completeLevel, recordLevelResult } = useQuestLevelGate("letters");
  const [playSession, setPlaySession] = useState(0);
  const [placedIds, setPlacedIds] = useState<number[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [wrongAttempts, setWrongAttempts] = useState(0);
  const [gameOverOpen, setGameOverOpen] = useState(false);
  const [feedback, setFeedback] = useState("");
  const [hasPlayed, setHasPlayed] = useState(false);
  const [proceedPromptLevel, setProceedPromptLevel] = useState<number | null>(
    null
  );
  const [levelSummaryOpen, setLevelSummaryOpen] = useState(false);
  const [finalCongratsOpen, setFinalCongratsOpen] = useState(false);
  const [timeLeft, setTimeLeft] = useState(66);
  const [timerRunning, setTimerRunning] = useState(false);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [voicesReady, setVoicesReady] = useState(false);
  const [timeUpOpen, setTimeUpOpen] = useState(false);
  const [childId, setChildId] = useState<string | null>(null);
  const [gameCode, setGameCode] = useState<string | null>(null);
  const [musicEnabled, setMusicEnabled] = useState(true);
  const [paused, setPaused] = useState(false);
  const [isLandscape, setIsLandscape] = useState(
    () => !mobileApp || window.matchMedia("(orientation: landscape)").matches
  );
  const [touchDragVisual, setTouchDragVisual] = useState<{
    id: number;
    src: string;
    x: number;
    y: number;
    width: number;
    height: number;
  } | null>(null);
  const touchDragRef = useRef<{
    letter: string;
    id: number;
    offsetX: number;
    offsetY: number;
  } | null>(null);

  const shuffleList = <T,>(list: T[]) => {
    const next = [...list];
    for (let index = next.length - 1; index > 0; index -= 1) {
      const swap = Math.floor(Math.random() * (index + 1));
      [next[index], next[swap]] = [next[swap], next[index]];
    }
    return next;
  };

  const shuffleAwayFromTargets = <T extends { letter: string }>(
    items: T[],
    targets: readonly T[]
  ) => {
    const shuffled = shuffleList(items);
    for (let offset = 0; offset < shuffled.length; offset += 1) {
      const candidate = [...shuffled.slice(offset), ...shuffled.slice(0, offset)];
      if (candidate.every((item, index) => item.letter !== targets[index]?.letter)) {
        return candidate;
      }
    }
    return shuffled;
  };

  const dealAdvancedLevelPacks = (
    previousPacks: ReadonlyArray<AdvancedLevelPack> = [],
    preserveThroughIndex = -1
  ): AdvancedLevelPacks => {
    const preservedPacks = previousPacks.slice(
      0,
      Math.max(0, preserveThroughIndex + 1)
    );
    const usedLetters = new Set(
      preservedPacks.flatMap((pack) => pack.items.map((item) => item.letter))
    );
    const available = level3Pool.filter((item) => !usedLetters.has(item.letter));
    const requiredLevel2 = available.filter((item) => ["D", "F", "G"].includes(item.letter));
    const remaining = shuffleList(available.filter((item) => !["D", "F", "G"].includes(item.letter)));
    const level2Pack =
      preserveThroughIndex >= 0
        ? previousPacks[0]
        : {
            items: [...requiredLevel2, ...remaining.splice(0, 5)],
            pageSizes: [4, 4],
          };
    const level3Items = preserveThroughIndex >= 1
      ? previousPacks[1]?.items ?? []
      : remaining;
    const level3PageCount = Math.ceil(level3Items.length / 5);
    const level3PageSizes = Array(level3PageCount).fill(4);
    const extraPageItems = level3Items.length - level3PageCount * 4;
    const pageOrder = shuffleList(level3PageSizes.map((_, index) => index));
    pageOrder.slice(0, extraPageItems).forEach((pageIndex) => {
      level3PageSizes[pageIndex] += 1;
    });
    const level3Pack =
      preserveThroughIndex >= 1
        ? previousPacks[1]
        : { items: level3Items, pageSizes: level3PageSizes };

    return [level2Pack, level3Pack];
  };

  const [advancedLevelPacks, setAdvancedLevelPacks] = useState(dealAdvancedLevelPacks);
  const [appleOrder, setAppleOrder] = useState(() =>
    shuffleAwayFromTargets(levels[0], levels[0])
  );
  const [level3Targets, setLevel3Targets] = useState(() => advancedLevelPacks[0].items);
  const [level3Remaining, setLevel3Remaining] = useState(() => level3Targets);
  const [letterDeck, setLetterDeck] = useState(() => advancedLevelPacks[0].items);
  const [poolPage, setPoolPage] = useState(0);
  const usesLetterPool = levelIndex >= 1;
  const poolPageSizes = advancedLevelPacks[levelIndex - 1]?.pageSizes ?? [];
  const poolPageCount = Math.max(1, poolPageSizes.length);
  const poolPageStart = poolPageSizes
    .slice(0, poolPage)
    .reduce((total, pageSize) => total + pageSize, 0);

  const applyPoolPage = (
    pack: AdvancedLevelPack,
    page: number,
    questionLevel = levelIndex
  ) => {
    const pageStart = pack.pageSizes
      .slice(0, page)
      .reduce((total, pageSize) => total + pageSize, 0);
    const slice = pack.items.slice(pageStart, pageStart + pack.pageSizes[page]);
    const targets = shuffleDifferentFromLast(
      `letters-match-level-${questionLevel}-page-${page}`,
      slice,
      (item) => item.letter
    );
    const apples = shuffleAwayFromTargets(slice, targets);
    setLetterDeck(pack.items);
    setPoolPage(page);
    setLevel3Targets(targets);
    setLevel3Remaining(apples);
  };

  const startPoolLevel = (
    index: number,
    packs: AdvancedLevelPacks = advancedLevelPacks
  ) => {
    const pack = packs[index - 1] ?? packs[0];
    applyPoolPage(pack, 0, index);
  };

  const currentApples = levels[levelIndex] || [];
  const totalItems = usesLetterPool ? letterDeck.length : currentApples.length;
  const levelTimeLimit =
    totalItems * (LEVEL_SECONDS_PER_ITEM[levelIndex] ?? LEVEL_SECONDS_PER_ITEM[2]);
  const progress = usesLetterPool
    ? poolPageStart + (level3Targets.length - level3Remaining.length)
    : placedIds.length;

  useStarTimeUp(timeUpOpen, levelIndex, progress > 0 || wrongAttempts > 0, recordLevelResult, wrongAttempts);
  const onTooManyWrong = useCallback(() => {
    setGameOverOpen(true);
    setTimerRunning(false);
    void recordLevelResult(levelIndex, { finished: false, tried: true, wrongAttempts });
  }, [levelIndex, recordLevelResult, wrongAttempts]);
  useWrongAttemptGameOver(wrongAttempts, onTooManyWrong);

  const canProceedAfterTimeUp = false;

  const isFinished = finalCongratsOpen;
  const levelNames = ["Easy", "Medium", "Hard"];

  const LETTER_GAME_INTRO: LevelIntroContent = {
    gameId: "match",
    title: "Match the letters!",
    subtitle: "Match each apple to the basket with the same letter.",
    speech:
      "Hi friend! Match each apple to the basket with the same letter. Let's go!",
    // Android TTS needs to finish before 3-2-1. The website keeps its old
    // fixed timing; the mobile app waits using levelIntro's speech estimate.
    displayMs: mobileApp ? undefined : 4000,
  };

  const startCountdown = useCallback(() => setCountdown(3), []);

  const introEnabled =
    isLandscape &&
    !mapOpen &&
    !finalCongratsOpen &&
    !timeUpOpen &&
    proceedPromptLevel === null &&
    !levelSummaryOpen;

  const { levelIntroActive, onLevelStart, startCountdownOnly } = useLevelIntro({
    content: LETTER_GAME_INTRO,
    soundEnabled,
    enabled: introEnabled,
    sessionKey: playSession,
    onStartCountdown: startCountdown,
  });

  useEffect(() => {
    if (!mobileApp) return;
    const query = window.matchMedia("(orientation: landscape)");
    const update = () => setIsLandscape(query.matches);
    update();
    query.addEventListener("change", update);
    window.addEventListener("orientationchange", update);
    return () => {
      query.removeEventListener("change", update);
      window.removeEventListener("orientationchange", update);
    };
  }, [mobileApp]);

  useEffect(() => {
    const load = async () => {
      const id = await getOrCreateActiveChildId();
      setChildId(id);
      const code = await loadPrimaryGameCodeForCategory("letters");
      setGameCode(code);
    };
    void load();
  }, []);

  const persistLetterProgress = (
    levelIdx: number,
    prog: number,
    total: number,
    finished: boolean,
    attempts: number
  ) => {
    if (!childId || !gameCode) return;
    const pct = finished
      ? 100
      : Math.min(
          99,
          Math.round(((levelIdx + prog / Math.max(total, 1)) / 3) * 100)
        );
    void recordGameProgressRpc(childId, gameCode, pct, attempts, finished);
  };

  const getHappyVoice = () => {
    if (!("speechSynthesis" in window)) return null;
    const voices = window.speechSynthesis.getVoices();
    if (!voices.length) return null;
    const preferred = voices.find(
      (v) =>
        /en(-|_)us|english/i.test(v.lang) &&
        /(female|girl|kid|child|aria|jenny|samantha|zira)/i.test(v.name)
    );
    if (preferred) return preferred;
    const femaleAnyLang = voices.find((v) =>
      /(female|girl|kid|child|aria|jenny|samantha|zira)/i.test(v.name)
    );
    return femaleAnyLang ?? null;
  };

  const sayKid = (
    text: string,
    options?: { interrupt?: boolean; skipDedupe?: boolean }
  ) => {
    try {
      if (!soundEnabled) return;
      if (speakNative(text, { interrupt: options?.interrupt !== false, rate: 0.9, pitch: 1.2 })) return;
      if (!("speechSynthesis" in window)) return;
      if (!voicesReady) {
        void window.speechSynthesis.getVoices();
      }
      window.speechSynthesis.cancel();
      const now = Date.now();
      const last = lastSpokenRef.current;
      if (!options?.skipDedupe && last && last.text === text && now - last.at < 450)
        return;
      lastSpokenRef.current = { text, at: now };
      const u = new SpeechSynthesisUtterance(text);
      const voice = getHappyVoice();
      if (!voice) return;
      u.voice = voice;
      u.rate = 0.9;
      u.pitch = 1.2;
      u.volume = 1;

      // Pause music when voice starts speaking
      isVoiceSpeakingRef.current = true;
      if (bgMusicRef.current && musicEnabled) {
        bgMusicRef.current.pause();
      }

      // Resume music when voice ends
      u.onend = () => {
        isVoiceSpeakingRef.current = false;
        if (bgMusicRef.current && musicEnabled) {
          bgMusicRef.current.play().catch(() => {});
        }
      };

      window.speechSynthesis.speak(u);
    } catch {
      // ignore
    }
  };
  const speakFeedback = (text: string, recording?: string) => {
    if (soundEnabled && recording && tryPlayTagalogPrompt([recording], () => {}, () => speakFeedback(text))) return;
  try {
    if (!soundEnabled) return;
    if (speakNative(text, { interrupt: true, rate: 0.9, pitch: 1.2 })) return;
    if (!("speechSynthesis" in window)) return;

    window.speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);

    const voices = window.speechSynthesis.getVoices();

    const voice =
      voices.find((v) =>
        /(female|girl|kid|child|zira|samantha|jenny)/i.test(v.name)
      ) || voices[0];

    if (voice) {
      u.voice = voice;
    }

    u.rate = 0.9;
    u.pitch = 1.2;
    u.volume = 1;

    window.speechSynthesis.speak(u);
  } catch {
    // ignore
  }
};

  const playKidBeep = (n: number) => {
    try {
      if (!soundEnabled) return;
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext })
          .webkitAudioContext;
      const ctx = new AudioCtx();
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = "sine";
      osc.frequency.value = n === 0 ? 880 : 520 + (5 - Math.min(n, 5)) * 80;
      gain.gain.value = 0.06;
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start();
      osc.stop(ctx.currentTime + 0.16);
      window.setTimeout(() => ctx.close(), 250);
    } catch {
      // ignore
    }
  };

  const resetCommon = () => {
    setPlacedIds([]);
    setSelected(null);
    setWrongAttempts(0);
    setFeedback("");
    setHasPlayed(false);
    setProceedPromptLevel(null);
    setLevelSummaryOpen(false);
    setTimeLeft(levelTimeLimit);
    setTimerRunning(false);
    setCountdown(null);
    setTimeUpOpen(false);
    warnedSecondsRef.current = new Set();
  };

  const resetCurrentLevel = () => {
    resetCommon();
    onLevelStart();
    if (usesLetterPool) {
      const packs = dealAdvancedLevelPacks(advancedLevelPacks, levelIndex - 2);
      setAdvancedLevelPacks(packs);
      startPoolLevel(levelIndex, packs);
      setFinalCongratsOpen(false);
    } else {
      setAppleOrder(shuffleAwayFromTargets(levels[levelIndex] || [], levels[levelIndex] || []));
    }
  };

  const handleDragStart = (e: any, letter: string, id: number) => {
    if (levelIntroActive || countdown !== null || timeUpOpen || gameOverOpen || paused) return;
    e.dataTransfer.setData("application/json", JSON.stringify({ letter, id }));
    setSelected(letter);
    setTimerRunning(true);
    sayKid(letter, { interrupt: true, skipDedupe: true });
  };

  // Android WebView does not reliably support native HTML5 drag events.
  // Pointer drop keeps the same desktop behavior while enabling touch screens.
  const handleTouchDragStart = (
    e: React.PointerEvent<HTMLImageElement>,
    letter: string,
    id: number
  ) => {
    if (e.pointerType === "mouse") return;
    if (levelIntroActive || countdown !== null || timeUpOpen || gameOverOpen || paused) return;
    e.preventDefault();

    // Clear any stale visual state left by a very fast release/re-grab gesture.
    // This makes the next apple respond immediately in Android WebView.
    document
      .querySelectorAll<HTMLElement>(".apple--touch-dragging")
      .forEach((apple) => apple.classList.remove("apple--touch-dragging"));
    touchDragRef.current = null;
    setTouchDragVisual(null);

    const rect = e.currentTarget.getBoundingClientRect();
    touchDragRef.current = {
      letter,
      id,
      offsetX: e.clientX - rect.left,
      offsetY: e.clientY - rect.top,
    };
    e.currentTarget.classList.add("apple--touch-dragging");
    setTouchDragVisual({
      id,
      src: e.currentTarget.src,
      x: rect.left,
      y: rect.top,
      width: rect.width,
      height: rect.height,
    });
    e.currentTarget.setPointerCapture(e.pointerId);
    setTimerRunning(true);
    sayKid(letter, { interrupt: true, skipDedupe: true });
  };

  const handleTouchDragMove = (e: React.PointerEvent<HTMLImageElement>) => {
    if (e.pointerType === "mouse" || !touchDragRef.current) return;
    e.preventDefault();
    const { offsetX, offsetY } = touchDragRef.current;
    setTouchDragVisual((current) => current ? {
      ...current,
      x: e.clientX - offsetX,
      y: e.clientY - offsetY,
    } : null);
  };

  const handleTouchDragCancel = (e: React.PointerEvent<HTMLImageElement>) => {
    touchDragRef.current = null;
    setTouchDragVisual(null);
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    e.currentTarget.classList.remove("apple--touch-dragging");
  };

  const handleTouchDragEnd = (e: React.PointerEvent<HTMLImageElement>) => {
    if (e.pointerType === "mouse") return;
    const dragged = touchDragRef.current;
    touchDragRef.current = null;
    if (e.currentTarget.hasPointerCapture(e.pointerId)) {
      e.currentTarget.releasePointerCapture(e.pointerId);
    }
    if (!dragged) return;

    // Ignore the dragged apple while hit-testing, otherwise Android WebView
    // reports the apple itself instead of the basket below it.
    const previousPointerEvents = e.currentTarget.style.pointerEvents;
    e.currentTarget.style.pointerEvents = "none";
    const hit = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    e.currentTarget.style.pointerEvents = previousPointerEvents;
    const dropTarget = usesLetterPool
      ? hit?.closest<HTMLElement>(".letter-basket-zone")
      : hit?.closest<HTMLElement>(".basket-zone");

    // Restore the React-controlled falling position only after hit testing, so
    // the apple never flashes back to the tree while the child is dropping it.
    e.currentTarget.classList.remove("apple--touch-dragging");
    setTouchDragVisual(null);
    if (!dropTarget) return;

    handleDrop({
      preventDefault: () => undefined,
      dataTransfer: {
        getData: () => JSON.stringify(dragged),
      },
      currentTarget: dropTarget,
      clientX: e.clientX,
    });
  };

const handleDrop = (e: any) => {
  if (levelIntroActive || countdown !== null || timeUpOpen || gameOverOpen || paused) return;

  e.preventDefault();

  const data = JSON.parse(
    e.dataTransfer.getData("application/json")
  );

  if (!data) return;

  const { letter, id } = data;

  setHasPlayed(true);
  setTimerRunning(true);

  // LETTER POOL (levels 2 and 3)
  if (usesLetterPool) {
    const targetLetter = e.currentTarget.dataset.target ?? "";
    const match = level3Remaining.find(
      (b) => b.letter === letter && b.letter === targetLetter
    );

    if (match) {
      const goodMessages = [
        `Amazing! You matched ${letter}! 🌟`,
        `Awesome job! 🎉`,
        `You did great little learner! 😊`,
        `Fantastic work! ⭐`,
        `Wonderful job! 🧸`,
      ];

      const randomGood =
        goodMessages[
          Math.floor(Math.random() * goodMessages.length)
        ];

      setFeedback(randomGood);

      speakFeedback("Great job!", "nice");

      const updated = level3Remaining.filter(
        (b) => b.letter !== letter
      );

      setLevel3Remaining(updated);

      if (updated.length === 0) {
        const nextPage = poolPage + 1;
        const doneCount = poolPageStart + level3Targets.length;
        if (nextPage < poolPageCount) {
          persistLetterProgress(levelIndex, doneCount, letterDeck.length, false, wrongAttempts);
          applyPoolPage(
            { items: letterDeck, pageSizes: poolPageSizes },
            nextPage,
            levelIndex
          );
          setFeedback("Great! More letters are coming!");
          speakFeedback("More letters!");
        } else {
          void completeLevel(levelIndex, { timeLeft, wrongAttempts });
          persistLetterProgress(
            levelIndex,
            letterDeck.length,
            letterDeck.length,
            levelIndex >= 2,
            wrongAttempts
          );
          if (levelIndex >= 2) {
            setFinalCongratsOpen(true);
            sayKid(
              "Congratulations! Amazing work! You completed all letter levels!",
              { interrupt: true, skipDedupe: true }
            );
          } else {
            setProceedPromptLevel(levelIndex);
          }
        }
      } else {
        persistLetterProgress(
          levelIndex,
          poolPageStart + (level3Targets.length - updated.length),
          letterDeck.length,
          false,
          wrongAttempts
        );
      }
    } else {
      const nextWrong = wrongAttempts + 1;

      setWrongAttempts(nextWrong);

      const encourageMessages = [
        "Great job trying! 😊",
        "Almost there! Keep going 🌈",
        "You can do it superstar! ⭐",
        "Nice try little learner! 🧸",
        "Keep practicing! 🎉",
      ];

      const randomEncourage =
        encourageMessages[
          Math.floor(Math.random() * encourageMessages.length)
        ];

      setFeedback(randomEncourage);

      speakFeedback("Try again!", "try-again");

      persistLetterProgress(
        levelIndex,
        poolPageStart + (level3Targets.length - level3Remaining.length),
        letterDeck.length,
        false,
        nextWrong
      );
    }

    return;
  }

  // NORMAL LEVEL
  const rect = e.currentTarget.getBoundingClientRect();
  const x = e.clientX - rect.left;

  let target = e.currentTarget.dataset.target ?? "";

  if (!target) {
    if (x < rect.width / 3) target = "A";
    else if (x < (rect.width / 3) * 2) target = "B";
    else target = "C";
  }

  if (letter === target && !placedIds.includes(id)) {
    const updated = [...placedIds, id];

    setPlacedIds(updated);

    const goodMessages = [
      "Great job! 🌟",
      "Awesome work! 😊",
      "You did it! 🎉",
      "Fantastic job! ⭐",
      "Amazing work little learner! 🧸",
    ];

    const randomGood =
      goodMessages[
        Math.floor(Math.random() * goodMessages.length)
      ];

    setFeedback(randomGood);

    speakFeedback("Great job!", "nice");

    setSelected(null);

    persistLetterProgress(
      levelIndex,
      updated.length,
      totalItems,
      false,
      wrongAttempts
    );

    if (updated.length === totalItems) {
      void completeLevel(levelIndex, { timeLeft, wrongAttempts });
      setProceedPromptLevel(levelIndex);
    }
  } else {
    const nextWrong = wrongAttempts + 1;

    setWrongAttempts(nextWrong);

    const encourageMessages = [
      "Great job trying! 😊",
      "Almost there! Keep going 🌈",
      "You can do it superstar! ⭐",
      "Nice try little learner! 🧸",
      "Keep practicing! 🎉",
    ];

    const randomEncourage =
      encourageMessages[
        Math.floor(Math.random() * encourageMessages.length)
      ];

    setFeedback(randomEncourage);

    speakFeedback("Try again!", "try-again");

    persistLetterProgress(
      levelIndex,
      placedIds.length,
      totalItems,
      false,
      nextWrong
    );
  }
};

  const handleProceed = () => {
    resetCommon();
    setFinalCongratsOpen(false);
    const nextLevel = Math.min(levelIndex + 1, 2);
    setLevelIndex(nextLevel);
    if (nextLevel >= 1) startPoolLevel(nextLevel);
  };

  const handlePlayAgain = () => {
    // The instruction is shown only after Start Letters Activity. On mobile,
    // Play Again goes directly to 3-2-1; the website retains its old flow.
    if (!mobileApp) setPlaySession((p) => p + 1);
    resetCommon();
    setAdvancedLevelPacks(dealAdvancedLevelPacks());
    setAppleOrder(shuffleAwayFromTargets(levels[0], levels[0]));
    setLevelIndex(0);
    setFinalCongratsOpen(false);
  };

  useEffect(() => {
    if (!("speechSynthesis" in window)) return;
    const onVoicesChanged = () => setVoicesReady(true);
    window.speechSynthesis.addEventListener("voiceschanged", onVoicesChanged);
    void window.speechSynthesis.getVoices();
    return () => {
      window.speechSynthesis.removeEventListener(
        "voiceschanged",
        onVoicesChanged
      );
    };
  }, []);

  useEffect(() => {
    setTimeLeft(levelTimeLimit);
    setTimerRunning(false);
    setCountdown(null);
    setTimeUpOpen(false);
    setWrongAttempts(0);
    warnedSecondsRef.current = new Set();
    if (levelIndex < 1) setAppleOrder(shuffleAwayFromTargets(levels[0], levels[0]));
    if (!mapOpen) onLevelStart();
  }, [levelIndex, levelTimeLimit, onLevelStart, mapOpen]);

  useEffect(() => {
    if (levelIntroActive) setTimerRunning(false);
  }, [levelIntroActive]);

  useEffect(() => {
    if (levelIntroActive) return;
    if (countdown === null) return;
    setTimerRunning(false);
    if (countdown <= 0) {
      setCountdown(null);
      setTimerRunning(true);
      sayKid("Go!", { interrupt: true, skipDedupe: true });
      playKidBeep(0);
      return;
    }
    sayKid(String(countdown), { interrupt: true, skipDedupe: true });
    playKidBeep(countdown);
    const t = window.setTimeout(
      () => setCountdown((p) => (p === null ? null : p - 1)),
      850
    );
    return () => window.clearTimeout(t);
  }, [countdown, levelIntroActive]);

  useEffect(() => {
    if (!timerRunning) return;
    if (levelIntroActive || countdown !== null) return;
    if (proceedPromptLevel !== null || levelSummaryOpen || timeUpOpen || isFinished || paused)
      return;

    if (timeLeft <= 0) {
      setTimerRunning(false);
      setFeedback("Time's up!");
      setTimeUpOpen(true);
      sayKid("Time's up!", { interrupt: true, skipDedupe: true });
      playKidBeep(0);
      return;
    }

    const t = window.setTimeout(() => setTimeLeft((p) => p - 1), 1000);
    return () => window.clearTimeout(t);
  }, [
    timerRunning,
    countdown,
    proceedPromptLevel,
    levelSummaryOpen,
    timeUpOpen,
    isFinished,
    timeLeft,
    paused,
  ]);

  useEffect(() => {
    if (!timerRunning) return;
    if (countdown !== null) return;
    if (proceedPromptLevel !== null || levelSummaryOpen || timeUpOpen || isFinished || paused)
      return;
    if (timeLeft > 5 || timeLeft <= 0) return;
    if (warnedSecondsRef.current.has(timeLeft)) return;

    warnedSecondsRef.current.add(timeLeft);
    sayKid(String(timeLeft), { interrupt: true, skipDedupe: true });
    playKidBeep(timeLeft);
  }, [
    timerRunning,
    countdown,
    proceedPromptLevel,
    levelSummaryOpen,
    timeUpOpen,
    isFinished,
    timeLeft,
    paused,
  ]);

  return (
    <div className={`cq-page${mobileApp ? " cq-page--mobile-app" : ""}${isFinished ? " cq-page--finished" : ""}`}>
      {mapOpen && (
        <QuestLevelSelect
          gameId={LETTER_GAME_INTRO.gameId}
          unlockedCount={unlockedCount}
          levelStars={levelStars}
          onSelectLevel={(index) => {
            setWrongAttempts(0);
            const packs = dealAdvancedLevelPacks(advancedLevelPacks, index - 2);
            setAdvancedLevelPacks(packs);
            setLevelIndex(index);
            if (index >= 1) startPoolLevel(index, packs);
            else setAppleOrder(shuffleAwayFromTargets(levels[0], levels[0]));
            setMapOpen(false);
          }}
          onBack={() => navigate("/quest/letter", { replace: true })}
        />
      )}
      {mobileApp && !isLandscape && (
        <div className="cq-rotate-notice" role="status" aria-live="polite">
          <span className="cq-phone-icon" aria-hidden="true">📱</span>
          <strong>Turn your device sideways!</strong>
          <p>Letters Quest needs landscape mode before you can play.</p>
          <span className="cq-turn-arrow" aria-hidden="true">↻</span>
        </div>
      )}
      <GameExitGesture className="cq-back-btn" onExit={() => setMapOpen(true)} />
      <KidGameTitle className="cq-title" fitHud>
        Match the Letters!
      </KidGameTitle>
      <div className="cq-level-meta-row">
        <div className="cq-level-meta">
          <strong className="cq-level-pill">Level {levelIndex + 1}</strong>
          <LiveStarHud timeLeft={timeLeft} tried={progress > 0 || wrongAttempts > 0} wrong={wrongAttempts} />
          {usesLetterPool && poolPageCount > 1 ? (
            <strong className="cq-level-pill">Page {poolPage + 1}/{poolPageCount}</strong>
          ) : null}
          <span className="cq-timer-pill">⏱ {timeLeft}s</span>
        </div>
        <div className="cq-sound-buttons">
          <ChildMusicToggle />
          <button
            type="button"
            className="cq-sound-toggle cq-effects-toggle"
            onClick={() => {
              setSoundEnabled((prev) => {
                const next = !prev;
                if (!next && "speechSynthesis" in window) {
                  window.speechSynthesis.cancel();
                }
                return next;
              });
            }}
            aria-label={soundEnabled ? "Mute voice" : "Unmute voice"}
            title={soundEnabled ? "Mute Voice" : "Unmute Voice"}
          >
            {soundEnabled ? "🔊" : "🔇"}
          </button>
          <GamePauseButton onClick={() => setPaused(true)} />
        </div>
      </div>

      <div className={`game-container level-${levelIndex}${usesLetterPool ? " letter-pool" : ""} ${
        levelIntroActive || countdown !== null || timeUpOpen || paused ||
        proceedPromptLevel !== null || levelSummaryOpen || finalCongratsOpen
          ? "apples-paused"
          : ""
      }`}>

          <LevelIntroOverlay
            isOpen={levelIntroActive && introEnabled}
            content={LETTER_GAME_INTRO}
          />

          <GamePausePopup
            open={paused}
            subtitle="Ready to match more letters?"
            onPlay={() => setPaused(false)}
            onMap={() => { setPaused(false); setMapOpen(true); }}
          />

          {countdown !== null && (
            <GameOverlay isOpen={countdown !== null}>
              <GamePopup
                title={<Countdown value={countdown} />}
                subtitle={COUNTDOWN_READY_SUBTITLE}
              />
            </GameOverlay>
          )}

          <GameOverPopup
            open={gameOverOpen}
            onLesson={() => navigate("/lesson/letters")}
            onReplay={() => {
              setGameOverOpen(false);
              resetCurrentLevel();
              if (!mobileApp) setPlaySession((n) => n + 1);
            }}
          />
          {timeUpOpen && !gameOverOpen && (
            <GameOverlay isOpen={timeUpOpen}>
              <GamePopup
                title="⏰ Time's up!"
                subtitle={`Progress: ${progress}/${totalItems} | Wrong Attempts: ${wrongAttempts}`}
                buttons={
                  levelIndex < 2
                    ? canProceedAfterTimeUp
                      ? [
                          {
                            label: `Proceed to Level ${levelIndex + 2}`,
                            onClick: () => {
                              setTimeUpOpen(false);
                              handleProceed();
                            },
                          },
                          {
                            label: "Replay Level",
                            onClick: () => {
                              setTimeUpOpen(false);
                              resetCurrentLevel();
                            },
                            variant: "secondary",
                          },
                        ]
                      : [
                          {
                            label: "Back to Games",
                            onClick: () => {
                              setTimeUpOpen(false);
                              navigate("/quest/letter");
                            },
                          },
                          {
                            label: "Replay Level",
                            onClick: () => {
                              setTimeUpOpen(false);
                              resetCurrentLevel();
                            },
                            variant: "secondary",
                          },
                        ]
                    : [
                        {
                          label: "Back to Games",
                          onClick: () => {
                            setTimeUpOpen(false);
                            navigate("/quest/letter");
                          },
                          variant: "secondary",
                        },
                        {
                          label: "Replay Level",
                          onClick: () => {
                            setTimeUpOpen(false);
                            resetCurrentLevel();
                          },
                        },
                      ]
                }
              />
            </GameOverlay>
          )}

          {/* LEVEL COMPLETE PROMPT */}
          {proceedPromptLevel !== null && levelIndex < 2 && (
            <GameOverlay isOpen={proceedPromptLevel !== null}>
              <GamePopup
                  title="🎉 Awesome!"
                  timeLeft={timeLeft}
                  wrong={wrongAttempts}
                  subtitle={`Level ${levelIndex + 1} complete! Proceed to the next level?`}
                  buttons={[
                  {
                    label: "Yes",
                    onClick: handleProceed,
                    variant: "yes",
                  },
                  {
                    label: "No",
                    onClick: () => {
                      setProceedPromptLevel(null);
                      setLevelSummaryOpen(true);
                    },
                    variant: "no",
                  },
                ]}
              />
            </GameOverlay>
          )}

          {/* SUMMARY POPUP AFTER "No" */}
          {levelSummaryOpen && levelIndex < 2 && (
            <GameOverlay isOpen={levelSummaryOpen}>
              <GamePopup
                title={feedback ? feedback : "Great job!"}
                timeLeft={timeLeft}
                wrong={wrongAttempts}
                subtitle={`Progress: ${progress}/${totalItems} | Wrong Attempts: ${wrongAttempts}`}
                buttons={[
                  {
                    label: "Back to Games",
                    onClick: () => {
                      setLevelSummaryOpen(false);
                      navigate("/quest/letter");
                    },
                    variant: "no",
                  },
                  {
                    label: "Replay Level",
                    onClick: () => {
                      setLevelSummaryOpen(false);
                      resetCurrentLevel();
                    },
                    variant: "yes",
                  },
                ]}
              />
            </GameOverlay>
          )}

          <IdleAnswerHint active={timerRunning && !paused && !mapOpen && !levelIntroActive && countdown === null && !timeUpOpen && !gameOverOpen && !isFinished && !touchDragVisual && progress < totalItems} questionKey={`${levelIndex}-${progress}`} sourceSelector="[data-letter-hint-source]" destinationSelector={`[data-target="${usesLetterPool ? level3Remaining[0]?.letter : appleOrder.find(a => !placedIds.includes(a.id))?.letter}"]`} />
          {/* APPLES */}
          {usesLetterPool
            ? level3Remaining.map((a, appleIndex) => {
                const slotIndex = level3Targets.findIndex((target) => target.letter === a.letter);
                return (
                <img
                  key={`${levelIndex}-${poolPage}-${a.letter}`}
                  src={a.apple}
                  alt={`Apple with the letter ${a.letter}`}
                  data-letter-hint-source="true"
                  draggable={!mobileApp && !levelIntroActive && countdown === null && !timeUpOpen}
                  onDragStart={(e) => handleDragStart(e, a.letter, slotIndex)}
                  onPointerDown={(e) => handleTouchDragStart(e, a.letter, slotIndex)}
                  onPointerMove={handleTouchDragMove}
                  onPointerUp={handleTouchDragEnd}
                  onPointerCancel={handleTouchDragCancel}
                  className={`apple apple--l3 ${touchDragVisual?.id === slotIndex ? "apple--touch-dragging" : ""}`}
                  style={{
                    left: `${
                      level3Remaining.length === 1
                        ? 50
                        : 12 + (appleIndex * 76) / (level3Remaining.length - 1)
                    }%`,
                  }}
                />
                );
              })
            : appleOrder.map(
                (a, i) =>
                  !placedIds.includes(a.id) && (
                    <img
                      key={a.id}
                      data-letter-hint-source="true"
                      src={a.img}
                      draggable={!mobileApp && !levelIntroActive && countdown === null && !timeUpOpen}
                      onClick={() => setSelected(a.letter)}
                      onDragStart={(e) => handleDragStart(e, a.letter, a.id)}
                      onPointerDown={(e) => handleTouchDragStart(e, a.letter, a.id)}
                      onPointerMove={handleTouchDragMove}
                      onPointerUp={handleTouchDragEnd}
                      onPointerCancel={handleTouchDragCancel}
                      className={`apple ${selected === a.letter ? "selected" : ""} ${touchDragVisual?.id === a.id ? "apple--touch-dragging" : ""}`}
                      style={{
                        left: `${
                          appleOrder.length === 1
                            ? 50
                            : 26 + (i * 48) / (appleOrder.length - 1)
                        }%`,
                      }}
                    />
                  )
              )}

          <img src={bear} className="bear" />

          <div className="basket-set">
            {usesLetterPool ? (
              <div className="level3-baskets">
                {level3Targets.map((b, i) => (
                  <div
                    key={i}
                    className="letter-basket-zone"
                    data-target={b.letter}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={handleDrop}
                  >
                    <img src={b.basket} alt={`Basket for the letter ${b.letter}`} className="basket-img" />
                  </div>
                ))}
              </div>
            ) : (
              <>
                <img src={basketSet} className="basket-img" />
                <div className="basket-zones">
                  {['A', 'B', 'C'].map((target) => (
                    <div
                      key={target}
                      data-target={target}
                      className="basket-zone"
                      onDragOver={(e) => e.preventDefault()}
                      onDrop={handleDrop}
                    />
                  ))}
                </div>
              </>
            )}
          </div>
        </div>

      <div className="cq-panel">
        <div className="cq-message">
          {!hasPlayed
            ? "Drag each apple into the correct basket!"
            : isFinished
            ? "Awesome!"
            : feedback}
        </div>

        <div className="cq-score">
          Progress: {progress}/{totalItems} | Wrong Attempts: {wrongAttempts}
        </div>

        {isFinished && (
          <div className="cq-actions">
            <button className="play-btn" onClick={() => navigate("/quest/letter")}>
              Games
            </button>
          </div>
        )}
      </div>

      {touchDragVisual && (
        <img
          src={touchDragVisual.src}
          className="letter-drag-preview"
          aria-hidden="true"
          style={{
            left: touchDragVisual.x,
            top: touchDragVisual.y,
            width: touchDragVisual.width,
            height: touchDragVisual.height,
          }}
        />
      )}

      {isFinished && (
        <GameOverlay isOpen={isFinished}>
          <GamePopup
            title="Amazing! You completed all letter levels!"
            recording={soundEnabled ? "finishletters" : undefined}
            timeLeft={timeLeft}
            wrong={wrongAttempts}
            subtitle={`Progress: ${progress}/${totalItems} | Wrong Attempts: ${wrongAttempts}`}
            buttons={[
              { label: "Games", onClick: () => navigate("/quest/letter"), variant: "yes" },
            ]}
          />
        </GameOverlay>
      )}
    </div>
  );
}
