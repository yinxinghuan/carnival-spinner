import "./style.css";

type AnimationItem = import("lottie-web").AnimationItem;
type CarnivalExperienceInstance = import("./CarnivalExperience").CarnivalExperience;

interface LeaderboardRow {
  user_id: string | number;
  score: string | number;
  rank: number;
  user_name?: string;
  head_url?: string;
}

interface AigramBridge {
  telegramId: string | null;
  gameUuid: string | null;
  canRank: boolean;
  callAigramAPI: (url: string, method?: string, data?: unknown) => Promise<unknown>;
  postAigramAPI: (url: string, data: unknown) => void;
  openAigramProfile: (userId: string) => void;
}

declare global {
  interface Window {
    Aigram?: AigramBridge;
  }
}

const app = document.querySelector<HTMLElement>("#app");
const canvas = document.querySelector<HTMLCanvasElement>(".cs__canvas");
const entry = document.querySelector<HTMLElement>(".cs__entry");
const introArt = document.querySelector<HTMLElement>(".cs__intro-art");
const enterButton = document.querySelector<HTMLButtonElement>(".cs__enter");
const loadingLabel = document.querySelector<HTMLElement>(".cs__loading");
const tickets = Array.from(document.querySelectorAll<HTMLElement>(".cs__tickets i"));
const ticketValues = tickets.map((ticket) => ticket.querySelector<HTMLElement>("span"));
const champion = document.querySelector<HTMLButtonElement>(".cs__champion");
const championAvatar = document.querySelector<HTMLElement>(".cs__champion-avatar");
const championName = document.querySelector<HTMLElement>(".cs__champion-name");
const championScore = document.querySelector<HTMLElement>(".cs__champion-score");
const finalScore = document.querySelector<HTMLElement>(".cs__final-score");
const finalEquation = document.querySelector<HTMLElement>(".cs__final-equation");
const finalTotal = document.querySelector<HTMLElement>(".cs__final-total");
const leaderboard = document.querySelector<HTMLElement>(".cs__leaderboard");
const leaderboardTitle = document.querySelector<HTMLElement>(".cs__leaderboard h2");
const leaderboardList = document.querySelector<HTMLElement>(".cs__leaderboard-list");
const leaderboardClose = document.querySelector<HTMLButtonElement>(".cs__leaderboard-close");
const ghost = document.querySelector<HTMLElement>(".cs__ghost");
const leverBeacon = document.querySelector<HTMLElement>(".cs__lever-beacon");
const confetti = document.querySelector<HTMLElement>(".cs__confetti");
const error = document.querySelector<HTMLElement>(".cs__error");
const retry = document.querySelector<HTMLButtonElement>(".cs__retry");

if (
  !app ||
  !canvas ||
  !entry ||
  !introArt ||
  !enterButton ||
  !loadingLabel ||
  !champion ||
  !championAvatar ||
  !championName ||
  !championScore ||
  !finalScore ||
  !finalEquation ||
  !finalTotal ||
  !leaderboard ||
  !leaderboardTitle ||
  !leaderboardList ||
  !leaderboardClose ||
  !ghost ||
  !leverBeacon ||
  !confetti ||
  !error ||
  !retry
) {
  throw new Error("Carnival Spinner interface is incomplete.");
}

const baseline = new URLSearchParams(window.location.search).get("baseline") === "1";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const zh = (navigator.language || "").toLowerCase().startsWith("zh");
const assetUrl = (name: string): string =>
  new URL(`./assets/${name}`, document.baseURI).href;

app.classList.toggle("is-baseline", baseline);
app.style.setProperty("--cs-intro-image", `url("${assetUrl("intro-bg.jpg")}")`);

let lottieAnimation: AnimationItem | null = null;
let lottieLoading: Promise<void> | null = null;

