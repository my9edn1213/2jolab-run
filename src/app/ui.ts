export type ViewName = "home" | "session" | "result" | "progress" | "log";

export interface AppUI {
  show(view: ViewName): void;
  getCurrent(): ViewName;
  root: HTMLElement;
  mounts: Record<ViewName, HTMLElement>;
}

const VIEW_IDS: ViewName[] = ["home", "session", "result", "progress", "log"];

export function createAppUI(root: HTMLElement): AppUI {
  root.innerHTML = `
    <section id="view-home" class="view" data-view="home"></section>
    <section id="view-session" class="view" data-view="session"></section>
    <section id="view-result" class="view" data-view="result"></section>
    <section id="view-progress" class="view" data-view="progress"></section>
    <section id="view-log" class="view" data-view="log"></section>
  `;

  const mounts = {} as Record<ViewName, HTMLElement>;
  for (const name of VIEW_IDS) {
    const el = root.querySelector<HTMLElement>(`[data-view="${name}"]`);
    if (!el) throw new Error(`Missing mount for ${name}`);
    mounts[name] = el;
  }

  let current: ViewName = "home";

  const applyHash = (view: ViewName) => {
    const next = `#${view}`;
    if (location.hash !== next) {
      history.replaceState(null, "", next);
    }
  };

  const show = (view: ViewName) => {
    current = view;
    for (const name of VIEW_IDS) {
      mounts[name].classList.toggle("is-active", name === view);
    }
    applyHash(view);
  };

  const fromHash = (): ViewName => {
    const raw = location.hash.replace(/^#/, "");
    if ((VIEW_IDS as string[]).includes(raw)) return raw as ViewName;
    return "home";
  };

  window.addEventListener("hashchange", () => {
    show(fromHash());
  });

  show(fromHash());

  return { show, getCurrent: () => current, root, mounts };
}
