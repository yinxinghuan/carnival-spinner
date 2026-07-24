import "./style.css";

type AnimationItem = import("lottie-web").AnimationItem;
type CarnivalExperienceInstance = import("./CarnivalExperience").CarnivalExperience;

const app = document.querySelector<HTMLElement>("#app");
const canvas = document.querySelector<HTMLCanvasElement>(".cs__canvas");
const entry = document.querySelector<HTMLElement>(".cs__entry");
const introArt = document.querySelector<HTMLElement>(".cs__intro-art");
const enterButton = document.querySelector<HTMLButtonElement>(".cs__enter");
const loadingLabel = document.querySelector<HTMLElement>(".cs__loading");
const tickets = Array.from(document.querySelectorAll<HTMLElement>(".cs__tickets i"));
const ghost = document.querySelector<HTMLElement>(".cs__ghost");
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
  !ghost ||
  !confetti ||
  !error ||
  !retry
) {
  throw new Error("Carnival Spinner interface is incomplete.");
}

const baseline = new URLSearchParams(window.location.search).get("baseline") === "1";
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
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
let ghostTimer = 0;
let ghostRaf = 0;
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

const setTickets = (count: number): void => {
  tickets.forEach((ticket, index) => {
    ticket.classList.toggle("is-punched", index < count);
  });
};

const cancelGhost = (): void => {
  userActed = true;
  window.clearTimeout(ghostTimer);
  cancelAnimationFrame(ghostRaf);
  ghost.classList.remove("is-guiding");
};

const startExperience = (): void => {
  if (!experience || started) return;
  started = true;
  app.classList.add("is-started");
  experience.start();
  experience.setActive(visible && !document.hidden);
  lottieAnimation?.stop();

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

  for (let index = 0; index < 28; index += 1) {
    const piece = document.createElement("i");
    const angle = -Math.PI * 0.9 + Math.random() * Math.PI * 0.8;
    const distance = 64 + Math.random() * 150;
    piece.style.left = `${origin.x}px`;
    piece.style.top = `${origin.y}px`;
    piece.style.setProperty("--cs-x", `${Math.cos(angle) * distance}px`);
    piece.style.setProperty("--cs-y", `${Math.sin(angle) * distance + 70}px`);
    piece.style.setProperty("--cs-r", `${-180 + Math.random() * 360}deg`);
    piece.style.setProperty("--cs-delay", `${Math.random() * 90}ms`);
    piece.style.setProperty("--cs-life", `${900 + Math.random() * 450}ms`);
    piece.style.background = colors[index % colors.length];
    confetti.append(piece);
  }
};

const runFinale = (): void => {
  window.clearTimeout(finaleTimer);
  app.classList.add("is-finale");
  createConfetti();
  experience?.enableAudio();
  finaleTimer = window.setTimeout(() => {
    app.classList.remove("is-finale");
    confetti.replaceChildren();
    progress = 0;
    setTickets(progress);
  }, 1600);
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
      onSpinEnd: () => {
        app.classList.remove("is-spinning");
        if (baseline) return;
        progress += 1;
        setTickets(progress);
        if (progress >= 3) runFinale();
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
  app.classList.remove("is-ready", "is-started", "has-error");
  void buildExperience();
};

enterButton.disabled = true;
enterButton.addEventListener("pointerdown", () => {
  cancelGhost();
  experience?.enableAudio();
  startExperience();
});
retry.addEventListener("click", retryLoad);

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
      userActed,
      error: !error.hidden,
    }),
  },
});