let experience: CarnivalExperienceInstance | null = null;
let initialized = false;
let loading = false;
let visible = baseline;
let started = false;
let userActed = false;
let progress = 0;
let roundValues: number[] = [];
let roundLocked = false;
let preRunBest = 0;
let preRunBestKnown = false;
let roundSnapshotTaken = false;
let leaderboardRows: LeaderboardRow[] = [];
let leaderboardLoaded = false;
let ghostTimer = 0;
let ghostRaf = 0;
let beaconTimer = 0;
let finaleTimer = 0;

const ensureLottie = (): Promise<void> => {
  if (lottieAnimation) return Promise.resolve();
  if (lottieLoading) return lottieLoading;

  lottieLoading = import("lottie-web").then(({ default: lottie }) => {
    lottieAnimation = lottie.loadAnimation({
      container: introArt,
      renderer: "svg",
      loop: true,
      autoplay: true,
      path: assetUrl("crnvlintro.json"),
    });
    lottieAnimation.addEventListener("loopComplete", () => {
      lottieAnimation?.goToAndPlay(120, true);
    });
  });
  return lottieLoading;
};

const setTickets = (values: number[]): void => {
  tickets.forEach((ticket, index) => {
    const value = values[index];
    ticket.classList.toggle("is-punched", value !== undefined);
    if (ticketValues[index]) ticketValues[index]!.textContent = value === undefined ? "·" : String(value);
  });
};

const rowsFromResponse = (response: unknown): LeaderboardRow[] => {
  if (Array.isArray(response)) return response as LeaderboardRow[];
  if (!response || typeof response !== "object") return [];
  const data = (response as { data?: unknown }).data;
  return Array.isArray(data) ? (data as LeaderboardRow[]) : [];
};

const createAvatar = (row: LeaderboardRow, className: string): HTMLElement => {
  const holder = document.createElement("span");
  holder.className = className;
  const name = (row.user_name || "?").trim();
  const initial = (name.charAt(0) || "?").toUpperCase();
  holder.textContent = initial;
  if (row.head_url) {
    const image = document.createElement("img");
    image.src = row.head_url;
    image.alt = "";
    image.draggable = false;
    image.addEventListener("error", () => {
      holder.textContent = initial;
    }, { once: true });
    holder.replaceChildren(image);
  }
  return holder;
};

const renderLeaderboard = (): void => {
  const A = window.Aigram;
  if (!A?.canRank) {
    champion.hidden = true;
    return;
  }

  leaderboardRows.sort((left, right) => Number(left.rank || 999) - Number(right.rank || 999));
  const top = leaderboardRows[0];
  champion.hidden = false;
  championAvatar.replaceChildren();
  if (top) {
    const isMe = String(top.user_id) === String(A.telegramId);
    championAvatar.hidden = isMe;
    if (!isMe) {
      const initial = ((top.user_name || "?").trim().charAt(0) || "?").toUpperCase();
      championAvatar.textContent = initial;
      if (top.head_url) {
        const image = document.createElement("img");
        image.src = top.head_url;
        image.alt = "";
        image.draggable = false;
        image.addEventListener("error", () => {
          championAvatar.textContent = initial;
        }, { once: true });
        championAvatar.replaceChildren(image);
      }
    }
    championName.textContent = isMe ? (zh ? "你" : "YOU") : (top.user_name || "?");
    championScore.textContent = String(Number(top.score) || 0);
  } else {
    championAvatar.hidden = false;
    championAvatar.textContent = "?";
    championName.textContent = zh ? "排行榜" : "LEADERS";
    championScore.textContent = "";
  }

  if (leaderboard.hidden) return;
  leaderboardList.replaceChildren();
  if (!leaderboardRows.length) {
    const empty = document.createElement("p");
    empty.className = "cs__leaderboard-empty";
    empty.textContent = zh ? "完成三次旋转，成为第一位上榜玩家。" : "Finish three spins and claim the first ticket.";
    leaderboardList.append(empty);
    return;
  }

  leaderboardRows.forEach((row) => {
    const isMe = String(row.user_id) === String(A.telegramId);
    const item = document.createElement(isMe ? "div" : "button");
    item.className = `cs__leaderboard-row${isMe ? " is-me" : ""}`;
    if (item instanceof HTMLButtonElement) item.type = "button";

    const rank = document.createElement("span");
    rank.className = "cs__leaderboard-rank";
    rank.textContent = `#${row.rank}`;
    const name = document.createElement("span");
    name.className = "cs__leaderboard-name";
    name.textContent = isMe ? (zh ? "你" : "YOU") : (row.user_name || "?");
    const points = document.createElement("span");
    points.className = "cs__leaderboard-points";
    points.textContent = String(Number(row.score) || 0);
    item.append(rank);
    if (!isMe) item.append(createAvatar(row, "cs__leaderboard-avatar"));
    item.append(name, points);

    if (!isMe && row.user_id) {
      item.addEventListener("click", () => A.openAigramProfile(String(row.user_id)));
    }
    leaderboardList.append(item);
  });
};

const refreshLeaderboard = async (): Promise<void> => {
  const A = window.Aigram;
  if (!A?.canRank || !A.gameUuid) {
    champion.hidden = true;
    return;
  }
  try {
    const response = await A.callAigramAPI(
      `/note/aigram/ai/game/rank/score/list/by/session_id?session_id=${encodeURIComponent(A.gameUuid)}`,
      "GET",
    );
    leaderboardRows = rowsFromResponse(response);
    leaderboardLoaded = true;
    renderLeaderboard();
  } catch {
    // Ranking is secondary; preserve the last successful board.
  }
};

const openLeaderboard = (): void => {
  if (!window.Aigram?.canRank) return;
  leaderboard.hidden = false;
  renderLeaderboard();
  void refreshLeaderboard();
};

const trySendBeatNotify = async (score: number): Promise<void> => {
  const A = window.Aigram;
  if (!A?.canRank || !A.gameUuid || !A.telegramId || !preRunBestKnown || score <= preRunBest) return;
  try {
    const response = await A.callAigramAPI(
      `/note/aigram/ai/game/rank/score/list/by/session_id?session_id=${encodeURIComponent(A.gameUuid)}`,
      "GET",
    );
    const rows = rowsFromResponse(response);
    leaderboardRows = rows;
    renderLeaderboard();
    const meId = String(A.telegramId);
    const freshMe = rows.find((row) => String(row.user_id) === meId);
    if (freshMe && Number(freshMe.score) > score) return;
    const beaten = rows
      .filter((row) => String(row.user_id) !== meId)
      .map((row) => ({ id: String(row.user_id), score: Number(row.score) || 0 }))
      .filter((row) => row.score > preRunBest && row.score < score)
      .sort((left, right) => right.score - left.score)[0];
    if (!beaten) return;
    A.postAigramAPI("/note/aigram/ai/game/record/play", {
      session_id: A.gameUuid,
      event: "score_beat",
      config_json: {
        actions: [{
          type: "notify",
          target_user_id: beaten.id,
          image: {
            ref_url: "https://yinxinghuan.github.io/games/posters/carnival-spinner.png",
            prompt: "A richly lit vintage midnight carnival wheel and brass pull lever, miniature theatrical fairground, warm amber bulbs against a deep black night.",
          },
          message: {
            template: `{sender_name} just beat your record with ${score} points on Carnival Spinner.`,
            variables: ["sender_name"],
          },
        }],
      },
    });
  } catch {
    // Notifications must never interrupt the game.
  }
};

const submitFinalScore = async (score: number): Promise<void> => {
  const A = window.Aigram;
  if (!A?.canRank || !A.gameUuid) return;
  try {
    await A.callAigramAPI("/note/aigram/ai/game/rank/score/save", "POST", {
      session_id: A.gameUuid,
      score: Math.round(score),
    });
    await trySendBeatNotify(score);
    window.setTimeout(() => void refreshLeaderboard(), 900);
  } catch {
    // Score saving is best-effort and never blocks the local finale.
  }
};

const cancelGhost = (): void => {
  userActed = true;
  window.clearTimeout(ghostTimer);
  window.clearTimeout(beaconTimer);
  cancelAnimationFrame(ghostRaf);
  ghost.classList.remove("is-guiding");
  leverBeacon.classList.remove("is-visible");
};

const startExperience = (): void => {
  if (!experience || started) return;
  started = true;
  app.classList.add("is-started");
  experience.start();
  experience.setActive(visible && !document.hidden);
  lottieAnimation?.stop();

  if (!baseline && !userActed) {
    beaconTimer = window.setTimeout(() => {
      if (!experience || userActed) return;
      const point = experience.getLeverPoint();
      leverBeacon.style.left = `${point.x}px`;
      leverBeacon.style.top = `${point.y}px`;
      leverBeacon.classList.add("is-visible");
    }, reducedMotion ? 0 : 980);
  }

  if (!baseline && !userActed && !reducedMotion) {
    ghostTimer = window.setTimeout(() => {
      if (!experience || userActed) return;
      const point = experience.getLeverPoint();
      ghost.style.left = `${point.x}px`;
      ghost.style.top = `${point.y}px`;
      ghost.classList.add("is-guiding");
      const began = performance.now();
      const duration = 760;
      const drive = (now: number): void => {
        if (!experience || userActed) return;
        const amount = Math.min(1, (now - began) / duration);
        experience.demoPull(amount);
        if (amount < 1) {
          ghostRaf = requestAnimationFrame(drive);
        } else {
          experience.finishDemoPull();
          window.setTimeout(() => ghost.classList.remove("is-guiding"), 240);
        }
      };
      ghostRaf = requestAnimationFrame(drive);
    }, 2100);
  }
};

const createConfetti = (): void => {
  if (!experience || reducedMotion) return;
  confetti.replaceChildren();
  const origin = experience.getResultPoint();
  const colors = ["#e7c98a", "#a44938", "#4d8b87"];

  for (let index = 0; index < 18; index += 1) {
    const piece = document.createElement("i");
    const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
    const distance = 64 + Math.random() * 150;
    piece.style.left = `${origin.x}px`;
    piece.style.top = `${origin.y}px`;
    piece.style.setProperty("--cs-x", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--cs-y", `${Math.sin(angle) * distance + 70}px`);
    piece.style.setProperty("--cs-r", `${-180 + Math.random() * 360}deg`);
    piece.style.setProperty("--cs-delay", `${Math.random() * 90}ms`);
    piece.style.setProperty("--cs-life", `${900 + Math.random() * 350}ms`);
    piece.style.background = colors[index % colors.length];
    confetti.append(piece);
  }
};

const runFinale = (values: number[]): void => {
  window.clearTimeout(finaleTimer);
  const score = values.reduce((total, value) => total + value, 0);
  roundLocked = true;
  experience?.setInputEnabled(false);
  finalEquation.textContent = values.join(" + ");
  finalTotal.textContent = String(score);
  finalScore.hidden = false;
  app.classList.add("is-finale");
  createConfetti();
  experience?.enableAudio();
  void submitFinalScore(score);
  finaleTimer = window.setTimeout(() => {
    app.classList.remove("is-finale");
    confetti.replaceChildren();
    finalScore.hidden = true;
    progress = 0;
    roundValues = [];
    roundLocked = false;
    preRunBestKnown = false;
    roundSnapshotTaken = false;
    setTickets(roundValues);
    experience?.setInputEnabled(true);
  }, 3200);
};

const buildExperience = async (): Promise<void> => {
  if (initialized || loading) return;
  loading = true;
  error.hidden = true;
  app.classList.remove("has-error");
  loadingLabel.textContent = "LOADING THE MIDNIGHT FAIR";

  try {
    void ensureLottie();
    const { CarnivalExperience } = await import("./CarnivalExperience");
    experience = new CarnivalExperience(canvas, baseline, {
      onSpinStart: () => app.classList.add("is-spinning"),
      onSpinEnd: (answer, countsTowardRound) => {
        app.classList.remove("is-spinning");
        if (baseline || !countsTowardRound || roundLocked) return;
        if (!roundSnapshotTaken) {
          const A = window.Aigram;
          const meId = String(A?.telegramId || "");
          const myRow = leaderboardRows.find((row) => String(row.user_id) === meId);
          preRunBest = myRow ? Number(myRow.score) || 0 : 0;
          preRunBestKnown = Boolean(A?.canRank && leaderboardLoaded);
          roundSnapshotTaken = true;
        }
        roundValues.push(answer);
        progress = roundValues.length;
        setTickets(roundValues);
        if (progress >= 3) runFinale([...roundValues]);
      },
      onUserIntent: () => {
        cancelGhost();
        experience?.enableAudio();
      },
    });
    await experience.load();
    initialized = true;
    loading = false;
    app.classList.add("is-ready");
    enterButton.disabled = false;
    loadingLabel.textContent = "";

    if (!baseline) {
      window.setTimeout(startExperience, reducedMotion ? 0 : 420);
    }
  } catch (caught) {
    console.error(caught);
    experience?.dispose();
    experience = null;
    initialized = false;
    loading = false;
    app.classList.add("has-error");
    error.hidden = false;
    loadingLabel.textContent = "";
  }
};

const retryLoad = (): void => {
  experience?.dispose();
  experience = null;
  initialized = false;
  started = false;
  progress = 0;
  roundValues = [];
  roundLocked = false;
  preRunBestKnown = false;
  roundSnapshotTaken = false;
  setTickets(roundValues);
  finalScore.hidden = true;
  app.classList.remove("is-ready", "is-started", "has-error");
  void buildExperience();
};

if (zh) {
  leaderboardTitle.textContent = "排行榜";
  leaderboardClose.textContent = "关闭";
  finalScore.querySelector<HTMLElement>(".cs__final-kicker")!.textContent = "三轮结果";
  finalScore.querySelector<HTMLElement>(".cs__final-label")!.textContent = "积分";
}

enterButton.disabled = true;
enterButton.addEventListener("pointerdown", () => {
  cancelGhost();
  experience?.enableAudio();
  startExperience();
});
retry.addEventListener("click", retryLoad);
champion.addEventListener("click", openLeaderboard);
leaderboardClose.addEventListener("click", () => {
  leaderboard.hidden = true;
});
leaderboard.addEventListener("click", (event) => {
  if (event.target === leaderboard) leaderboard.hidden = true;
});

window.addEventListener("keydown", (event) => {
  if (event.code !== "Space" || !experience || !started) return;
  event.preventDefault();
  cancelGhost();
  experience.enableAudio();
  experience.triggerKeyboardPull();
});

document.addEventListener("visibilitychange", () => {
  experience?.setActive(visible && !document.hidden && started);
});

const observer = new IntersectionObserver(
  (entries) => {
    visible = entries.some((item) => item.isIntersecting && item.intersectionRatio > 0.05);
    if (visible && !initialized) void buildExperience();
    experience?.setActive(visible && !document.hidden && started);
  },
  { threshold: [0, 0.05, 0.2] },
);
observer.observe(app);

if (baseline) void buildExperience();
if (!baseline) void refreshLeaderboard();

window.addEventListener("pagehide", () => {
  observer.disconnect();
  lottieAnimation?.destroy();
  lottieAnimation = null;
  experience?.dispose();
  experience = null;
});

Object.assign(window, {
  __CARNIVAL_QA__: {
    start: startExperience,
    retry: retryLoad,
    getState: () => ({
      baseline,
      initialized,
      started,
      visible,
      progress,
      roundValues: [...roundValues],
      roundLocked,
      cameraTarget: "portrait-z-5.9",
      canRank: Boolean(window.Aigram?.canRank),
      userActed,
      error: !error.hidden,
    }),
  },
});
