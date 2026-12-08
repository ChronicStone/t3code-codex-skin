// T3 Vulcan (codex-skin) for T3 Code: small DOM tweaks that CSS alone can't do.
// Toggle the whole skin with Ctrl+Alt+K (remembered in localStorage); Ctrl+Alt+V opens the T3 Vulcan Control Center; Ctrl+Alt+J opens the thread switcher.
(() => {
  const STORAGE_KEY = "codex-skin:disabled";
  const root = document.documentElement;

  // One-time: follow the macOS appearance. Runs before T3's runtime reads the setting;
  // picking Light or Dark in Settings > Appearance afterwards sticks.
  // T3 Vulcan picks the appearance itself, never macOS: dark unless chosen otherwise from the
  // rail menu. Written before T3's runtime reads its setting; switched live with a storage event.
  const APPEARANCE_KEY = "codex-skin:appearance";
  const T3_APPEARANCE_KEY = "t3code:theme-appearance-mode";
  const skinAppearance = () => {
    try {
      return localStorage.getItem(APPEARANCE_KEY) === "light" ? "light" : "dark";
    } catch {
      return "dark";
    }
  };
  const setAppearance = (mode) => {
    try {
      const old = localStorage.getItem(T3_APPEARANCE_KEY);
      localStorage.setItem(APPEARANCE_KEY, mode);
      localStorage.setItem(T3_APPEARANCE_KEY, mode);
      window.dispatchEvent(new StorageEvent("storage", { key: T3_APPEARANCE_KEY, oldValue: old, newValue: mode, storageArea: localStorage }));
    } catch {}
  };
  try {
    localStorage.setItem(T3_APPEARANCE_KEY, skinAppearance());
  } catch {}

  const setEnabled = (enabled) => {
    root.classList.toggle("codex-skin", enabled);
    try {
      if (enabled) localStorage.removeItem(STORAGE_KEY);
      else localStorage.setItem(STORAGE_KEY, "1");
    } catch {}
  };

  let disabled = false;
  try {
    disabled = localStorage.getItem(STORAGE_KEY) === "1";
  } catch {}
  root.classList.toggle("codex-skin", !disabled);

  // ---------- T3 Vulcan settings ----------
  // Live preferences from the T3 Vulcan Control Center (Ctrl+Alt+V). Only values that differ
  // from the defaults are stored; back at the defaults, the key is removed. Root attributes are
  // written before the first paint so the accent, field and checkout strip never flash.
  const SETTINGS_KEY = "codex-skin:settings";
  const SETTING_CHOICES = {
    waitingMode: ["subthreads", "always", "never"],
    countSubthreads: ["top", "all"],
    attentionBadges: [true, false],
    rowSubthreadCount: [true, false],
    fieldMode: ["animated", "still", "off"],
    fieldIntensity: ["subtle", "balanced", "vivid"],
    accent: ["amber", "phosphor", "cyan", "crimson", "mono"],
    checkoutStrip: ["above", "below"],
  };
  const SETTING_DEFAULTS = Object.fromEntries(Object.entries(SETTING_CHOICES).map(([key, choices]) => [key, choices[0]]));
  SETTING_DEFAULTS.fieldIntensity = "balanced";
  const settings = { ...SETTING_DEFAULTS };
  try {
    const saved = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "{}");
    for (const key in SETTING_CHOICES) if (saved && SETTING_CHOICES[key].includes(saved[key])) settings[key] = saved[key];
  } catch {}
  const settingsAtDefaults = () => Object.keys(SETTING_DEFAULTS).every((key) => settings[key] === SETTING_DEFAULTS[key]);

  const applySettingAttrs = () => {
    const attr = (name, value) => (value === null ? root.removeAttribute(name) : root.getAttribute(name) !== value && root.setAttribute(name, value));
    attr("data-cx-field", settings.fieldMode === "animated" ? null : settings.fieldMode);
    attr("data-cx-field-intensity", settings.fieldIntensity);
    attr("data-cx-accent", settings.accent === SETTING_DEFAULTS.accent ? null : settings.accent);
    attr("data-cx-strip", settings.checkoutStrip === "below" ? "below" : null);
  };
  applySettingAttrs();

  // Every change takes effect now: root attributes, the LED field (alpha, tint, motion), the rail
  // and rows (next frame), and the Control Center itself.
  const setSettings = (next) => {
    Object.assign(settings, next);
    try {
      if (settingsAtDefaults()) localStorage.removeItem(SETTINGS_KEY);
      else {
        const diff = Object.fromEntries(Object.keys(SETTING_DEFAULTS).filter((key) => settings[key] !== SETTING_DEFAULTS[key]).map((key) => [key, settings[key]]));
        localStorage.setItem(SETTINGS_KEY, JSON.stringify(diff));
      }
    } catch {}
    applySettingAttrs();
    ensureField();
    schedule();
    syncVulcan();
  };

  window.addEventListener("keydown", (event) => {
    // On Windows, AltGr arrives as Ctrl+Alt: AltGr+V types "@" on some layouts. Leave it alone.
    if (!event.ctrlKey || !event.altKey || event.getModifierState?.("AltGraph")) return;
    if (event.code === "KeyK") {
      event.preventDefault();
      // Overlays go first: hidden by the skin's CSS, they would keep their key listeners.
      closeVulcan();
      closeSwitcher(false);
      setEnabled(!root.classList.contains("codex-skin"));
    } else if (event.code === "KeyV" && root.classList.contains("codex-skin")) {
      event.preventDefault();
      toggleVulcan();
    } else if (event.code === "KeyJ" && root.classList.contains("codex-skin")) {
      event.preventDefault();
      toggleSwitcher();
    }
  });

  // "New chat" row under the sidebar search, proxying T3's own New thread button.
  const NEW_CHAT_ICON =
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/></svg>';

  const ensureNewChatRow = () => {
    const sidebar = document.querySelector('[data-sidebar="sidebar"]');
    if (!sidebar) return;
    const searchSection = sidebar.querySelector(':scope > div:has([aria-label="Search threads"])');
    if (!searchSection || searchSection.querySelector(".cx-new-chat")) return;
    const row = document.createElement("button");
    row.type = "button";
    row.className = "cx-new-chat";
    row.innerHTML = `${NEW_CHAT_ICON}<span>New chat</span>`;
    row.addEventListener("click", () => startNewThread());
    searchSection.appendChild(row);
  };

  // ---------- Icon rail extras ----------
  // Extra items live inside T3's footer menu as plain <li>s; CSS `order` places them, so
  // React's own items keep working around them. Everything is rebuilt idempotently.

  const icon = (paths) =>
    `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;

  const ICONS = {
    scheduled: icon('<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>'),
    archived: icon(
      '<rect x="2" y="3" width="20" height="5" rx="1"/><path d="M4 8v11a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8"/><path d="M10 12h4"/>',
    ),
    allProjects: icon(
      '<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
    ),
    folder: icon('<path d="M20 20a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-7.9a2 2 0 0 1-1.69-.9L9.6 3.9A2 2 0 0 0 7.93 3H4a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2Z"/>'),
    pin: icon('<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'),
    unpin: icon('<path d="M12 17v5"/><path d="M15 9.34V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H7.89"/><path d="m2 2 20 20"/><path d="M9 9v1.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h11"/>'),
    up: icon('<path d="m5 12 7-7 7 7"/><path d="M12 19V5"/>'),
    down: icon('<path d="M12 5v14"/><path d="m19 12-7 7-7-7"/>'),
    newThread: icon('<path d="M12 20h9"/><path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z"/>'),
    settings: icon('<path d="M12.22 2h-.44a2 2 0 0 0-2 2v.18a2 2 0 0 1-1 1.73l-.43.25a2 2 0 0 1-2 0l-.15-.08a2 2 0 0 0-2.73.73l-.22.38a2 2 0 0 0 .73 2.73l.15.1a2 2 0 0 1 1 1.72v.51a2 2 0 0 1-1 1.74l-.15.09a2 2 0 0 0-.73 2.73l.22.38a2 2 0 0 0 2.73.73l.15-.08a2 2 0 0 1 2 0l.43.25a2 2 0 0 1 1 1.73V20a2 2 0 0 0 2 2h.44a2 2 0 0 0 2-2v-.18a2 2 0 0 1 1-1.73l.43-.25a2 2 0 0 1 2 0l.15.08a2 2 0 0 0 2.73-.73l.22-.39a2 2 0 0 0-.73-2.73l-.15-.08a2 2 0 0 1-1-1.74v-.5a2 2 0 0 1 1-1.74l.15-.09a2 2 0 0 0 .73-2.73l-.22-.38a2 2 0 0 0-2.73-.73l-.15.08a2 2 0 0 1-2 0l-.43-.25a2 2 0 0 1-1-1.73V4a2 2 0 0 0-2-2z"/><circle cx="12" cy="12" r="3"/>'),
    hide: icon('<path d="M10.733 5.076a10.744 10.744 0 0 1 11.205 6.575 1 1 0 0 1 0 .696 10.747 10.747 0 0 1-1.444 2.49"/><path d="M14.084 14.158a3 3 0 0 1-4.242-4.242"/><path d="M17.479 17.499a10.75 10.75 0 0 1-15.417-5.151 1 1 0 0 1 0-.696 10.75 10.75 0 0 1 4.446-5.143"/><path d="m2 2 20 20"/>'),
    show: icon('<path d="M2.062 12.348a1 1 0 0 1 0-.696 10.75 10.75 0 0 1 19.876 0 1 1 0 0 1 0 .696 10.75 10.75 0 0 1-19.876 0"/><circle cx="12" cy="12" r="3"/>'),
    reset: icon('<path d="M3 12a9 9 0 1 0 9-9 9.75 9.75 0 0 0-6.74 2.74L3 8"/><path d="M3 3v5h5"/>'),
    palette: icon(
      '<path d="M12 22a1 1 0 0 1 0-20 10 9 0 0 1 10 9 5 5 0 0 1-5 5h-2.25a1.75 1.75 0 0 0-1.4 2.8l.3.4a1.75 1.75 0 0 1-1.4 2.8z"/><circle cx="13.5" cy="6.5" r=".5" fill="currentColor"/><circle cx="17.5" cy="10.5" r=".5" fill="currentColor"/><circle cx="6.5" cy="12.5" r=".5" fill="currentColor"/><circle cx="8.5" cy="7.5" r=".5" fill="currentColor"/>',
    ),
    notes: icon('<path d="M15 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V7z"/><path d="M14 2v4a2 2 0 0 0 2 2h4"/><path d="M10 13h6"/><path d="M10 17h6"/><path d="M8 13h.01"/><path d="M8 17h.01"/>'),
    download: icon('<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'),
  };

  // The desktop app routes in the URL hash (TanStack hash history: app://.../#/env/thread);
  // the browser build routes in the path. Read and write whichever T3 uses.
  const hashRouting = () => location.hash.startsWith("#/") || !/^https?:$/.test(location.protocol);
  const routePath = () => (hashRouting() ? location.hash.slice(1).split(/[?#]/)[0] || "/" : location.pathname);

  // Client-side navigation through T3's router (it listens to popstate).
  const navigate = (path) => {
    if (routePath() === path) return;
    const url = hashRouting() ? `${location.pathname}${location.search}#${path}` : path;
    history.pushState(history.state, "", url);
    window.dispatchEvent(new PopStateEvent("popstate", { state: history.state }));
  };

  const railItem = (key, label, order) => {
    const li = document.createElement("li");
    li.className = "cx-rail-item";
    li.dataset.cxRail = key;
    li.style.order = String(order);
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cx-rail-button";
    button.setAttribute("aria-label", label);
    button.dataset.tip = label;
    li.appendChild(button);
    return li;
  };

  const ensureItem = (menu, key, build) => {
    let li = menu.querySelector(`:scope > [data-cx-rail="${key}"]`);
    if (!li) {
      li = build();
      menu.appendChild(li);
    }
    return li;
  };

  const setIfChanged = (el, prop, value) => {
    if (el[prop] !== value) el[prop] = value;
  };

  const setAttrIfChanged = (el, name, value) => {
    if (value === null) {
      if (el.hasAttribute(name)) el.removeAttribute(name);
    } else if (el.getAttribute(name) !== value) {
      el.setAttribute(name, value);
    }
  };

  // Route shortcuts.
  const ROUTE_ITEMS = [
    // T3 Vulcan keeps the rail to projects, work and Settings: scheduled tasks and archived
    // threads stay one click away in Settings.
  ];

  const ensureRouteItems = (menu) => {
    for (const item of ROUTE_ITEMS) {
      const li = ensureItem(menu, item.key, () => {
        const el = railItem(item.key, item.label, item.order);
        el.firstChild.innerHTML = ICONS[item.key];
        el.firstChild.addEventListener("click", () => navigate(item.path));
        return el;
      });
      setAttrIfChanged(li.firstChild, "data-active", routePath().startsWith(item.path) ? "true" : null);
    }
  };

  // Projects: clicking a rail project drives T3's own "Filter threads by project" combobox,
  // so the filter state stays T3's. A working row carries T3's status label: the
  // "Working"/"Goal" text in info color, with its elapsed time.
  const WORKING_STATUS = "span.font-medium.text-info-foreground";
  const rowWorking = (row) => row.querySelector(WORKING_STATUS) !== null;

  // T3's project avatar sits right before the project name. Depending on the project it is
  // an <img> favicon (plus a hidden preloading <img>), a monogram/emoji <span> or a lucide <svg>.
  const avatarBefore = (nameEl) => {
    let el = nameEl.previousElementSibling;
    while (el && el.matches("img.hidden")) el = el.previousElementSibling;
    return el;
  };

  const rowProjectNameEl = (row) =>
    row.querySelector("span.truncate.font-normal.text-secondary-label") ??
    row.querySelector(":scope > div:not(.sr-only) > div:first-child > .text-secondary-label");

  const projectsFromRows = () => {
    const projects = new Map();
    for (const card of document.querySelectorAll('[data-testid="sidebar-row-card"]')) {
      const nameEl = rowProjectNameEl(card);
      const name = nameEl?.textContent.trim();
      if (!name) continue;
      if (!projects.has(name)) projects.set(name, { avatar: avatarBefore(nameEl)?.outerHTML ?? ICONS.folder });
    }
    return projects;
  };

  const waitFor = async (find, frames = 20) => {
    for (let i = 0; i < frames; i++) {
      const found = find();
      if (found) return found;
      await new Promise((r) => requestAnimationFrame(r));
    }
    return find();
  };

  const ALL_PROJECTS = Symbol("all-projects");

  const projectTrigger = () =>
    document.querySelector(
      '[data-sidebar="sidebar"] [data-slot="combobox-trigger"], [aria-label^="Filter threads by project"], [data-sidebar="sidebar"] button[aria-label="Projects"], [data-sidebar="sidebar"] button[aria-label^="Projects: "]',
    );

  const projectPickerPopup = () =>
    document.querySelector('[data-slot="combobox-popup"]:has([aria-multiselectable="true"])');

  const closePicker = async (trigger) => {
    const popup = projectPickerPopup();
    if (!popup) return;
    // Escape goes to the picker itself (focus may be elsewhere when the window is in the
    // background); if it stays open, the trigger toggles it shut.
    (popup.querySelector("input") ?? popup).dispatchEvent(
      new KeyboardEvent("keydown", { key: "Escape", bubbles: true }),
    );
    if (!(await waitFor(() => !projectPickerPopup(), 10)) && trigger) {
      trigger.click();
      await waitFor(() => !projectPickerPopup(), 10);
    }
  };

  // In T3's project picker, real project rows carry aria-selected and a settings button;
  // "All projects" carries aria-selected without one; "Add project" has neither.
  const pickerOption = (name) => {
    const popup = projectPickerPopup();
    if (!popup) return null;
    for (const option of popup.querySelectorAll('[role="option"][aria-selected]')) {
      const isAll = !option.querySelector("button[title]");
      if (name === ALL_PROJECTS) {
        if (isAll) return option;
        continue;
      }
      if (isAll) continue;
      const content = option.querySelector('[data-slot="combobox-item-content"]') ?? option;
      const label = (content.querySelector(".truncate") ?? content).textContent.trim();
      if (label === name) return option;
    }
    return null;
  };

  const currentProjectFilter = () => {
    const label = projectTrigger()?.getAttribute("aria-label") ?? "";
    const match = label.match(/^[^:：]+[:：]\s*(.+)$/);
    return match ? match[1] : null;
  };

  let filtering = false;
  let harvesting = false;
  const selectProjectFilter = async (name) => {
    if (filtering) return;
    if (harvesting) await waitFor(() => !harvesting, 30);
    const trigger = projectTrigger();
    if (!trigger || filtering) return;
    filtering = true;
    root.classList.add("cx-probing");
    try {
      if (projectPickerPopup()?.querySelector("input")?.value.trim()) await closePicker(trigger);
      if (!projectPickerPopup()) trigger.click();
      const option = await waitFor(() => pickerOption(name));
      captureCatalog();
      if (option) option.click();
      else await closePicker(trigger);
    } finally {
      setTimeout(() => root.classList.remove("cx-probing"), 150);
      filtering = false;
    }
  };

  // Row aria-labels read "title, status, project"; cards also show the project name directly.
  const rowProject = (row) => {
    const direct = rowProjectNameEl(row)?.textContent.trim();
    if (direct) return direct;
    const label = row.getAttribute("aria-label") ?? "";
    for (const name of [...knownProjects.keys(), ...catalog.projects.map((project) => project.name), ...storeProjectNames]) {
      if (label === name || label.endsWith(`, ${name}`)) return name;
    }
    return null;
  };
  const rowKey = (row) => row.closest("[data-thread-item]")?.getAttribute("data-thread-item") ?? null;
  const focusedRow = () => document.querySelector('[data-testid^="sidebar-row-"][aria-current="page"]');

  // Last thread focused in each project, so the rail can return to it.
  const LAST_THREAD_KEY = "codex-skin:last-thread-by-project";
  const lastThreadByProject = (() => {
    try {
      return new Map(Object.entries(JSON.parse(localStorage.getItem(LAST_THREAD_KEY) ?? "{}")));
    } catch {
      return new Map();
    }
  })();
  const rememberFocusedThread = () => {
    const row = focusedRow();
    const name = row && rowProject(row);
    const key = row && rowKey(row);
    if (!name || !key || lastThreadByProject.get(name) === key) return;
    lastThreadByProject.set(name, key);
    try {
      localStorage.setItem(LAST_THREAD_KEY, JSON.stringify(Object.fromEntries(lastThreadByProject)));
    } catch {}
  };

  // New thread in a given project: T3's New thread button opens its "New thread in..." picker
  // (or creates the thread directly when there is a single project); pick the project there.
  let bypassNewThread = false;
  const newThreadIn = async (name) => {
    const button = document.querySelector('[data-sidebar="sidebar"] button[aria-label="New thread"]');
    if (!button) return;
    root.classList.add("cx-probing");
    let item = null;
    try {
      bypassNewThread = true;
      button.click();
      bypassNewThread = false;
      item = await waitFor(() =>
        [...document.querySelectorAll('[data-testid="command-palette"] [data-slot="command-item"]')].find(
          (el) => el.querySelector(".truncate")?.textContent.trim() === name,
        ),
      );
      // Not in the picker under that name: leave T3's picker open so you choose.
      if (item) item.click();
    } finally {
      bypassNewThread = false;
      setTimeout(() => root.classList.remove("cx-probing"), item ? 150 : 0);
    }
  };

  // The project you're in: the sidebar's project filter, else the open thread's project
  // (T3's header shows it as a "New thread in <project>" button).
  const NEW_IN = "New thread in ";
  const headerNewThread = () => document.querySelector(`[aria-label="Thread breadcrumb"] button[aria-label^="${NEW_IN}"]`);
  const currentProject = () => currentProjectFilter() ?? headerNewThread()?.getAttribute("aria-label").slice(NEW_IN.length) ?? null;

  // New thread / New chat: straight into the current project, like Codex. With no current
  // project (All projects, no thread open), T3's own "New thread in..." picker opens.
  const startNewThread = () => {
    const name = currentProject();
    const header = headerNewThread();
    if (name && header && header.getAttribute("aria-label") === NEW_IN + name) return header.click();
    if (name) return newThreadIn(name);
    bypassNewThread = true;
    document.querySelector('[data-sidebar="sidebar"] button[aria-label="New thread"]')?.click();
    bypassNewThread = false;
  };
  document.addEventListener(
    "click",
    (event) => {
      if (bypassNewThread || !root.classList.contains("codex-skin")) return;
      const button = event.target instanceof Element ? event.target.closest('[data-sidebar="sidebar"] button[aria-label="New thread"]') : null;
      if (!button || !currentProject()) return;
      event.preventDefault();
      event.stopPropagation();
      startNewThread();
    },
    true,
  );

  // Rail click: filter to the project and, unless one of its threads is already focused, open
  // its last focused active thread (else its most recent active one, else a new thread).
  // Clicking the filtered project while on one of its threads clears the filter.
  let focusingProject = false;
  const focusProject = async (name) => {
    if (focusingProject) return;
    focusingProject = true;
    try {
      // Sidebar collapsed: open it on the project, so the click shows that project's threads.
      const collapsed = document.querySelector('[data-slot="sidebar"]')?.getAttribute("data-state") === "collapsed";
      if (collapsed) document.querySelector('button[aria-label="Toggle main sidebar"]')?.click();
      const focused = focusedRow();
      const inProject = focused !== null && rowProject(focused) === name;
      if (currentProjectFilter() === name) {
        if (collapsed) return;
        if (inProject) return selectProjectFilter(ALL_PROJECTS);
      } else {
        await selectProjectFilter(name);
        await waitFor(() => currentProjectFilter() === name);
        await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      }
      if (inProject) return;
      const rows = [...document.querySelectorAll('[data-testid="sidebar-row-card"], [data-testid="sidebar-row-folder"]')].filter(
        (row) => rowProject(row) === name,
      );
      const last = lastThreadByProject.get(name);
      const target = rows.find((row) => rowKey(row) === last) ?? rows[0];
      if (target) target.click();
      else await newThreadIn(name);
    } finally {
      focusingProject = false;
    }
  };

  // Remember projects seen in the rows (name + avatar) even while a filter hides them.
  const knownProjects = new Map();
  const refreshKnownProjects = () => {
    for (const [name, project] of projectsFromRows()) knownProjects.set(name, project);
  };

  // ---------- Working threads ----------
  // T3's sidebar subscribes to two stores: every project, and every thread with its runtime.
  // Their snapshot getters, found on the sidebar's React hooks, list each project's working
  // threads even while the Working shelf is collapsed or a project filter hides other rows.
  // If T3 reshapes them, this falls back to the working rows on screen.
  const WORKING_RUNTIME = new Set(["preparing", "queued", "starting", "running", "waiting"]);

  // Mirrors T3's row status: approvals, input and guest requests outrank "working", and a run
  // blocked on another thread reads as "waiting".
  const threadWorking = (t) =>
    !t.archivedAt &&
    !t.hasPendingApprovals &&
    !t.hasPendingUserInput &&
    t.pendingSubagentRequest !== "approval" &&
    t.pendingSubagentRequest !== "user_input" &&
    !((t.pendingGuestMessageCount ?? 0) > 0) &&
    WORKING_RUNTIME.has(t.runtime?.status) &&
    // Waiting threads "Never" count: only a thread running its own turn does.
    !(settings.waitingMode === "never" && (t.runtime?.status === "waiting" || t.blockedOnThreadWait === true));

  // Needs you: an approval or a question from the thread itself or one of its subagents.
  const needsAttention = (t) =>
    !t.archivedAt &&
    Boolean(t.hasPendingApprovals || t.hasPendingUserInput || t.pendingSubagentRequest === "approval" || t.pendingSubagentRequest === "user_input");

  // Parents are looked up by machine and id: ids alone could clash across linked machines, and
  // T3's lineage carries the parent's id only (a subthread runs on its parent's machine).
  const threadKey = (t, id = t.id) => `${t.environmentId}:${id}`;
  const threadIndex = (threads) => new Map(threads.map((t) => [threadKey(t), t]));

  // Subagents, side chats and workflow steps belong to their parent. A plain fork has a parent
  // too, but T3 lists it as a thread of its own, so it counts as one here.
  const isSubthread = (t) =>
    Boolean(t.lineage?.parentThreadId) &&
    (t.lineage.relationshipToParent === "subagent" || t.lineage.sideChat === true || t.lineage.workflowStep === true);

  // A subthread's loaded ancestors, parent first. A missing parent falls back to the lineage's
  // root. Threads caught in a lineage loop have no top, so each counts as its own.
  const ancestorsOf = (thread, index) => {
    const chain = [];
    const seen = new Set([threadKey(thread)]);
    for (let t = thread; isSubthread(t); ) {
      const { parentThreadId, rootThreadId } = t.lineage;
      const next = index.get(threadKey(t, parentThreadId)) ?? index.get(threadKey(t, rootThreadId));
      if (!next) break;
      if (seen.has(threadKey(next))) return [];
      seen.add(threadKey(next));
      chain.push(next);
      t = next;
    }
    return chain;
  };

  // Active in the T3 Vulcan sense: running itself, or waiting on work it started (a running
  // subthread or pending background tasks). T3 labels the latter "Waiting"; it is still active.
  // The Control Center's "Waiting threads" setting widens this to every waiting thread
  // ("always": blocked on another thread, a waiting runtime, or a row T3 labels "Waiting") or
  // drops it ("never").
  let waitingRowKeys = new Set();
  const waitingOnWork = (t, busyParents) => {
    if (settings.waitingMode === "never" || t.archivedAt || threadWorking(t)) return false;
    if (busyParents.has(threadKey(t)) || (t.pendingBackgroundTasks?.length ?? 0) > 0) return true;
    return (
      settings.waitingMode === "always" &&
      !needsAttention(t) &&
      (t.blockedOnThreadWait === true || t.runtime?.status === "waiting" || waitingRowKeys.has(threadKey(t)))
    );
  };
  // Sidebar cards whose T3 status label reads "Waiting" (aria-label "title, status, project").
  const readWaitingRows = (index) => {
    const keys = new Set();
    if (settings.waitingMode !== "always") return keys;
    for (const card of document.querySelectorAll('[data-testid="sidebar-row-card"][data-sidebar-row]')) {
      const key = card.getAttribute("data-sidebar-row");
      const thread = index.get(key);
      if (thread && rowStatus(card, thread.title) === "Waiting") keys.add(key);
    }
    return keys;
  };
  // Every ancestor of a live thread, so a grandchild keeps the top-level thread active.
  const busyParentIds = (threads, index = threadIndex(threads)) => {
    const ids = new Set();
    for (const t of threads) {
      const live = threadWorking(t) || (!t.archivedAt && (t.pendingBackgroundTasks?.length ?? 0) > 0);
      if (live) for (const ancestor of ancestorsOf(t, index)) ids.add(threadKey(ancestor));
    }
    return ids;
  };

  const reactFiber = (el) => {
    const key = el && Object.keys(el).find((k) => k.startsWith("__reactFiber$"));
    return key ? el[key] : null;
  };

  const findStores = () => {
    const anchor = document.querySelector(
      '[data-slot="sidebar"] [data-testid^="sidebar-row-"], [data-slot="sidebar"] [data-slot="sidebar-content"] [data-slot="scroll-area-viewport"]',
    );
    for (let fiber = reactFiber(anchor), depth = 0; fiber && depth < 60; fiber = fiber.return, depth++) {
      if (typeof fiber.type !== "function" || fiber.type.prototype?.isReactComponent) continue;
      let projects = null;
      let threads = null;
      for (let hook = fiber.memoizedState; hook && typeof hook === "object" && "next" in hook; hook = hook.next) {
        const read = hook.queue?.getSnapshot;
        const first = Array.isArray(hook.memoizedState) ? hook.memoizedState[0] : null;
        if (typeof read !== "function" || !first || typeof first !== "object") continue;
        if (!projects && "workspaceRoot" in first) projects = read;
        else if (!threads && "runtime" in first && "projectId" in first) threads = read;
      }
      if (projects && threads) return { projects, threads };
    }
    return null;
  };

  let stores = null;
  let storesMissSince = 0;
  const readStores = () => {
    if (!stores && Date.now() - storesMissSince > 2000) {
      stores = findStores();
      if (!stores) storesMissSince = Date.now();
    }
    if (!stores) return null;
    try {
      const projects = stores.projects();
      const threads = stores.threads();
      if (Array.isArray(projects) && Array.isArray(threads)) return { projects, threads };
    } catch {}
    stores = null;
    return null;
  };

  // Every project title in T3's store (empty when the store isn't reachable).
  let storeProjectNames = [];

  // Top-level threads only: [{ project, title, path, snoozed, startedAt, waiting, children, row? }],
  // oldest run first. A live subthread sits in its top-level thread's `children`, so counts
  // never include it; one whose parents are gone or archived is listed as its own entry.
  let working = [];
  const workingByProject = new Map();
  // Threads waiting on you (approval or input): [{ title, path, project, kind }], newest first.
  let attention = [];
  const attentionByProject = new Map();
  let activeSubCount = new Map();

  // The name T3 shows for a store project. When the same repo is a project on several linked
  // machines, T3 merges them under the repo's "owner/name" (e.g. "acme/api"),
  // and its filter picker only knows that name, not the project title.
  const projectLabels = (projects) => {
    const titleCount = new Map();
    for (const p of projects) titleCount.set(p.title, (titleCount.get(p.title) ?? 0) + 1);
    const picker = new Set(catalog.projects.map((project) => project.name));
    return projects.map((p) => {
      const repo = p.repositoryIdentity?.displayName;
      if (!repo || repo === p.title) return p.title;
      if (picker.has(repo) && !picker.has(p.title)) return repo;
      if (picker.has(p.title)) return p.title;
      return titleCount.get(p.title) > 1 ? repo : p.title;
    });
  };

  const refreshWorking = () => {
    const data = readStores();
    if (data) {
      const labels = projectLabels(data.projects);
      storeProjectNames = [...new Set(labels)];
      migrateRailNames(data.projects, labels);
      const titles = new Map(data.projects.map((p, i) => [`${p.environmentId}:${p.id}`, labels[i]]));
      const started = (t) => Date.parse(t.latestRun?.startedAt ?? t.latestRun?.requestedAt ?? t.updatedAt) || 0;
      const index = threadIndex(data.threads);
      waitingRowKeys = readWaitingRows(index);
      const busyParents = busyParentIds(data.threads, index);
      // A subthread's question also flags its parent (pendingSubagentRequest). List it once: the
      // parent drops out when the subthread asking is itself listed.
      const asking = data.threads.filter(needsAttention);
      const askingKeys = new Set(asking.map((t) => threadKey(t)));
      const relayers = new Set();
      for (const t of asking) {
        if (!t.hasPendingApprovals && !t.hasPendingUserInput) continue;
        for (const ancestor of ancestorsOf(t, index)) {
          const key = threadKey(ancestor);
          if (askingKeys.has(key) && !ancestor.hasPendingApprovals && !ancestor.hasPendingUserInput) relayers.add(key);
        }
      }
      attention = asking
        .filter((t) => !relayers.has(threadKey(t)))
        .sort((a, b) => (Date.parse(b.updatedAt) || 0) - (Date.parse(a.updatedAt) || 0))
        .map((t) => ({
          title: t.title,
          path: `/${encodeURIComponent(t.environmentId)}/${encodeURIComponent(t.id)}`,
          project: titles.get(`${t.environmentId}:${t.projectId}`) ?? null,
          kind: t.hasPendingApprovals || t.pendingSubagentRequest === "approval" ? "approval" : "input",
        }));
      const active = data.threads
        .filter((t) => threadWorking(t) || waitingOnWork(t, busyParents))
        .sort((a, b) => started(a) - started(b));
      const activeKeys = new Set(active.map((t) => threadKey(t)));
      // "Never": a parent waiting on its subthreads doesn't count, but it is still listed (not
      // counted) so its running subthreads stay under it instead of counting as threads.
      const holders =
        settings.waitingMode === "never"
          ? data.threads.filter((t) => !t.archivedAt && busyParents.has(threadKey(t)) && !activeKeys.has(threadKey(t)))
          : [];
      const listed = holders.length ? [...active, ...holders].sort((a, b) => started(a) - started(b)) : active;
      const listedKeys = new Set(listed.map((t) => threadKey(t)));
      // Each listed thread goes under its nearest listed ancestor. The walk covers the whole
      // chain, so an archived thread in the middle doesn't cut off the ones below it.
      const tops = [];
      const childrenOf = new Map();
      for (const t of listed) {
        const parent = ancestorsOf(t, index).find((ancestor) => listedKeys.has(threadKey(ancestor)));
        if (!parent) tops.push(t);
        else if (childrenOf.has(threadKey(parent))) childrenOf.get(threadKey(parent)).push(t);
        else childrenOf.set(threadKey(parent), [t]);
      }
      const entryOf = (t) => ({
        title: t.title,
        path: `/${encodeURIComponent(t.environmentId)}/${encodeURIComponent(t.id)}`,
        startedAt: started(t) || null,
        waiting: waitingOnWork(t, busyParents) || !activeKeys.has(threadKey(t)),
        counted: activeKeys.has(threadKey(t)),
      });
      // Tree order: each subthread, then its own. `rails[level]` says whether that level's line
      // carries on below this row, so the popover can draw ├ or └ and stop it cleanly.
      const descendants = (t, depth = 1, rails = []) =>
        (childrenOf.get(threadKey(t)) ?? []).flatMap((child, i, siblings) => {
          const own = [...rails, i < siblings.length - 1];
          return [{ ...entryOf(child), depth, rails: own }, ...descendants(child, depth + 1, own)];
        });
      working = tops.map((t) => ({
        ...entryOf(t),
        project: titles.get(`${t.environmentId}:${t.projectId}`) ?? null,
        snoozed: Date.parse(t.snoozedUntil ?? "") > Date.now(),
        children: descendants(t),
      }));
      // Active subthreads under each active thread, for "waiting · N" on its sidebar row.
      activeSubCount = new Map();
      for (const t of listed) {
        const n = descendants(t).filter((sub) => sub.counted).length;
        if (n) activeSubCount.set(threadKey(t), n);
      }
    } else {
      waitingRowKeys = new Set();
      attention = [];
      activeSubCount = new Map();
      working = [...document.querySelectorAll('[data-testid^="sidebar-row-"]')]
        .filter(rowWorking)
        .map((row) => ({ project: rowProject(row), title: row.getAttribute("aria-label") ?? "", row }));
    }
    workingByProject.clear();
    for (const thread of working) {
      if (thread.project === null) continue;
      if (!workingByProject.has(thread.project)) workingByProject.set(thread.project, []);
      workingByProject.get(thread.project).push(thread);
    }
    attentionByProject.clear();
    for (const thread of attention) {
      if (thread.project === null) continue;
      attentionByProject.set(thread.project, (attentionByProject.get(thread.project) ?? 0) + 1);
    }
  };

  // How many active threads a list stands for: top-level ones only, or ("With subthreads") each
  // with its active subthreads too. The popover keeps the parent → subthreads tree either way.
  const activeCount = (threads) => {
    const own = (t) => (t.counted === false ? 0 : 1);
    return settings.countSubthreads === "all"
      ? threads.reduce((n, t) => n + own(t) + (t.children ?? []).reduce((m, sub) => m + own(sub), 0), 0)
      : threads.reduce((n, t) => n + own(t), 0);
  };
  const shownAttention = () => (settings.attentionBadges ? attention : []);

  const openWorkingThread = (thread) => {
    if (thread.row?.isConnected) thread.row.click();
    else if (thread.path) navigate(thread.path);
  };

  const projectTip = (name, threads = [], alerts = 0) => {
    const needs = alerts ? ` · ${alerts} needs input` : "";
    if (threads.length === 0) return name + needs;
    const snoozed = threads.filter((thread) => thread.snoozed).length;
    return `${name} · ${activeCount(threads)} working${snoozed ? ` (${snoozed} snoozed)` : ""}${needs}`;
  };

  // ---------- Project catalog ----------
  // Every T3 project (name + avatar), read from T3's "Filter threads by project" picker and
  // cached, so the rail lists all projects even when they have no thread in the list.

  const readJSON = (key, fallback) => {
    try {
      return JSON.parse(localStorage.getItem(key) ?? "null") ?? fallback;
    } catch {
      return fallback;
    }
  };
  const writeJSON = (key, value) => {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {}
  };

  const CATALOG_KEY = "codex-skin:project-catalog:v2";
  let catalog = readJSON(CATALOG_KEY, { at: 0, projects: [] });

  // The open picker's projects, or null unless it is the unfiltered project picker.
  const readPicker = () => {
    const popup = projectPickerPopup();
    if (!popup || popup.querySelector("input")?.value.trim()) return null;
    const projects = [];
    let hasAllOption = false;
    for (const option of popup.querySelectorAll('[role="option"][aria-selected]')) {
      const content = option.querySelector('[data-slot="combobox-item-content"]');
      const nameEl = content?.querySelector(".truncate");
      const name = (nameEl ?? content)?.textContent.trim();
      if (!name) continue;
      if (!option.querySelector("button[title]")) {
        hasAllOption = true;
        continue;
      }
      let avatar = content.firstElementChild;
      if (avatar?.matches("span.relative")) avatar = avatar.querySelector(":scope > :not(img.hidden)") ?? avatar.firstElementChild;
      projects.push({ name, avatar: avatar && avatar !== nameEl ? avatar.outerHTML : ICONS.folder });
    }
    return hasAllOption && projects.length > 0 ? projects : null;
  };

  const sameCatalog = (a, b) =>
    a.length === b.length && a.every((project, i) => project.name === b[i].name && project.avatar === b[i].avatar);

  // Runs on every DOM change: whenever the picker is open (opened by you or by the skin), the
  // catalog follows it.
  const captureCatalog = () => {
    const projects = readPicker();
    if (!projects) return false;
    const changed = !sameCatalog(projects, catalog.projects);
    if (changed || Date.now() - catalog.at > 60_000) {
      catalog = { at: Date.now(), projects };
      writeJSON(CATALOG_KEY, catalog);
      if (changed) schedule();
    }
    return true;
  };

  // Last keystroke anywhere: the catalog is never read while you are typing.
  let lastKeyAt = 0;
  window.addEventListener("keydown", () => (lastKeyAt = performance.now()), true);

  // Opens the picker out of sight to read it, then puts focus back where it was (usually the
  // composer). Skipped while typing or while any popup, menu or dialog is open.
  let lastHarvest = 0;
  const harvestCatalog = async () => {
    const trigger = projectTrigger();
    if (!trigger || harvesting || filtering || dragging || menuEl) return;
    if (performance.now() - lastKeyAt < 2500) return;
    if (document.querySelector('[data-slot$="popup"], [role="dialog"], [role="menu"]')) return;
    harvesting = true;
    lastHarvest = Date.now();
    const previous = document.activeElement;
    root.classList.add("cx-probing");
    try {
      trigger.click();
      await waitFor(captureCatalog);
      await closePicker(trigger);
      if (previous instanceof HTMLElement && previous !== document.body && previous.isConnected) {
        previous.focus({ preventScroll: true });
      } else if (document.activeElement === trigger) {
        trigger.blur();
      }
    } finally {
      setTimeout(() => root.classList.remove("cx-probing"), 150);
      harvesting = false;
    }
  };

  // Harvest when the catalog is empty or misses a project seen in the rows; `stale` also
  // refreshes a catalog older than 10 minutes (used when the window regains focus).
  const maybeHarvest = (stale = false) => {
    if (Date.now() - lastHarvest < 30_000) return;
    const names = new Set(catalog.projects.map((project) => project.name));
    const missing =
      catalog.projects.length === 0 || [...knownProjects.keys(), ...storeProjectNames].some((name) => !names.has(name));
    if (missing || (stale && Date.now() - catalog.at > 10 * 60_000)) harvestCatalog();
  };

  // ---------- Project rail ----------
  // Pinned projects first, a divider, then the rest, in a section that scrolls on its own.
  // Drag to reorder (across the divider to pin or unpin); right-click (or Shift+F10) for a menu.

  const RAIL_KEY = "codex-skin:rail-projects:v1";
  const railState = { pinned: [], order: null, hidden: [], ...readJSON(RAIL_KEY, {}) };
  const saveRailState = () => writeJSON(RAIL_KEY, railState);

  // A project saved (pinned, ordered, hidden) under its title keeps its place once T3 shows it
  // under its merged repo name.
  function migrateRailNames(projects, labels) {
    const renames = new Map();
    projects.forEach((p, i) => {
      if (labels[i] !== p.title && !labels.includes(p.title)) renames.set(p.title, labels[i]);
    });
    if (renames.size === 0) return;
    let changed = false;
    for (const key of ["pinned", "order", "hidden"]) {
      const list = railState[key];
      if (!Array.isArray(list) || !list.some((name) => renames.has(name))) continue;
      const renamed = list.map((name) => renames.get(name) ?? name);
      railState[key] = renamed.filter((name, i) => renamed.indexOf(name) === i);
      changed = true;
    }
    if (changed) saveRailState();
  }

  const railMenu = () => document.querySelector('[data-slot="sidebar"] [data-slot="sidebar-footer"] [data-sidebar="menu"]');

  const railProjects = () => {
    const avatars = new Map(catalog.projects.map((project) => [project.name, project.avatar]));
    const names = catalog.projects.map((project) => project.name);
    for (const [name, project] of knownProjects) {
      if (!avatars.has(name)) {
        names.push(name);
        avatars.set(name, project.avatar);
      }
    }
    for (const name of storeProjectNames) {
      if (!avatars.has(name)) {
        names.push(name);
        avatars.set(name, ICONS.folder);
      }
    }
    const hidden = new Set(railState.hidden);
    const visible = new Set(names.filter((name) => !hidden.has(name)));
    const pinned = railState.pinned.filter((name) => visible.has(name));
    const rest = names.filter((name) => visible.has(name) && !pinned.includes(name));
    if (railState.order) {
      const rank = new Map(railState.order.map((name, i) => [name, i]));
      rest.sort((a, b) => (rank.get(a) ?? 1e9) - (rank.get(b) ?? 1e9));
    }
    return { pinned, rest, avatars };
  };

  const reduceMotion = matchMedia("(prefers-reduced-motion: reduce)");

  // FLIP: items that move inside `container` during `mutate` glide to their new place.
  const flip = (container, mutate) => {
    if (reduceMotion.matches) return mutate();
    const els = [...container.querySelectorAll(".cx-rail-project, .cx-rail-pin-divider, .cx-rail-placeholder")];
    const before = new Map();
    for (const el of els) {
      const rect = el.getBoundingClientRect();
      if (rect.height > 0) before.set(el, rect.top);
    }
    mutate();
    for (const [el, top] of before) {
      if (!container.contains(el)) continue;
      for (const animation of el.getAnimations()) animation.cancel();
      const rect = el.getBoundingClientRect();
      const dy = top - rect.top;
      if (rect.height === 0 || Math.abs(dy) < 0.5) continue;
      el.animate([{ transform: `translateY(${dy}px)` }, { transform: "translateY(0)" }], {
        duration: 220,
        easing: "cubic-bezier(0.22, 1, 0.36, 1)",
      });
    }
  };

  const avatarHtml = new WeakMap();

  // Every spinner turns in step: a spinner shown later starts at the shared phase, not at 0°.
  const SPIN_MS = 900;
  const syncSpin = (el) => el.style.setProperty("--cx-spin-delay", `${-Math.round(performance.now() % SPIN_MS)}ms`);

  // Two-letter project mark, like T3's: first and last word ("tars-studio" -> TS), or the first
  // two letters of a single word ("tars" -> TA).
  const monogram = (name = "") => {
    const words = name.split(/[\s\-_./]+/).filter(Boolean);
    if (!words.length) return "··";
    const first = words[0];
    const last = words[words.length - 1];
    return (words.length > 1 ? first[0] + last[0] : first.slice(0, 2)).toUpperCase();
  };
  // One of six chip tints per project, stable across sessions.
  const chipTone = (key = "") => {
    let h = 0;
    for (const c of key) h = (Math.imul(h, 31) + c.charCodeAt(0)) | 0;
    return String(Math.abs(h) % 6);
  };

  const projectButton = (name) => {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cx-rail-button cx-rail-project";
    button.dataset.project = name;
    button.innerHTML =
      '<span class="cx-rail-avatar"></span><span class="cx-rail-project-badge" hidden><span class="cx-rail-project-count"></span></span><span class="cx-rail-alert" aria-hidden="true" hidden></span>';
    button.addEventListener("click", () => focusProject(name));
    button.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      openProjectMenu(button, name);
    });
    button.addEventListener("keydown", (event) => {
      if (event.key === "ContextMenu" || (event.key === "F10" && event.shiftKey)) {
        event.preventDefault();
        openProjectMenu(button, name);
      }
    });
    button.addEventListener("pointerdown", (event) => dragIntent(event, button, name));
    return button;
  };

  const updateProjectButton = (button, name, html, filter) => {
    const avatar = button.querySelector(".cx-rail-avatar");
    if (avatarHtml.get(avatar) !== html) {
      avatar.innerHTML = html;
      avatarHtml.set(avatar, html);
      // T3 wraps its badge in a positioning span; keep only the icon so it sizes and centers.
      const wrapper = avatar.firstElementChild;
      if (wrapper?.matches("span.relative") && wrapper.firstElementChild) wrapper.replaceWith(wrapper.firstElementChild);
    }
    const threads = workingByProject.get(name) ?? [];
    const busy = activeCount(threads);
    const badge = button.querySelector(".cx-rail-project-badge");
    if (badge.hidden !== (busy === 0)) {
      badge.hidden = busy === 0;
      if (busy > 0) syncSpin(badge);
    }
    setIfChanged(badge.firstChild, "textContent", busy > 9 ? "9+" : String(busy));
    setAttrIfChanged(button, "data-working", busy > 0 ? "true" : null);
    // Waiting on you: a dot at the top-right corner, clear of the count at the bottom-right.
    const alerts = settings.attentionBadges ? attentionByProject.get(name) ?? 0 : 0;
    const alert = button.querySelector(".cx-rail-alert");
    if (alert) setIfChanged(alert, "hidden", alerts === 0);
    setAttrIfChanged(button, "data-needs-input", alerts ? "true" : null);
    const tip = projectTip(name, threads, alerts);
    setAttrIfChanged(button, "data-tip", tip);
    setAttrIfChanged(button, "aria-label", tip);
    setAttrIfChanged(button, "data-active", filter === name ? "true" : null);
  };

  const projectSection = (menu) =>
    ensureItem(menu, "projects", () => {
      const li = document.createElement("li");
      li.className = "cx-rail-projects";
      li.dataset.cxRail = "projects";
      li.style.order = "22";
      li.innerHTML =
        '<div class="cx-rail-scroll"><div class="cx-rail-group" data-group="pinned"></div><div class="cx-rail-pin-divider" aria-hidden="true"></div><div class="cx-rail-group" data-group="rest"></div></div>';
      const scroll = li.firstElementChild;
      scroll.addEventListener(
        "scroll",
        () => {
          hideTip();
          updateFades(scroll);
        },
        { passive: true },
      );
      return li;
    });

  // Soft edges on the scrolling section, only on the sides that have more to show. A few pixels
  // of overflow are not "more to show": fractional scales (Windows 125%) round scrollHeight up,
  // and a fade there would cut the last tile and its badge in half.
  const FADE_MIN_OVERFLOW = 6;
  const FADE_EDGE = 4;
  const updateFades = (scroll) => {
    const overflow = scroll.scrollHeight - scroll.clientHeight > FADE_MIN_OVERFLOW;
    const top = overflow && scroll.scrollTop > FADE_EDGE;
    const bottom = overflow && scroll.scrollTop + scroll.clientHeight < scroll.scrollHeight - FADE_EDGE;
    setAttrIfChanged(scroll, "data-fade", top && bottom ? "both" : top ? "top" : bottom ? "bottom" : null);
  };

  const fillGroup = (section, group, names, avatars, filter) => {
    let previous = null;
    for (const name of names) {
      const button = section.querySelector(`[data-project="${CSS.escape(name)}"]`) ?? projectButton(name);
      const slot = previous ? previous.nextElementSibling : group.firstElementChild;
      if (slot !== button) group.insertBefore(button, slot);
      updateProjectButton(button, name, avatars.get(name) ?? ICONS.folder, filter);
      previous = button;
    }
  };

  // Returns the number of projects shown, or null while a drag owns the section.
  const renderProjects = (menu, animate = false) => {
    if (dragging) return null;
    const section = projectSection(menu);
    const scroll = section.firstElementChild;
    const [pinnedGroup, , restGroup] = scroll.children;
    const { pinned, rest, avatars } = railProjects();
    const filter = currentProjectFilter();
    const apply = () => {
      fillGroup(section, pinnedGroup, pinned, avatars, filter);
      fillGroup(section, restGroup, rest, avatars, filter);
      const wanted = new Set([...pinned, ...rest]);
      for (const button of section.querySelectorAll(".cx-rail-project")) {
        if (!wanted.has(button.dataset.project)) button.remove();
      }
      setAttrIfChanged(section, "data-split", pinned.length > 0 && rest.length > 0 ? "true" : null);
    };
    if (animate) flip(section, apply);
    else apply();
    section.hidden = pinned.length + rest.length === 0;
    updateFades(scroll);
    return pinned.length + rest.length;
  };

  const ensureProjects = (menu) => {
    refreshKnownProjects();
    const total = renderProjects(menu);
    if (total === null) return;
    const filter = currentProjectFilter();

    const sep = ensureItem(menu, "separator", () => {
      const li = document.createElement("li");
      li.className = "cx-rail-separator";
      li.dataset.cxRail = "separator";
      li.style.order = "20";
      return li;
    });
    sep.hidden = total === 0;

    const all = ensureItem(menu, "all-projects", () => {
      const li = railItem("all-projects", "All projects", 21);
      li.firstChild.innerHTML = ICONS.allProjects;
      li.firstChild.addEventListener("click", () => selectProjectFilter(ALL_PROJECTS));
      li.firstChild.addEventListener("contextmenu", (event) => {
        event.preventDefault();
        openAllProjectsMenu(li.firstChild);
      });
      return li;
    });
    all.hidden = total < 2 && railState.hidden.length === 0;
    setAttrIfChanged(all.firstChild, "data-active", filter === null ? "true" : null);

    // Items from the previous one-li-per-project rail.
    for (const li of menu.querySelectorAll(':scope > [data-cx-rail^="project:"]')) li.remove();
  };

  // State changes from the menu animate into place.
  const updateRail = (change) => {
    const { pinned, rest } = railProjects();
    change(pinned, rest);
    saveRailState();
    const menu = railMenu();
    if (menu) renderProjects(menu, true);
  };

  const setPinned = (name, pin) =>
    updateRail((pinned, rest) => {
      if (pin) {
        railState.pinned = [...pinned, name];
        railState.order = rest.filter((other) => other !== name);
      } else {
        railState.pinned = pinned.filter((other) => other !== name);
        railState.order = [name, ...rest];
      }
    });

  const moveProject = (name, step) =>
    updateRail((pinned, rest) => {
      const list = pinned.includes(name) ? pinned : rest;
      const from = list.indexOf(name);
      const to = from + step;
      if (to < 0 || to >= list.length) return;
      [list[from], list[to]] = [list[to], list[from]];
      railState.pinned = pinned;
      railState.order = rest;
    });

  const hideProject = (name) =>
    updateRail((pinned, rest) => {
      railState.hidden = [...new Set([...railState.hidden, name])];
      railState.pinned = pinned.filter((other) => other !== name);
      railState.order = rest.filter((other) => other !== name);
    });

  const showProject = (name) =>
    updateRail(() => {
      railState.hidden = railState.hidden.filter((other) => other !== name);
    });

  // Project settings live behind the gear on each row of T3's project picker.
  const openProjectSettings = async (name) => {
    if (harvesting) await waitFor(() => !harvesting, 30);
    const trigger = projectTrigger();
    if (!trigger) return;
    root.classList.add("cx-probing");
    try {
      if (projectPickerPopup()?.querySelector("input")?.value.trim()) await closePicker(trigger);
      if (!projectPickerPopup()) trigger.click();
      const gear = await waitFor(() => pickerOption(name)?.querySelector("button[title]") ?? null);
      if (gear) gear.click();
      else await closePicker(trigger);
    } finally {
      setTimeout(() => root.classList.remove("cx-probing"), 150);
    }
  };

  // ---------- Rail menu (right-click) ----------

  let menuEl = null;
  let menuAnchor = null;

  const onMenuOutside = (event) => {
    if (!menuEl || menuEl.contains(event.target)) return;
    // The working badge toggles its own popover on click.
    if (menuEl.classList.contains("cx-working-menu") && menuAnchor?.contains(event.target)) return;
    closeMenu();
  };
  const onMenuDismiss = () => closeMenu();

  const closeMenu = (restoreFocus = false) => {
    if (!menuEl) return;
    const menu = menuEl;
    menuEl = null;
    menu.classList.remove("is-open");
    setTimeout(() => menu.remove(), 140);
    document.removeEventListener("pointerdown", onMenuOutside, true);
    window.removeEventListener("blur", onMenuDismiss);
    window.removeEventListener("resize", onMenuDismiss);
    menuAnchor?.removeAttribute("aria-expanded");
    if (restoreFocus) menuAnchor?.focus({ preventScroll: true });
    menuAnchor = null;
  };

  // entries: { label, icon, action, disabled }, { note: (div) => ... } (text only),
  // { heading } (a mono section label) or "separator".
  const openMenu = (anchor, title, entries, variant = "") => {
    closeMenu();
    hideTip();
    const menu = document.createElement("div");
    menu.className = `cx-menu ${variant}`.trim();
    menu.setAttribute("role", "menu");
    if (title) {
      const heading = document.createElement("div");
      heading.className = "cx-menu-title";
      heading.textContent = title;
      menu.setAttribute("aria-label", title);
      menu.append(heading);
    }
    for (const entry of entries) {
      if (entry === "separator") {
        const separator = document.createElement("div");
        separator.className = "cx-menu-separator";
        separator.setAttribute("role", "separator");
        menu.append(separator);
        continue;
      }
      if (entry.heading) {
        const heading = document.createElement("div");
        heading.className = "cx-menu-heading";
        heading.textContent = entry.heading;
        menu.append(heading);
        continue;
      }
      if (entry.note) {
        const note = document.createElement("div");
        note.className = "cx-menu-note";
        entry.note(note);
        menu.append(note);
        continue;
      }
      const item = document.createElement("button");
      item.type = "button";
      item.className = "cx-menu-item";
      item.setAttribute("role", "menuitem");
      item.disabled = Boolean(entry.disabled);
      if (entry.render) entry.render(item);
      else {
        item.innerHTML = `${entry.icon ?? ""}<span></span>`;
        item.lastChild.textContent = entry.label;
      }
      item.addEventListener("click", () => {
        closeMenu(true);
        entry.action?.();
      });
      menu.append(item);
    }
    menu.addEventListener("keydown", (event) => {
      const items = [...menu.querySelectorAll(".cx-menu-item:not(:disabled)")];
      const index = items.indexOf(document.activeElement);
      const go = (i) => {
        event.preventDefault();
        items[(i + items.length) % items.length]?.focus();
      };
      if (event.key === "ArrowDown") go(index + 1);
      else if (event.key === "ArrowUp") go(index < 0 ? -1 : index - 1);
      else if (event.key === "Home") go(0);
      else if (event.key === "End") go(-1);
      else if (event.key === "Escape" || event.key === "Tab") {
        event.preventDefault();
        event.stopPropagation();
        closeMenu(true);
      }
    });
    document.body.append(menu);
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${Math.round(rect.right + 10)}px`;
    menu.style.top = `${Math.round(Math.max(8, Math.min(rect.top - 6, innerHeight - menu.offsetHeight - 8)))}px`;
    menuEl = menu;
    menuAnchor = anchor;
    requestAnimationFrame(() => menu.classList.add("is-open"));
    menu.querySelector(".cx-menu-item:not(:disabled)")?.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onMenuOutside, true);
    window.addEventListener("blur", onMenuDismiss);
    window.addEventListener("resize", onMenuDismiss);
  };

  const openProjectMenu = (button, name) => {
    const { pinned, rest } = railProjects();
    const isPinned = pinned.includes(name);
    const group = isPinned ? pinned : rest;
    const index = group.indexOf(name);
    openMenu(button, name, [
      { label: isPinned ? "Unpin" : "Pin to top", icon: isPinned ? ICONS.unpin : ICONS.pin, action: () => setPinned(name, !isPinned) },
      { label: "Move up", icon: ICONS.up, disabled: index <= 0, action: () => moveProject(name, -1) },
      { label: "Move down", icon: ICONS.down, disabled: index < 0 || index === group.length - 1, action: () => moveProject(name, 1) },
      "separator",
      { label: "New thread", icon: ICONS.newThread, action: () => newThreadIn(name) },
      { label: "Project settings…", icon: ICONS.settings, action: () => openProjectSettings(name) },
      "separator",
      { label: "Hide from rail", icon: ICONS.hide, action: () => hideProject(name) },
    ]);
  };

  const openAllProjectsMenu = (button) => {
    const hidden = railState.hidden;
    openMenu(button, hidden.length ? "Hidden projects" : "Projects", [
      ...(hidden.length
        ? hidden.map((name) => ({ label: `Show ${name}`, icon: ICONS.show, action: () => showProject(name) }))
        : [{ label: "No hidden projects", icon: ICONS.show, disabled: true }]),
      "separator",
      {
        label: "Unpin all",
        icon: ICONS.unpin,
        disabled: railState.pinned.length === 0,
        action: () =>
          updateRail((pinned, rest) => {
            railState.pinned = [];
            railState.order = [...pinned, ...rest];
          }),
      },
      {
        label: "Reset order",
        icon: ICONS.reset,
        disabled: !railState.order,
        action: () =>
          updateRail(() => {
            railState.order = null;
          }),
      },
    ]);
  };

  // ---------- Drag to reorder ----------

  let dragging = null;

  const dragIntent = (event, button, name) => {
    if (event.button !== 0 || dragging) return;
    const startX = event.clientX;
    const startY = event.clientY;
    const move = (e) => {
      if (Math.hypot(e.clientX - startX, e.clientY - startY) < 5) return;
      stop();
      beginDrag(e, button, name);
    };
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", stop);
      window.removeEventListener("pointercancel", stop);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", stop);
    window.addEventListener("pointercancel", stop);
  };

  const beginDrag = (event, button, name) => {
    const section = button.closest(".cx-rail-projects");
    if (!section) return;
    hideTip();
    closeMenu();
    const scroll = section.firstElementChild;
    const rect = button.getBoundingClientRect();
    const placeholder = document.createElement("div");
    placeholder.className = "cx-rail-placeholder";
    for (const animation of button.getAnimations()) animation.cancel();
    button.replaceWith(placeholder);
    button.style.left = `${rect.left}px`;
    button.style.top = `${rect.top}px`;
    button.classList.add("is-lifted");
    document.body.append(button);
    root.classList.add("cx-rail-dragging");
    dragging = {
      name,
      button,
      placeholder,
      section,
      scroll,
      grabY: event.clientY - rect.top,
      y: event.clientY,
      origin: [placeholder.parentElement, placeholder.nextElementSibling],
      frame: 0,
    };
    // The divider shows while dragging, even with nothing pinned yet: drop above it to pin.
    flip(section, () => {
      section.dataset.dragging = "true";
    });

    const onMove = (e) => {
      dragging.y = e.clientY;
      button.style.top = `${e.clientY - dragging.grabY}px`;
      placeDrag();
    };
    const onUp = () => endDrag(true);
    const onCancel = () => endDrag(false);
    const onKey = (e) => {
      if (e.key !== "Escape") return;
      e.preventDefault();
      e.stopPropagation();
      endDrag(false);
    };
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onCancel);
    window.addEventListener("keydown", onKey, true);
    const tick = () => {
      if (!dragging || dragging.button !== button) return;
      autoScroll();
      dragging.frame = requestAnimationFrame(tick);
    };
    dragging.frame = requestAnimationFrame(tick);
    dragging.cleanup = () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onCancel);
      window.removeEventListener("keydown", onKey, true);
      cancelAnimationFrame(dragging.frame);
    };
    placeDrag();
  };

  // Moves the placeholder to the slot under the pointer. Layout positions (offsetTop) ignore
  // the in-flight FLIP transforms, so the target never jitters while items glide.
  const placeDrag = () => {
    const d = dragging;
    if (!d || d.settling) return;
    const [pinnedGroup, divider, restGroup] = d.scroll.children;
    const y = d.y - d.scroll.getBoundingClientRect().top + d.scroll.scrollTop;
    const items = [...pinnedGroup.children, divider, ...restGroup.children].filter((el) => el !== d.placeholder);
    const target = items.find((el) => y < el.offsetTop + el.offsetHeight / 2) ?? null;
    let parent = restGroup;
    let before = null;
    if (target === divider) parent = pinnedGroup;
    else if (target) {
      parent = target.parentElement;
      before = target;
    }
    if (d.placeholder.parentElement === parent && d.placeholder.nextElementSibling === before) return;
    flip(d.section, () => {
      parent.insertBefore(d.placeholder, before);
      setAttrIfChanged(d.section, "data-drop", parent === pinnedGroup ? "pinned" : null);
    });
  };

  // Scrolls the section while the pointer rests near (or past) its top or bottom edge.
  const autoScroll = () => {
    const d = dragging;
    if (!d || d.settling) return;
    const rect = d.scroll.getBoundingClientRect();
    const edge = 36;
    let delta = 0;
    if (d.y < rect.top + edge) delta = -Math.min(14, Math.ceil((rect.top + edge - d.y) / 3));
    else if (d.y > rect.bottom - edge) delta = Math.min(14, Math.ceil((d.y - rect.bottom + edge) / 3));
    if (!delta) return;
    const before = d.scroll.scrollTop;
    d.scroll.scrollTop += delta;
    if (d.scroll.scrollTop !== before) placeDrag();
  };

  // The click that ends a drag must not also open the project.
  const swallowClick = () => {
    const swallow = (event) => {
      event.stopPropagation();
      event.preventDefault();
    };
    window.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => window.removeEventListener("click", swallow, true), 250);
  };

  const endDrag = (commit) => {
    const d = dragging;
    if (!d || d.settling) return;
    d.settling = true;
    d.cleanup();
    swallowClick();
    if (!commit) {
      const [parent, next] = d.origin;
      flip(d.section, () => parent.insertBefore(d.placeholder, next?.parentElement === parent ? next : null));
    }
    const settle = () => {
      d.placeholder.replaceWith(d.button);
      d.button.classList.remove("is-lifted");
      d.button.style.left = d.button.style.top = "";
      root.classList.remove("cx-rail-dragging");
      flip(d.section, () => {
        delete d.section.dataset.dragging;
        delete d.section.dataset.drop;
      });
      dragging = null;
      if (commit) {
        const [pinnedGroup, , restGroup] = d.scroll.children;
        const names = (group) => [...group.querySelectorAll(".cx-rail-project")].map((button) => button.dataset.project);
        railState.pinned = names(pinnedGroup);
        railState.order = names(restGroup);
        saveRailState();
      }
      schedule();
    };
    if (reduceMotion.matches) return settle();
    const from = d.button.getBoundingClientRect();
    const to = d.placeholder.getBoundingClientRect();
    const fromScale = from.width / to.width || 1;
    d.button.style.transform = "none";
    const landing = d.button.animate(
      [
        { transform: `translate(0, 0) scale(${fromScale})` },
        { transform: `translate(${to.left - from.left + (from.width - to.width) / 2}px, ${to.top - from.top + (from.height - to.height) / 2}px) scale(1)` },
      ],
      { duration: 200, easing: "cubic-bezier(0.22, 1, 0.36, 1)" },
    );
    const done = () => {
      d.button.style.transform = "";
      settle();
    };
    landing.onfinish = done;
    landing.oncancel = done;
  };

  // ---------- Rail tooltips ----------
  // One floating tooltip for every injected rail button (the project section scrolls, which
  // would clip CSS tooltips). Shows after a short delay, then instantly while moving along the rail.
  const tip = document.createElement("div");
  tip.className = "cx-tip";
  tip.setAttribute("role", "tooltip");
  let tipTimer = 0;
  let tipFor = null;
  let tipHiddenAt = 0;

  const hideTip = () => {
    clearTimeout(tipTimer);
    if (tip.classList.contains("is-visible")) tipHiddenAt = performance.now();
    tipFor = null;
    tip.classList.remove("is-visible");
  };

  const showTip = (button) => {
    if (!button.isConnected || !button.dataset.tip) return;
    tip.textContent = button.dataset.tip;
    if (!tip.isConnected) document.body.append(tip);
    const rect = button.getBoundingClientRect();
    tip.style.left = `${Math.round(rect.right + 10)}px`;
    tip.style.top = `${Math.round(rect.top + rect.height / 2)}px`;
    tip.classList.add("is-visible");
  };

  document.addEventListener("pointerover", (event) => {
    const button = event.target instanceof Element ? event.target.closest(".cx-rail-button[data-tip]") : null;
    if (button === tipFor) return;
    const warm = tip.classList.contains("is-visible") || performance.now() - tipHiddenAt < 400;
    hideTip();
    if (!button || dragging || menuEl || !root.classList.contains("codex-skin")) return;
    tipFor = button;
    tipTimer = setTimeout(() => showTip(button), warm ? 0 : 450);
  });
  document.addEventListener("pointerdown", hideTip, true);
  window.addEventListener("blur", hideTip);

  // "4m", "1h 12m": how long a thread has been working.
  const elapsed = (since) => {
    if (!since) return "";
    const minutes = Math.max(0, Math.floor((Date.now() - since) / 60_000));
    if (minutes < 1) return "now";
    if (minutes < 60) return `${minutes}m`;
    const hours = Math.floor(minutes / 60);
    return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  };

  const isCurrentThread = (thread) =>
    thread.row ? thread.row.getAttribute("aria-current") === "page" : decodeURI(routePath()) === decodeURI(thread.path ?? "");

  // The live time (or "waiting") and LED of a popover row. A waiting row has no data-since, so
  // updateWorkingMenuTimes leaves its label alone.
  const fillWorkingRow = (item, thread) => {
    if (isCurrentThread(thread)) item.setAttribute("aria-current", "true");
    if (thread.waiting) item.dataset.waiting = "true";
    item.querySelector(".cx-working-title").textContent = thread.title || "Untitled thread";
    const time = item.querySelector(".cx-working-time");
    if (!thread.waiting) time.dataset.since = thread.startedAt ?? "";
    time.textContent = thread.waiting ? "waiting" : elapsed(thread.startedAt);
    syncSpin(item);
    return thread.waiting ? "waiting" : `working ${time.textContent}`;
  };

  // Top-level row: project icon, title, project and time running.
  const workingEntry = (thread, avatars) => ({
    action: () => openWorkingThread(thread),
    render: (item) => {
      item.classList.add("cx-working-item");
      if (thread.children?.length) item.dataset.group = "true";
      item.innerHTML =
        '<span class="cx-working-avatar"></span><span class="cx-working-text"><span class="cx-working-title"></span><span class="cx-working-meta"><span class="cx-working-project"></span><span class="cx-working-time"></span></span></span><span class="cx-working-spinner" aria-hidden="true"></span>';
      const avatar = item.querySelector(".cx-working-avatar");
      avatar.innerHTML = (thread.project && avatars.get(thread.project)) ?? ICONS.folder;
      const wrapper = avatar.firstElementChild;
      if (wrapper?.matches("span.relative") && wrapper.firstElementChild) wrapper.replaceWith(wrapper.firstElementChild);
      item.querySelector(".cx-working-project").textContent =
        (thread.project ?? "") + (thread.snoozed ? (thread.project ? " · snoozed" : "Snoozed") : "");
      const state = fillWorkingRow(item, thread);
      item.setAttribute("aria-label", `${thread.title}, ${thread.project ?? "no project"}, ${state}`);
    },
  });

  // Subthread row: hangs from the line under its parent's icon, so it repeats neither icon nor
  // project.
  const workingSubEntry = (thread, parent) => ({
    action: () => openWorkingThread(thread),
    render: (item) => {
      const { depth, rails } = thread;
      item.classList.add("cx-working-item", "cx-working-sub");
      item.dataset.last = String(!rails[depth - 1]);
      item.style.setProperty("--cx-depth", depth);
      item.innerHTML = `${rails
        .map((more, level) => {
          const elbow = level === depth - 1;
          return elbow || more ? `<i class="cx-working-line${elbow ? " is-elbow" : ""}" style="--cx-level:${level}" aria-hidden="true"></i>` : "";
        })
        .join("")}<span class="cx-working-title"></span><span class="cx-working-time"></span><span class="cx-working-spinner" aria-hidden="true"></span>`;
      const state = fillWorkingRow(item, thread);
      item.setAttribute("aria-label", `${thread.title}, subthread of ${parent.title}, ${state}`);
    },
  });

  // A thread waiting on you: project icon, title, and what it asks for. One click opens it.
  const attentionEntry = (thread, avatars) => ({
    action: () => openWorkingThread(thread),
    render: (item) => {
      item.classList.add("cx-working-item", "cx-attention-item");
      item.innerHTML =
        '<span class="cx-working-avatar"></span><span class="cx-working-text"><span class="cx-working-title"></span><span class="cx-working-meta"><span class="cx-working-project"></span><span class="cx-attention-kind"></span></span></span><span class="cx-attention-dot" aria-hidden="true"></span>';
      const avatar = item.querySelector(".cx-working-avatar");
      avatar.innerHTML = (thread.project && avatars.get(thread.project)) ?? ICONS.folder;
      const wrapper = avatar.firstElementChild;
      if (wrapper?.matches("span.relative") && wrapper.firstElementChild) wrapper.replaceWith(wrapper.firstElementChild);
      if (isCurrentThread(thread)) item.setAttribute("aria-current", "true");
      const kind = thread.kind === "approval" ? "needs approval" : "needs input";
      item.querySelector(".cx-working-title").textContent = thread.title || "Untitled thread";
      item.querySelector(".cx-working-project").textContent = thread.project ?? "";
      item.querySelector(".cx-attention-kind").textContent = kind;
      item.setAttribute("aria-label", `${thread.title}, ${thread.project ?? "no project"}, ${kind}`);
    },
  });

  const workingTitle = (n) => (n === 1 ? "1 thread working" : `${n} threads working`);

  // Popover listing every working thread, each with its live subthreads underneath. Threads
  // waiting on you come first, under their own heading.
  const openWorkingMenu = (anchor) => {
    const { avatars } = railProjects();
    const alerts = shownAttention();
    const entries = working.flatMap((thread) => [
      workingEntry(thread, avatars),
      ...(thread.children ?? []).map((child) => workingSubEntry(child, thread)),
    ]);
    const head = alerts.length
      ? [{ heading: "Waiting on you" }, ...alerts.map((thread) => attentionEntry(thread, avatars)), ...(entries.length ? [{ heading: workingTitle(activeCount(working)) }] : [])]
      : [];
    openMenu(anchor, alerts.length ? null : workingTitle(activeCount(working)), [...head, ...entries], "cx-working-menu");
    anchor.setAttribute("aria-expanded", "true");
  };

  // ---------- Thread switcher (Ctrl+Alt+J) ----------
  // A centered palette of the same list as the working popover: threads waiting on you first,
  // then working threads with their subthreads. It opens on the first row, so Ctrl+Alt+J then
  // Enter answers the thread that needs you. Typing filters by title or project; 1–9 jump
  // while the filter is empty.
  let switcherEl = null;
  let switcherOpener = null;

  const closeSwitcher = (restoreFocus = true) => {
    const el = switcherEl;
    if (!el) return;
    switcherEl = null;
    el.classList.remove("is-open");
    setTimeout(() => el.remove(), reduceMotion.matches ? 0 : 120);
    document.removeEventListener("pointerdown", onSwitcherOutside, true);
    if (restoreFocus && switcherOpener?.isConnected) switcherOpener.focus({ preventScroll: true });
    switcherOpener = null;
  };

  const onSwitcherOutside = (event) => {
    if (switcherEl && !switcherEl.contains(event.target)) closeSwitcher(false);
  };

  const openSwitcher = () => {
    closeVulcan();
    closeMenu();
    hideTip();
    refreshWorking();
    switcherOpener = document.activeElement;
    const { avatars } = railProjects();
    const alerts = shownAttention();
    // [{ entry, text, section, kind }] in display order; a subthread's text includes its
    // parent's project so filtering by project keeps it.
    const rows = [
      ...alerts.map((thread) => ({ entry: attentionEntry(thread, avatars), text: `${thread.title} ${thread.project ?? ""}`, section: 0 })),
      ...working.flatMap((thread) => {
        const top = { entry: workingEntry(thread, avatars), text: `${thread.title} ${thread.project ?? ""}`, section: 1, thread };
        return [
          top,
          ...(thread.children ?? []).map((child) => ({
            entry: workingSubEntry(child, thread),
            text: `${child.title} ${thread.project ?? ""}`,
            section: 1,
            sub: true,
            top,
            thread: child,
          })),
        ];
      }),
    ];

    const el = document.createElement("div");
    el.className = "cx-menu cx-working-menu cx-switcher";
    el.setAttribute("role", "dialog");
    el.setAttribute("aria-label", "Switch thread");
    el.innerHTML =
      '<div class="cx-switcher-search"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" aria-hidden="true"><circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/></svg><input type="text" spellcheck="false" autocomplete="off" placeholder="Filter by title or project" aria-label="Filter threads"></div><div class="cx-switcher-list" role="listbox"></div><div class="cx-switcher-foot" aria-hidden="true"><span><kbd>↑</kbd><kbd>↓</kbd> move</span><span><kbd>↵</kbd> open</span><span><kbd>1</kbd>–<kbd>9</kbd> jump</span><span><kbd>esc</kbd> close</span></div>';
    const input = el.querySelector("input");
    const list = el.querySelector(".cx-switcher-list");
    let shown = [];
    let active = 0;

    const setActive = (i) => {
      if (!shown.length) return;
      active = (i + shown.length) % shown.length;
      shown.forEach((row, index) => row.item.toggleAttribute("data-active", index === active));
      shown[active].item.scrollIntoView({ block: "nearest" });
    };
    const open = (row) => {
      if (!row) return;
      closeSwitcher(false);
      row.entry.action();
    };

    for (const row of rows) {
      const item = document.createElement("button");
      item.type = "button";
      item.className = "cx-menu-item";
      item.setAttribute("role", "option");
      item.tabIndex = -1;
      row.entry.render(item);
      item.addEventListener("click", () => open(row));
      item.addEventListener("pointermove", () => {
        const index = shown.indexOf(row);
        if (index >= 0 && index !== active) setActive(index);
      });
      row.item = item;
    }

    const render = () => {
      const query = input.value.trim().toLowerCase();
      // A matching subthread keeps its top-level thread above it, so the tree still reads.
      const direct = rows.filter((row) => !query || row.text.toLowerCase().includes(query));
      const hits = new Set(direct);
      for (const row of direct) if (row.top) hits.add(row.top);
      shown = rows.filter((row) => hits.has(row));
      const busyRows = shown.filter((row) => row.section === 1);
      const counted = busyRows.filter((row) => row.thread.counted !== false && (settings.countSubthreads === "all" || !row.sub));
      list.replaceChildren();
      const heading = (text) => {
        const h = document.createElement("div");
        h.className = "cx-menu-heading";
        h.textContent = text;
        list.append(h);
      };
      const waitingRows = shown.filter((row) => row.section === 0);
      if (waitingRows.length) {
        heading(`Waiting on you · ${waitingRows.length}`);
        list.append(...waitingRows.map((row) => row.item));
      }
      if (busyRows.length) {
        heading(counted.length ? `Working · ${counted.length}` : "Working");
        list.append(...busyRows.map((row) => row.item));
      }
      if (!shown.length) {
        const empty = document.createElement("div");
        empty.className = "cx-switcher-empty";
        empty.textContent = rows.length ? `No thread matches “${input.value.trim()}”` : "Nothing is working or waiting on you.";
        list.append(empty);
      }
      // 1–9 badges on the first nine rows, shown only while the filter is empty.
      shown.forEach((row, index) => {
        if (!query && index < 9) row.item.dataset.key = String(index + 1);
        else delete row.item.dataset.key;
      });
      el.toggleAttribute("data-filtering", Boolean(query));
      setActive(Math.max(0, shown.indexOf(direct[0])));
    };

    input.addEventListener("input", render);
    input.addEventListener("keydown", (event) => {
      if (event.isComposing) return;
      if (event.key === "ArrowDown" || (event.ctrlKey && event.key === "n")) {
        event.preventDefault();
        setActive(active + 1);
      } else if (event.key === "ArrowUp" || (event.ctrlKey && event.key === "p")) {
        event.preventDefault();
        setActive(active - 1);
      } else if (event.key === "Enter") {
        event.preventDefault();
        open(shown[active]);
      } else if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        closeSwitcher();
      } else if (event.key === "Tab") {
        event.preventDefault();
        setActive(active + (event.shiftKey ? -1 : 1));
      } else if (/^[1-9]$/.test(event.key) && !input.value && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        open(shown[Number(event.key) - 1]);
      }
    });

    render();
    document.body.append(el);
    switcherEl = el;
    requestAnimationFrame(() => el.classList.add("is-open"));
    input.focus({ preventScroll: true });
    document.addEventListener("pointerdown", onSwitcherOutside, true);
  };

  const toggleSwitcher = () => (switcherEl ? closeSwitcher() : openSwitcher());

  const updateWorkingMenuTimes = () => {
    if (!menuEl?.classList.contains("cx-working-menu")) return;
    for (const time of menuEl.querySelectorAll(".cx-working-time[data-since]")) {
      setIfChanged(time, "textContent", elapsed(Number(time.dataset.since) || null));
    }
  };

  // Live working badge: spinner + count of threads currently working; clicking lists them in
  // a popover. Sits at the bottom of the rail, above the update button and Settings.
  const ensureWorkingBadge = (menu) => {
    const li = ensureItem(menu, "working", () => {
      const el = railItem("working", "Working threads", 96);
      el.firstChild.classList.add("cx-rail-working");
      el.firstChild.innerHTML =
        '<span class="cx-rail-spinner"></span><span class="cx-rail-count"></span><span class="cx-rail-alert" aria-hidden="true" hidden></span>';
      el.firstChild.addEventListener("click", () => {
        if (menuEl?.classList.contains("cx-working-menu")) return closeMenu(true);
        openWorkingMenu(el.firstChild);
      });
      return el;
    });
    const count = activeCount(working);
    const alerts = shownAttention().length;
    // Shown while anything runs, or while a thread waits on you (then the ring rests).
    const show = count > 0 || alerts > 0;
    if (li.hidden !== !show) {
      li.hidden = !show;
      if (show) syncSpin(li.firstChild);
    }
    if (!show && menuEl?.classList.contains("cx-working-menu")) closeMenu();
    updateWorkingMenuTimes();
    const shown = count || alerts;
    setIfChanged(li.querySelector(".cx-rail-count"), "textContent", shown > 9 ? "9+" : String(shown));
    setAttrIfChanged(li.firstChild, "data-idle", count === 0 ? "true" : null);
    setAttrIfChanged(li.firstChild, "data-needs-input", alerts ? "true" : null);
    const alertDot = li.querySelector(".cx-rail-alert");
    if (alertDot) setIfChanged(alertDot, "hidden", alerts === 0);
    const needs = alerts ? `${alerts} waiting on you` : "";
    const label = count === 0 ? needs : needs ? `${workingTitle(count)} · ${needs}` : workingTitle(count);
    setAttrIfChanged(li.firstChild, "data-tip", label);
    setAttrIfChanged(li.firstChild, "aria-label", label);
  };

  // T3's optional Working shelf (collapsed at the bottom of the list) gets the same spinner.
  const ensureWorkingShelf = () => {
    const toggle = document.querySelector('[data-testid="sidebar-working-shelf-toggle"]');
    if (!toggle) return;
    const count = Number(toggle.querySelector(".tabular-nums")?.textContent ?? 0);
    setAttrIfChanged(toggle, "data-cx-working", count > 0 ? "true" : null);
  };

  // ---------- Skin updates ----------
  // T3 Vulcan's updates strip: shows the version, checks the repo for new commits and runs
  // "Update & restart" through the local updater agent (lib/agent.mjs), since a page can't
  // run git or restart T3 itself. build-html.mjs bakes the revision, port and token into the page.
  const skinConfig = window.__codexSkin ?? null;
  const skinUpdate = { data: null, error: null, checkedAt: 0, checking: false, updating: false };
  // The version this page was built from (VERSION, baked in by build-html.mjs).
  const skinVersion = skinConfig?.version ?? null;
  const CHANGELOG_URL = "https://github.com/ChronicStone/t3code-codex-skin/blob/main/CHANGELOG.md";
  const NEWS_SHOWN = 4;

  // The agent takes the first free port of its list (another app may hold one): find it by its id.
  const findAgent = async () => {
    for (const port of skinConfig.agent.ports) {
      try {
        const response = await fetch(`http://127.0.0.1:${port}/ping?id=${skinConfig.agent.id}`, { signal: AbortSignal.timeout(2000) });
        if (response.status === 204) return port;
      } catch {}
    }
    throw new TypeError("agent not found");
  };

  const agentFetch = async (path, init = {}) => {
    const port = await findAgent();
    const response = await fetch(`http://127.0.0.1:${port}${path}`, {
      ...init,
      headers: { ...init.headers, "x-codex-skin-token": skinConfig.agent.token },
      signal: AbortSignal.timeout(path.startsWith("/update") ? 120_000 : 30_000),
    });
    const body = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(body.error ?? `HTTP ${response.status}`);
    return body;
  };

  // What the button offers: pulled commits to install, or skin files newer than this page.
  const skinPending = () => {
    const data = skinUpdate.data;
    if (!data) return null;
    if (data.behind > 0) return "update";
    if (data.rev && data.rev !== skinConfig.rev) return "apply";
    return null;
  };

  const checkSkin = async (refresh = false) => {
    if (!skinConfig || skinUpdate.checking) return;
    skinUpdate.checking = true;
    try {
      skinUpdate.data = await agentFetch(`/status${refresh ? "?refresh=1" : ""}`);
      skinUpdate.error = null;
    } catch (error) {
      skinUpdate.error = error instanceof TypeError || error.name === "TimeoutError" ? "offline" : error.message;
    } finally {
      skinUpdate.checking = false;
      skinUpdate.checkedAt = Date.now();
      schedule();
    }
  };

  const runSkinUpdate = async () => {
    skinUpdate.updating = true;
    syncVulcan();
    try {
      const result = await agentFetch("/update", { method: "POST" });
      if (!result.ok) throw new Error(result.error ?? "Update failed.");
      // T3 quits and reopens in a few seconds; keep "Updating…" on screen until then.
    } catch (error) {
      skinUpdate.updating = false;
      skinUpdate.error = error instanceof TypeError ? "offline" : error.message;
      syncVulcan();
    }
  };

  const ago = (time) => {
    const minutes = Math.floor((Date.now() - time) / 60_000);
    return minutes < 1 ? "just now" : minutes < 60 ? `${minutes}m ago` : `${Math.floor(minutes / 60)}h ago`;
  };

  const openChangelog = () => {
    // Desktop: T3 hands the link to the default browser. Browser build: a new tab.
    if (window.desktopBridge?.openExternal) window.desktopBridge.openExternal(CHANGELOG_URL).catch(() => {});
    else window.open(CHANGELOG_URL, "_blank", "noopener");
  };

  // ---------- T3 Vulcan Control Center ----------
  // One centered dialog for the theme: version and updates on top, then every live setting.
  // Opens from More > T3 Vulcan, right-click on Settings, the rail's update button, or Ctrl+Alt+V.
  const VULCAN_ICON = icon(
    '<path d="M21 4h-7M10 4H3M21 12h-9M8 12H3M21 20h-5M12 20H3M14 2v4M8 10v4M16 18v4"/>',
  );
  const CLOSE_ICON = icon('<path d="M18 6 6 18M6 6l12 12"/>');
  const ACCENTS = [
    ["amber", "Vulcan Amber", "#ff6a1a", "#e8560e"],
    ["phosphor", "Phosphor", "#34d399", "#0f9d68"],
    ["cyan", "Signal Cyan", "#22d3ee", "#0891b2"],
    ["crimson", "Studio Red", "#f43f5e", "#d92d4b"],
    ["mono", "Monochrome", "#d4d4d8", "#3f3f46"],
  ];
  const VULCAN_SECTIONS = [
    {
      title: "Active threads",
      rows: [
        { key: "waitingMode", label: "Waiting threads", hint: "Count waiting threads as active", options: [["subthreads", "Subthreads"], ["always", "Always"], ["never", "Never"]] },
        { key: "countSubthreads", label: "Sidebar counts", hint: "Numbers shown on project & rail badges", options: [["top", "Top-level"], ["all", "With subthreads"]] },
        { key: "attentionBadges", label: "Attention alerts", hint: "Highlight threads waiting on your input or approval", toggle: true },
        { key: "rowSubthreadCount", label: "Subthread count on rows", hint: "Show “waiting · N” on active parent rows", toggle: true },
      ],
    },
    {
      title: "LED field",
      rows: [
        { key: "fieldMode", label: "Field motion", hint: "The dot field behind the window", options: [["animated", "Animated"], ["still", "Still"], ["off", "Off"]] },
        { key: "fieldIntensity", label: "Intensity", hint: "How brightly the dots glow", options: [["subtle", "Subtle"], ["balanced", "Balanced"], ["vivid", "Vivid"]] },
        { key: "accent", label: "Accent LED", hint: "Badges, selection and field summits", swatches: true },
      ],
    },
    {
      title: "Layout",
      rows: [{ key: "checkoutStrip", label: "Checkout strip", hint: "Position of the branch & checkout bar", options: [["above", "Above composer"], ["below", "Below composer"]] }],
    },
  ];

  const esc = (text) => String(text).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

  const segmented = (name, options, attr = "data-setting") =>
    `<div class="cx-vulcan-seg" role="radiogroup" aria-label="${esc(name.label)}" ${attr}="${name.key}">${options
      .map(([value, label]) => `<button type="button" role="radio" aria-checked="false" tabindex="-1" data-value="${value}">${esc(label)}</button>`)
      .join("")}</div>`;

  const vulcanRow = (row) => {
    let control;
    if (row.toggle) {
      control = `<button type="button" class="cx-vulcan-switch" role="switch" aria-checked="false" aria-label="${esc(row.label)}" data-toggle="${row.key}"><i></i></button>`;
    } else if (row.swatches) {
      control = `<div class="cx-vulcan-swatches" role="radiogroup" aria-label="${esc(row.label)}" data-setting="${row.key}">${ACCENTS.map(
        ([value, label, dark, light]) =>
          `<button type="button" class="cx-vulcan-swatch" role="radio" aria-checked="false" tabindex="-1" data-value="${value}" aria-label="${esc(label)}" title="${esc(label)}" style="--sw-dark:${dark};--sw-light:${light}"><i></i></button>`,
      ).join("")}</div>`;
    } else {
      control = segmented(row, row.options);
    }
    return `<div class="cx-vulcan-row" data-row="${row.key}"><div class="cx-vulcan-label"><span>${esc(row.label)}</span><small>${esc(row.hint)}</small></div>${control}</div>`;
  };

  // What the updates strip says right now.
  const updateState = () => {
    const pending = skinPending();
    const data = skinUpdate.data;
    if (!skinConfig) return { tone: "quiet", headline: "Updates unavailable", detail: "This build has no updater" };
    if (skinUpdate.updating) return { tone: "busy", headline: "Updating…", detail: "T3 Code restarts in a few seconds" };
    // The updater is gone: its last answer may still say an update waits, but the button can't
    // install it, so say how to bring the updater back instead.
    if (skinUpdate.error === "offline") return { tone: "warn", headline: "Updater not running", detail: "Run ./install-auto-apply.sh once (Windows: install-auto-apply.ps1)" };
    // A failed update keeps the offer on screen with the reason, so the next click is a retry.
    const failed = skinUpdate.error ? `Last try failed: ${skinUpdate.error}` : null;
    if (pending === "update") {
      const next = data.latest?.version;
      const news = (data.latest?.releases ?? []).flatMap((release) => release.items);
      return {
        tone: "pending",
        headline: next && next !== skinVersion ? `Version ${next} available` : data.behind === 1 ? "1 update available" : `${data.behind} updates available`,
        detail: failed ?? (skinVersion ? `You have ${skinVersion}` : ""),
        news,
        primary: failed ? "Try again" : "Update & restart",
      };
    }
    if (pending === "apply") {
      return {
        tone: "pending",
        headline: data.version && data.version !== skinVersion ? `Version ${data.version} ready` : "New version ready",
        detail: failed ?? "Restart T3 Code to apply it",
        news: [],
        primary: failed ? "Try again" : "Apply & restart",
      };
    }
    if (skinUpdate.error) return { tone: "warn", headline: "Couldn't update", detail: skinUpdate.error };
    if (skinUpdate.checking || !data) return { tone: "quiet", headline: "Checking…", detail: "" };
    return { tone: "ok", headline: "Up to date", detail: data.fetchError ? "Couldn't reach GitHub" : `Checked ${ago(skinUpdate.checkedAt)}` };
  };

  const renderUpdate = (strip) => {
    const state = updateState();
    const key = JSON.stringify([state, skinUpdate.checking]);
    if (strip.dataset.key === key) return;
    strip.dataset.key = key;
    strip.dataset.tone = state.tone;
    const focused = strip.contains(document.activeElement) ? document.activeElement.dataset.action : null;
    if (state.tone === "pending") {
      const news = state.news.slice(0, NEWS_SHOWN);
      const more = state.news.length - news.length;
      strip.innerHTML =
        `<div class="cx-vulcan-update-head"><span class="cx-vulcan-update-led" aria-hidden="true"></span><span class="cx-vulcan-update-headline">${esc(state.headline)}</span>${
          state.detail ? `<span class="cx-vulcan-update-detail">${esc(state.detail)}</span>` : ""
        }</div>` +
        (news.length
          ? `<ul class="cx-vulcan-news">${news
              .map((item) => `<li${item.title && item.text ? ` title="${esc(item.text)}"` : ""}>${esc(item.title ?? item.text)}</li>`)
              .join("")}${more > 0 ? `<li class="is-more">and ${more} more</li>` : ""}</ul>`
          : "") +
        `<div class="cx-vulcan-update-actions"><button type="button" class="cx-vulcan-btn is-primary" data-action="update">${ICONS.download}<span>${esc(state.primary)}</span></button><button type="button" class="cx-vulcan-btn" data-action="changelog">Changelog</button></div>`;
    } else {
      const canCheck = Boolean(skinConfig) && state.tone !== "busy";
      strip.innerHTML =
        `<span class="cx-vulcan-update-led" aria-hidden="true"></span><span class="cx-vulcan-update-text"><span class="cx-vulcan-update-headline">${esc(state.headline)}</span>${
          state.detail ? `<span class="cx-vulcan-update-detail">${esc(state.detail)}</span>` : ""
        }</span><span class="cx-vulcan-update-actions">${
          canCheck ? `<button type="button" class="cx-vulcan-micro" data-action="check"${skinUpdate.checking ? " disabled" : ""}>${skinUpdate.checking ? "Checking" : "Check"}</button>` : ""
        }<button type="button" class="cx-vulcan-micro" data-action="changelog">Changelog</button></span>`;
    }
    if (focused) strip.querySelector(`[data-action="${focused}"]`)?.focus({ preventScroll: true });
  };

  let vulcanEl = null;
  let vulcanOpener = null;

  // Mirrors settings, appearance and update state into the open dialog; cheap when nothing changed.
  function syncVulcan() {
    if (!vulcanEl) return;
    const dark = root.classList.contains("dark");
    for (const group of vulcanEl.querySelectorAll("[data-setting], [data-appearance-group]")) {
      const current = group.hasAttribute("data-appearance-group") ? (dark ? "dark" : "light") : String(settings[group.dataset.setting]);
      for (const option of group.querySelectorAll("[role=radio]")) {
        const on = option.dataset.value === current;
        setAttrIfChanged(option, "aria-checked", String(on));
        setAttrIfChanged(option, "tabindex", on ? "0" : "-1");
      }
    }
    for (const toggle of vulcanEl.querySelectorAll("[data-toggle]")) setAttrIfChanged(toggle, "aria-checked", String(Boolean(settings[toggle.dataset.toggle])));
    // Intensity has nothing to act on while the field is off.
    const intensity = vulcanEl.querySelector('[data-row="fieldIntensity"]');
    const fieldOff = settings.fieldMode === "off";
    setAttrIfChanged(intensity, "data-disabled", fieldOff ? "true" : null);
    for (const option of intensity.querySelectorAll("button")) setIfChanged(option, "disabled", fieldOff);
    setIfChanged(vulcanEl.querySelector('[data-action="reset"]'), "disabled", settingsAtDefaults());
    renderUpdate(vulcanEl.querySelector(".cx-vulcan-update"));
  }

  const buildVulcan = () => {
    const backdrop = document.createElement("div");
    backdrop.className = "cx-vulcan-backdrop";
    backdrop.innerHTML = `<div class="cx-vulcan-modal" role="dialog" aria-modal="true" aria-labelledby="cx-vulcan-title" tabindex="-1">
      <header class="cx-vulcan-head">
        <div class="cx-vulcan-brand"><h2 id="cx-vulcan-title">T3 Vulcan</h2><span class="cx-vulcan-version">${skinVersion ? `v${esc(skinVersion)}` : "dev"}</span></div>
        <div class="cx-vulcan-head-tools">
          <div class="cx-vulcan-seg is-compact" role="radiogroup" aria-label="Appearance" data-appearance-group><button type="button" role="radio" aria-checked="false" tabindex="-1" data-value="dark">Dark</button><button type="button" role="radio" aria-checked="false" tabindex="-1" data-value="light">Light</button></div>
          <button type="button" class="cx-vulcan-close" data-action="close" aria-label="Close">${CLOSE_ICON}</button>
        </div>
      </header>
      <div class="cx-vulcan-body">
        <div class="cx-vulcan-update" aria-live="polite"></div>
        ${VULCAN_SECTIONS.map(
          (section) =>
            `<section class="cx-vulcan-section" aria-label="${esc(section.title)}"><h3 class="cx-vulcan-eyebrow">${esc(section.title)}</h3>${section.rows.map(vulcanRow).join("")}</section>`,
        ).join("")}
      </div>
      <footer class="cx-vulcan-foot">
        <span class="cx-vulcan-keys"><kbd>Ctrl+Alt+V</kbd> Vulcan <span aria-hidden="true">·</span> <kbd>Ctrl+Alt+K</kbd> Toggle</span>
        <button type="button" class="cx-vulcan-reset" data-action="reset">Reset defaults</button>
      </footer>
    </div>`;
    const modal = backdrop.firstElementChild;
    backdrop.addEventListener("pointerdown", (event) => {
      if (event.target === backdrop) backdrop.dataset.pressed = "true";
    });
    backdrop.addEventListener("click", (event) => {
      const pressed = backdrop.dataset.pressed === "true";
      delete backdrop.dataset.pressed;
      if (event.target === backdrop && pressed) return closeVulcan();
      const target = event.target instanceof Element ? event.target.closest("button") : null;
      if (!target || target.disabled || !modal.contains(target)) return;
      const group = target.closest("[data-setting]");
      if (group && target.dataset.value) {
        const choice = SETTING_CHOICES[group.dataset.setting].find((value) => String(value) === target.dataset.value);
        if (choice !== undefined && settings[group.dataset.setting] !== choice) setSettings({ [group.dataset.setting]: choice });
        return;
      }
      if (target.closest("[data-appearance-group]")) {
        setAppearance(target.dataset.value);
        // T3 applies it on its storage event; show the choice now, the class confirms it.
        for (const option of target.parentElement.children) option.setAttribute("aria-checked", String(option === target));
        return;
      }
      if (target.dataset.toggle) return setSettings({ [target.dataset.toggle]: !settings[target.dataset.toggle] });
      const action = target.dataset.action;
      if (action === "close") closeVulcan();
      else if (action === "reset") setSettings({ ...SETTING_DEFAULTS });
      else if (action === "changelog") openChangelog();
      else if (action === "update") runSkinUpdate();
      else if (action === "check") {
        const checking = checkSkin(true);
        syncVulcan();
        checking?.then(syncVulcan);
      }
    });
    modal.addEventListener("keydown", (event) => {
      // Arrow keys move through a segmented control or the swatches, selecting as they go.
      const group = event.target instanceof Element ? event.target.closest("[role=radiogroup]") : null;
      const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[event.key];
      if (group && step) {
        const options = [...group.querySelectorAll("[role=radio]:not(:disabled)")];
        const next = options[(options.indexOf(event.target) + step + options.length) % options.length];
        if (next) {
          event.preventDefault();
          next.click();
          next.focus();
        }
        return;
      }
      if (event.key !== "Tab") return;
      // Focus stays inside the dialog.
      const focusable = [...modal.querySelectorAll('button:not(:disabled):not([tabindex="-1"])')];
      const first = focusable[0];
      const last = focusable[focusable.length - 1];
      if (event.shiftKey && (document.activeElement === first || document.activeElement === modal)) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    });
    return backdrop;
  };

  // Escape closes the dialog before T3 (or the composer) sees it.
  const onVulcanKey = (event) => {
    if (event.key !== "Escape" || !vulcanEl || viewers.length) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    closeVulcan();
  };

  const openVulcan = (opener = document.activeElement) => {
    if (vulcanEl) return;
    closeSwitcher(false);
    closeMenu();
    hideTip();
    vulcanOpener = opener instanceof HTMLElement ? opener : null;
    vulcanEl = buildVulcan();
    document.body.append(vulcanEl);
    syncVulcan();
    window.addEventListener("keydown", onVulcanKey, true);
    requestAnimationFrame(() => vulcanEl?.classList.add("is-open"));
    const modal = vulcanEl.querySelector(".cx-vulcan-modal");
    (modal.querySelector('[role=radio][tabindex="0"]') ?? modal).focus({ preventScroll: true });
    // A fresh look at updates each time it opens, unless one just ran.
    if (skinConfig && Date.now() - skinUpdate.checkedAt > 60_000) checkSkin().then(syncVulcan);
  };

  const closeVulcan = () => {
    if (!vulcanEl) return;
    const el = vulcanEl;
    vulcanEl = null;
    window.removeEventListener("keydown", onVulcanKey, true);
    el.classList.remove("is-open");
    setTimeout(() => el.remove(), reduceMotion.matches ? 0 : 160);
    if (vulcanOpener?.isConnected) vulcanOpener.focus({ preventScroll: true });
    vulcanOpener = null;
  };

  const toggleVulcan = (opener) => (vulcanEl ? closeVulcan() : openVulcan(opener));

  // One button at the top of the rail for everything the rail no longer shows: appearance, T3's
  // own pages (Pull requests, Issues, Usage, Scheduled tasks, Archived threads) and T3 Vulcan.
  const MORE_ICONS = {
    more: icon('<rect x="4" y="4" width="6" height="6" rx="1"/><rect x="14" y="4" width="6" height="6" rx="1"/><rect x="4" y="14" width="6" height="6" rx="1"/><rect x="14" y="14" width="6" height="6" rx="1"/>'),
    sun: icon('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
    moon: icon('<path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/>'),
    prs: icon('<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><circle cx="18" cy="18" r="2.5"/><path d="M6 8.5v7M18 15.5V9a3 3 0 0 0-3-3h-4"/><path d="m13 4-2 2 2 2"/>'),
    issues: icon('<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="1.5"/>'),
    usage: icon('<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>'),
  };
  const clickT3Item = (label) => document.querySelector(`[data-slot="sidebar-footer"] [aria-label="${label}"]`)?.click();
  const openMoreMenu = (anchor) => {
    const dark = root.classList.contains("dark");
    const pending = skinPending();
    openMenu(
      anchor,
      "T3 Vulcan",
      [
        { icon: dark ? MORE_ICONS.sun : MORE_ICONS.moon, label: dark ? "Light mode" : "Dark mode", action: () => setAppearance(dark ? "light" : "dark") },
        "separator",
        { icon: MORE_ICONS.prs, label: "Pull requests", action: () => clickT3Item("Pull requests") },
        { icon: MORE_ICONS.issues, label: "Issues", action: () => clickT3Item("Issues") },
        { icon: MORE_ICONS.usage, label: "Usage", action: () => clickT3Item("Usage") },
        { icon: ICONS.scheduled, label: "Scheduled tasks", action: () => navigate("/settings/scheduled-tasks") },
        { icon: ICONS.archived, label: "Archived threads", action: () => navigate("/settings/archived") },
        "separator",
        {
          render: (item) => {
            item.classList.add("cx-vulcan-entry");
            item.innerHTML = `${VULCAN_ICON}<span>T3 Vulcan</span>${pending ? '<em class="cx-menu-tag">Update</em>' : ""}`;
            if (pending) item.setAttribute("aria-label", "T3 Vulcan, update available");
          },
          action: () => openVulcan(anchor),
        },
      ],
      "cx-more-menu",
    );
    anchor.setAttribute("aria-expanded", "true");
  };
  const ensureMoreMenu = (menu) => {
    ensureItem(menu, "more", () => {
      const el = railItem("more", "More", 1);
      el.firstChild.innerHTML = MORE_ICONS.more;
      el.firstChild.addEventListener("click", () => {
        if (menuEl?.classList.contains("cx-more-menu")) return closeMenu(true);
        openMoreMenu(el.firstChild);
      });
      return el;
    });
  };

  // Right-click on Settings opens T3 Vulcan any time.
  const ensureSettingsHook = (menu) => {
    const settingsButton = menu.querySelector('[aria-label="Settings"]');
    if (!settingsButton || settingsButton.dataset.cxVulcan) return;
    settingsButton.dataset.cxVulcan = "true";
    settingsButton.addEventListener("contextmenu", (event) => {
      if (!root.classList.contains("codex-skin")) return;
      event.preventDefault();
      toggleVulcan(settingsButton);
    });
  };

  // Rail button above Settings, shown only while an update waits; opens T3 Vulcan.
  const ensureSkinButton = (menu) => {
    if (!skinConfig) return;
    const li = ensureItem(menu, "skin", () => {
      const el = railItem("skin", "T3 Vulcan", 97);
      el.firstChild.innerHTML = VULCAN_ICON;
      el.firstChild.addEventListener("click", () => toggleVulcan(el.firstChild));
      return el;
    });
    const pending = skinPending();
    if (li.hidden !== !pending) li.hidden = !pending;
    setAttrIfChanged(li.firstChild, "data-attention", pending ? "true" : null);
    const label = pending ? "T3 Vulcan · update available" : "T3 Vulcan";
    setAttrIfChanged(li.firstChild, "data-tip", label);
    setAttrIfChanged(li.firstChild, "aria-label", label);
  };

  if (skinConfig) {
    setTimeout(() => checkSkin(), 4000);
    setInterval(() => checkSkin(), 30 * 60_000);
  }

  const ensureRail = () => {
    captureCatalog();
    const menu = railMenu();
    if (!menu) return;
    ensureItem(menu, "spacer", () => {
      const li = document.createElement("li");
      li.className = "cx-rail-spacer";
      li.dataset.cxRail = "spacer";
      li.style.order = "50";
      return li;
    });
    ensureRouteItems(menu);
    refreshWorking();
    ensureProjects(menu);
    ensureWorkingBadge(menu);
    ensureSkinButton(menu);
    ensureSettingsHook(menu);
    ensureMoreMenu(menu);
    ensureWorkingShelf();
    rememberFocusedThread();
    maybeHarvest();
  };

  // ---------- Stop & steer ----------
  // A message steered into a running turn waits until the current tool call ends. When that call
  // is a shell command, "Stop & steer" next to the message's "Steer" label asks the local agent
  // (lib/stop-command.mjs) to kill it, so the message lands now. The turn itself goes on.
  const stopSteer = { busy: false, error: null, errorTimer: 0 };

  const currentThreadId = () => {
    const segment = routePath().split("/").filter(Boolean)[1];
    if (!segment) return null;
    try {
      return decodeURIComponent(segment);
    } catch {
      return null;
    }
  };

  // The steered message still waits when it is the timeline's last row and a shell command is
  // running just above it. Once delivered, the agent's work and reply follow it.
  const pendingSteer = () => {
    const rows = document.querySelectorAll("[data-timeline-root] [data-timeline-row-kind]");
    // Several steered messages in a row: only the first carries the label.
    let i = rows.length - 1;
    let label = null;
    for (; i >= 0 && rows[i].dataset.timelineRowKind === "message" && rows[i].dataset.messageRole === "user"; i--) {
      label = rows[i].querySelector("[data-user-message-intent]") ?? label;
    }
    if (!label) return null;
    for (; i >= 0; i--) {
      const kind = rows[i].dataset.timelineRowKind;
      if (kind === "message") return null;
      if (kind === "work-live") return rows[i].querySelector(".lucide-terminal") ? label : null;
    }
    return null;
  };

  const runStopSteer = async () => {
    const threadId = currentThreadId();
    if (!threadId || stopSteer.busy) return;
    stopSteer.busy = true;
    stopSteer.error = null;
    schedule();
    try {
      const result = await agentFetch("/stop-command", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ threadId }),
      });
      if (!result.ok) throw new Error(result.error ?? "Couldn't stop the command.");
    } catch (error) {
      stopSteer.error = error instanceof TypeError || error.name === "TimeoutError" ? "Skin agent isn't running." : error.message;
      clearTimeout(stopSteer.errorTimer);
      stopSteer.errorTimer = setTimeout(() => {
        stopSteer.error = null;
        schedule();
      }, 5000);
    } finally {
      // Keep "Stopping…" until the message is delivered and the button goes away.
      setTimeout(() => {
        stopSteer.busy = false;
        schedule();
      }, stopSteer.error ? 0 : 4000);
    }
  };

  let stopSteerButton = null;
  const ensureStopSteer = () => {
    const label = skinConfig && /Mac/.test(navigator.platform) ? pendingSteer() : null;
    if (!label) {
      stopSteerButton?.parentElement?.removeAttribute("data-cx-steer");
      stopSteerButton?.remove();
      return;
    }
    if (!stopSteerButton) {
      stopSteerButton = document.createElement("button");
      stopSteerButton.type = "button";
      stopSteerButton.className = "cx-stop-steer";
      stopSteerButton.innerHTML = '<i aria-hidden="true"></i><span></span>';
      stopSteerButton.addEventListener("click", (event) => {
        event.stopPropagation();
        runStopSteer();
      });
    }
    // Sits in the label's row, left of it: the CSS turns the message's column into a grid.
    const container = label.parentElement;
    if (stopSteerButton.parentElement !== container) {
      stopSteerButton.parentElement?.removeAttribute("data-cx-steer");
      container.insertBefore(stopSteerButton, label);
    }
    if (!container.hasAttribute("data-cx-steer")) container.setAttribute("data-cx-steer", "");
    const text = stopSteer.error ?? (stopSteer.busy ? "Stopping…" : "Stop & steer");
    setIfChanged(stopSteerButton.lastChild, "textContent", text);
    setAttrIfChanged(stopSteerButton, "data-state", stopSteer.error ? "error" : stopSteer.busy ? "busy" : null);
    setAttrIfChanged(stopSteerButton, "title", stopSteer.error ? null : "Stop the running command so this message lands now");
    setIfChanged(stopSteerButton, "disabled", stopSteer.busy);
  };

  // Page-change animation: flag the root for one animation cycle whenever the path changes.
  // Promoting a draft to a thread (first send) replaces the URL; that one stays still.
  let lastPath = routePath();
  let routeTimer = 0;
  const onRoute = (replaced) => {
    const path = routePath();
    if (path === lastPath) return;
    const fromDraft = lastPath.startsWith("/draft/");
    lastPath = path;
    schedule();
    if (replaced && fromDraft) return;
    requestAnimationFrame(() => {
      // Restart the animation even when navigating again mid-animation.
      root.classList.remove("cx-route-enter");
      void root.offsetWidth;
      root.classList.add("cx-route-enter");
      clearTimeout(routeTimer);
      routeTimer = setTimeout(() => root.classList.remove("cx-route-enter"), 450);
    });
  };
  for (const method of ["pushState", "replaceState"]) {
    const original = history[method];
    history[method] = function (...args) {
      const result = original.apply(this, args);
      queueMicrotask(() => onRoute(method === "replaceState"));
      return result;
    };
  }
  window.addEventListener("popstate", () => onRoute(false));

  // The sidebar slide animation is paused while its resize handle is dragged.
  window.addEventListener(
    "pointerdown",
    (event) => {
      if (!event.target.closest?.('[aria-label="Resize Sidebar"]')) return;
      root.classList.add("cx-resizing");
      const stop = () => root.classList.remove("cx-resizing");
      window.addEventListener("pointerup", stop, { once: true });
      window.addEventListener("pointercancel", stop, { once: true });
    },
    true,
  );

  // ---------- Inline HTML renders ----------
  // T3 hands each html_render frame its own palette (URL fragment before first paint, then a
  // host-context-changed message on load and theme change). The frame replaces its whole
  // :root rule with whatever it receives, so the skin swaps in a complete Codex palette.
  const THEME_FRAGMENT = "#t3-theme=";
  const THEME_METHOD = "ui/notifications/host-context-changed";
  // T3 Vulcan charts: ink, then amber, then greys, so a chart never turns into a rainbow.
  const FRAME_CHARTS = {
    light: ["#e8560e", "#62625c", "#9a9a93", "#c4c4be", "#3a3a37"],
    dark: ["#ff6a1a", "#92928d", "#62625e", "#c9c9c4", "#3d3d3a"],
  };
  const FRAME_INFO = { light: "#62625c", dark: "#92928d" };
  // Quiet surfaces and a calm syntax palette for code and diagrams inside renders: sand/amber
  // strings and types, slate-blue keywords and functions, cool muted comments, crimson errors.
  // Tuned against the T3 Vulcan grounds (#0d0d0e dark, #f6f6f4 light), at least 4.5:1 on both.
  const FRAME_CODE = {
    light: {
      "--surface-subtle": "rgba(0, 0, 0, 0.025)",
      "--surface-elevated": "#ffffff",
      "--border-subtle": "rgba(0, 0, 0, 0.07)",
      "--syn-bg": "#efefeb",
      "--syn-fg": "#1f1f1d",
      "--syn-comment": "#64676d",
      "--syn-kw": "#3d5a99",
      "--syn-str": "#8a5a12",
      "--syn-fn": "#2f6280",
      "--syn-type": "#9a4a12",
      "--syn-num": "#a8430e",
      "--syn-op": "#55554f",
      "--syn-prop": "#4a5560",
      "--syn-err": "#b8332f",
      "--syn-add": "#2b7a48",
      "--syn-del": "#b8332f",
    },
    dark: {
      "--surface-subtle": "rgba(255, 255, 255, 0.025)",
      "--surface-elevated": "#161617",
      "--border-subtle": "rgba(255, 255, 255, 0.06)",
      "--syn-bg": "#121214",
      "--syn-fg": "#e4e4e0",
      "--syn-comment": "#7c808a",
      "--syn-kw": "#93a8d6",
      "--syn-str": "#d9b47a",
      "--syn-fn": "#8fbcd4",
      "--syn-type": "#e8a26a",
      "--syn-num": "#ff9a5c",
      "--syn-op": "#a3a39d",
      "--syn-prop": "#b9c2cc",
      "--syn-err": "#f07a7a",
      "--syn-add": "#7fd49b",
      "--syn-del": "#f07a7a",
    },
  };
  const themedFrames = new Set();
  const originalThemes = {};

  const frameTheme = () => {
    const style = getComputedStyle(root);
    const read = (name) => style.getPropertyValue(name).trim();
    const appearance = root.classList.contains("dark") ? "dark" : "light";
    const accent = read("--cx-accent");
    const tone = (color) => [color, color, `color-mix(in srgb, ${color} 12%, transparent)`];
    const [destructive, destructiveForeground, destructiveSurface] = tone(read("--cx-danger"));
    const [warning, warningForeground, warningSurface] = tone(read("--cx-warning"));
    const variables = {
      // Transparent ground: a render sits on the thread like a paragraph, never on its own slab.
      "--background": "transparent",
      "--foreground": read("--foreground"),
      "--muted": read("--muted"),
      "--muted-foreground": read("--muted-foreground"),
      "--card": read("--card"),
      "--card-foreground": read("--card-foreground"),
      "--popover": read("--popover"),
      "--popover-foreground": read("--popover-foreground"),
      "--secondary": read("--secondary"),
      "--secondary-foreground": read("--secondary-foreground"),
      "--border": read("--cx-border-heavy"),
      "--card": read("--cx-card"),
      "--input": read("--input"),
      "--ring": accent,
      "--primary": read("--primary"),
      "--primary-foreground": read("--primary-foreground"),
      "--accent": accent,
      "--accent-foreground": read("--cx-ink-inverse"),
      "--accent-surface": `color-mix(in srgb, ${accent} 12%, transparent)`,
      "--accent-surface-foreground": accent,
      "--destructive": destructive,
      "--destructive-foreground": destructiveForeground,
      "--destructive-surface": destructiveSurface,
      "--warning": warning,
      "--warning-foreground": warningForeground,
      "--warning-surface": warningSurface,
      "--success": read("--cx-success"),
      "--success-foreground": read("--cx-success"),
      "--info": FRAME_INFO[appearance],
      "--info-foreground": FRAME_INFO[appearance],
      "--code-background": read("--code-background"),
      "--code-foreground": read("--foreground"),
      "--chart-1": read("--cx-ink"),
      ...Object.fromEntries(FRAME_CHARTS[appearance].map((color, i) => [`--chart-${i + 2}`, color])),
      "--radius": read("--radius"),
      "--font-sans": read("--cx-font"),
      "--font-mono": read("--cx-mono"),
      "--font-led": read("--cx-led"),
      ...FRAME_CODE[appearance],
    };
    for (const name in variables) if (!variables[name]) delete variables[name];
    return { appearance, variables };
  };

  const skinFrameSrc = (src) => {
    const at = src.indexOf(THEME_FRAGMENT);
    if (at === -1) return src;
    try {
      const start = at + THEME_FRAGMENT.length;
      const amp = src.indexOf("&", start);
      const raw = amp === -1 ? src.slice(start) : src.slice(start, amp);
      const tail = amp === -1 ? "" : src.slice(amp);
      const theme = JSON.parse(decodeURIComponent(raw));
      originalThemes[theme.appearance] = theme;
      if (!root.classList.contains("codex-skin")) return src;
      const skin = frameTheme();
      const variables = { ...theme.variables, ...skin.variables };
      return `${src.slice(0, at)}${THEME_FRAGMENT}${encodeURIComponent(JSON.stringify({ ...theme, variables }))}${tail}`;
    } catch {
      return src;
    }
  };

  const setAttribute = Element.prototype.setAttribute;
  Element.prototype.setAttribute = function (name, value) {
    if (this instanceof HTMLIFrameElement && name === "src" && typeof value === "string" && value.includes(THEME_FRAGMENT)) {
      themedFrames.add(this);
      value = skinFrameSrc(value);
    }
    return setAttribute.call(this, name, value);
  };

  // Posted after T3's own message (load and theme effects run first), so the skin palette wins.
  const repaintFrames = () =>
    setTimeout(() => {
      const theme = root.classList.contains("codex-skin") ? frameTheme() : originalThemes[root.classList.contains("dark") ? "dark" : "light"];
      if (!theme) return;
      const message = { jsonrpc: "2.0", method: THEME_METHOD, params: { theme: theme.appearance, styles: { variables: theme.variables } } };
      for (const frame of themedFrames) {
        if (!frame.isConnected) themedFrames.delete(frame);
        else frame.contentWindow?.postMessage(message, "*");
      }
    }, 60);

  document.addEventListener(
    "load",
    (event) => {
      if (!(event.target instanceof HTMLIFrameElement)) return;
      if (!themedFrames.has(event.target) && event.target.closest(".group\\/html-render")) themedFrames.add(event.target);
      if (themedFrames.has(event.target)) repaintFrames();
    },
    true,
  );
  // T3 caps each frame box at the height stored with the render (2000px) and at 20000px once
  // measured. Size the box from the frame's own size reports instead, with no cap at all, so
  // a render never scrolls inside the chat or gets cut off.
  const RENDER_BOX = ".group\\/html-render";
  const frameFor = (source) => {
    if (!source) return null;
    for (const frame of themedFrames) if (frame.contentWindow === source) return frame;
    // A frame created before the skin's setAttribute hook (or by a path that skipped it).
    for (const frame of document.querySelectorAll(`${RENDER_BOX} iframe`)) {
      if (frame.contentWindow !== source) continue;
      themedFrames.add(frame);
      return frame;
    }
    return null;
  };
  window.addEventListener("message", (event) => {
    const data = event.data;
    if (data?.jsonrpc !== "2.0" || data.method !== "ui/notifications/size-changed") return;
    const height = data.params?.height;
    if (typeof height !== "number" || !Number.isFinite(height) || !(height > 0)) return;
    const box = frameFor(event.source)?.closest(RENDER_BOX);
    if (!box) return;
    const value = `${Math.ceil(height)}px`;
    if (box.style.getPropertyValue("--cx-frame-height") !== value) box.style.setProperty("--cx-frame-height", value);
    if (!("cxFrameHeight" in box.dataset)) box.dataset.cxFrameHeight = "";
    addExpandButton(box);
  });

  // ---------- Full-screen viewer ----------
  // Images, charts and whole renders open in an overlay over the T3 window. Frames ask for it
  // through the visual kit (cx/lightbox, cx/expand, cx/escape); every render box also gets an
  // expand button, and chat images open on click.
  const viewers = [];
  const closeViewer = () => {
    const viewer = viewers.pop();
    if (!viewer) return;
    viewer.classList.remove("is-open");
    setTimeout(() => viewer.remove(), 180);
  };
  const openViewer = (content) => {
    const viewer = document.createElement("div");
    viewer.className = "cx-viewer";
    viewer.setAttribute("role", "dialog");
    viewer.setAttribute("aria-modal", "true");
    const close = document.createElement("button");
    close.type = "button";
    close.className = "cx-viewer-close";
    close.setAttribute("aria-label", "Close");
    close.textContent = "✕";
    viewer.append(content, close);
    viewer.addEventListener("click", (event) => {
      if (event.target instanceof HTMLImageElement) event.target.classList.toggle("is-actual");
      else if (event.target === viewer || event.target === close) closeViewer();
    });
    document.body.append(viewer);
    viewers.push(viewer);
    requestAnimationFrame(() => viewer.classList.add("is-open"));
  };
  const openImage = (src, alt) => {
    const img = document.createElement("img");
    img.className = "cx-viewer-image";
    img.src = src;
    img.alt = alt || "";
    openViewer(img);
  };
  const openRender = (frame) => {
    const src = frame.getAttribute("src");
    if (!src) return;
    const panel = document.createElement("div");
    panel.className = "cx-viewer-panel";
    const copy = document.createElement("iframe");
    for (const name of ["sandbox", "allow", "referrerpolicy", "title"]) {
      const value = frame.getAttribute(name);
      if (value !== null) copy.setAttribute(name, value);
    }
    copy.setAttribute("src", src);
    panel.append(copy);
    openViewer(panel);
  };

  window.addEventListener("message", (event) => {
    const data = event.data;
    if (data?.jsonrpc !== "2.0" || typeof data.method !== "string" || !data.method.startsWith("cx/")) return;
    const frame = frameFor(event.source);
    if (!frame) return;
    if (data.method === "cx/escape") closeViewer();
    else if (data.method === "cx/expand") openRender(frame);
    else if (data.method === "cx/lightbox") {
      const src = data.params?.src;
      if (typeof src === "string" && /^(data:image\/|https?:)/.test(src)) openImage(src, data.params.alt);
    }
  });
  window.addEventListener(
    "keydown",
    (event) => {
      if (event.key !== "Escape" || !viewers.length) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      closeViewer();
    },
    true,
  );
  document.addEventListener(
    "click",
    (event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const expand = target.closest(".cx-expand");
      if (expand) {
        const frame = expand.parentElement?.querySelector("iframe");
        if (frame) openRender(frame);
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      if (target instanceof HTMLImageElement && target.closest("[data-timeline-row-kind]") && !target.closest("a, button, .cx-viewer")) {
        event.preventDefault();
        event.stopPropagation();
        openImage(target.currentSrc || target.src, target.alt);
      }
    },
    true,
  );
  const addExpandButton = (box) => {
    if (box.querySelector(":scope > .cx-expand")) return;
    const button = document.createElement("button");
    button.type = "button";
    button.className = "cx-expand";
    button.title = "Open full screen";
    button.setAttribute("aria-label", "Open full screen");
    button.innerHTML = '<svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M9.5 2.5h4v4M6.5 13.5h-4v-4M13.5 2.5 9 7M2.5 13.5 7 9"/></svg>';
    box.append(button);
  };

  // The root class also carries route/resize flags; repaint only when skin or appearance flips.
  const frameThemeKey = () => `${root.classList.contains("codex-skin")}:${root.classList.contains("dark")}`;
  let lastFrameThemeKey = frameThemeKey();
  new MutationObserver(() => {
    const key = frameThemeKey();
    if (key === lastFrameThemeKey) return;
    lastFrameThemeKey = key;
    repaintFrames();
    // Appearance flipped: the field's ink and alpha change, and the Control Center follows.
    schedule();
  }).observe(root, { attributes: true, attributeFilter: ["class"] });

  // ---------- T3 Vulcan rows ----------
  // Each T3 thread card keeps its behaviour (click, menu, Settle) but its look is drawn here from
  // T3's thread store, as designed: title and time, then the project chip, branch and diff (or
  // the LED loop and elapsed time while it works). Cards the store doesn't know keep T3's look.
  const rowAge = (ms) => {
    const m = (Date.now() - ms) / 60000;
    if (!(m >= 1)) return "now";
    if (m < 60) return `${Math.floor(m)}m`;
    if (m < 1440) return `${Math.floor(m / 60)}h`;
    if (m < 43200) return `${Math.floor(m / 1440)}d`;
    return `${Math.floor(m / 43200)}mo`;
  };
  const compact = (n) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1).replace(/\.0$/, "")}k` : String(n));
  const ROW_STATUS = { Done: "done", Input: "input", Waiting: "waiting", Woke: "woke", Failed: "failed", Error: "failed", Approval: "input" };

  const rowStatus = (card, title) => {
    const label = card.getAttribute("aria-label") ?? "";
    const rest = label.startsWith(`${title}, `) ? label.slice(title.length + 2).split(", ") : [];
    return rest.length > 1 ? rest[0] : null;
  };

  // A project's icon as T3 draws it (favicon <img> or its coloured mark), from the cached catalog.
  // The generic folder fallback doesn't count.
  const projectIcon = (name) => {
    const entry = catalog.projects.find((project) => project.name === name) ?? knownProjects.get(name) ?? null;
    const html = entry?.avatar ?? "";
    return html && html !== ICONS.folder ? html : null;
  };

  const ensureRows = () => {
    const data = readStores();
    if (!data) return;
    const labels = projectLabels(data.projects);
    const projectName = new Map(data.projects.map((p, i) => [`${p.environmentId}:${p.id}`, labels[i]]));
    const threads = new Map(data.threads.map((t) => [`${t.environmentId}:${t.id}`, t]));
    const busyParents = busyParentIds(data.threads);
    for (const card of document.querySelectorAll('[data-testid="sidebar-row-card"][data-sidebar-row]')) {
      const thread = threads.get(card.getAttribute("data-sidebar-row"));
      let row = card.querySelector(":scope > .cx-row");
      if (!thread) {
        row?.remove();
        card.removeAttribute("data-cx-row");
        continue;
      }
      // An attribute, not a class: React rewrites className on re-render, never unknown attributes.
      if (!card.hasAttribute("data-cx-row")) card.setAttribute("data-cx-row", "");
      if (!row) {
        row = document.createElement("div");
        row.className = "cx-row";
        row.setAttribute("aria-hidden", "true");
        row.innerHTML =
          '<div class="cx-row-l1"><span class="cx-row-title"></span><span class="cx-row-time"></span></div>' +
          '<div class="cx-row-l2"><span class="cx-chip"></span><span class="cx-row-branch"></span><span class="cx-row-end"></span></div>';
        card.append(row);
      }
      const project = projectName.get(`${thread.environmentId}:${thread.projectId}`) ?? null;
      const waiting = waitingOnWork(thread, busyParents);
      const busy = threadWorking(thread) || waiting;
      const status = busy ? null : rowStatus(card, thread.title);
      const pr = thread.pullRequests?.[thread.pullRequests.length - 1]?.snapshot ?? null;
      const [title, time, chip, branch, end] = row.querySelectorAll("span");
      setIfChanged(title, "textContent", thread.title || "Untitled thread");
      setIfChanged(time, "textContent", busy ? "" : status ? status.toLowerCase() : rowAge(Date.parse(thread.updatedAt)));
      setAttrIfChanged(time, "data-status", status ? ROW_STATUS[status] ?? "other" : null);
      // The project's own icon as T3 draws it (favicon or coloured mark), else a two-letter mark.
      // Rows take only real images; T3's drawn marks are unreadable at 14px, the chip reads better.
      const projectHtml = project ? projectIcon(project) : null;
      const icon = projectHtml && /^\s*<img\b/i.test(projectHtml) ? projectHtml : null;
      const chipKey = icon ? `icon:${icon}` : `mono:${project ? monogram(project) : "··"}`;
      if (chip.dataset.key !== chipKey) {
        chip.dataset.key = chipKey;
        if (icon) chip.innerHTML = icon;
        else chip.textContent = project ? monogram(project) : "··";
      }
      setAttrIfChanged(chip, "data-image", icon ? "true" : null);
      setAttrIfChanged(chip, "data-tone", project ? chipTone(project) : "none");
      setIfChanged(branch, "textContent", thread.branch || project || "No project");
      let endHtml = "";
      if (busy) {
        const started = Date.parse(thread.latestRun?.startedAt ?? thread.runtime?.activityStartedAt ?? thread.updatedAt ?? "") || null;
        // Waiting on its own work, or running but blocked on another thread (T3's "Waiting"):
        // "waiting · 3" counts the active subthreads it waits on (Control Center setting).
        const waitingLabel = waiting || thread.blockedOnThreadWait === true;
        const subs = waitingLabel && settings.rowSubthreadCount ? activeSubCount.get(threadKey(thread)) ?? 0 : 0;
        endHtml = `<i class="cx-led"></i>${waitingLabel ? (subs ? `waiting · ${subs}` : "waiting") : started ? elapsed(started) : ""}`;
      } else if (pr && (pr.additions || pr.deletions)) {
        endHtml = `<b class="cx-add">+${compact(pr.additions ?? 0)}</b> <b class="cx-del">−${compact(pr.deletions ?? 0)}</b>`;
      }
      if (row.dataset.end !== endHtml) {
        row.dataset.end = endHtml;
        end.innerHTML = endHtml;
      }
      // A thread waiting on its subthreads is still working: same marks, a slower beat.
      setAttrIfChanged(row, "data-busy", busy ? (waiting || thread.blockedOnThreadWait === true ? "waiting" : "true") : null);
    }
  };

  // Sidebar header and sections, as designed: a ⌘K hint in the search row, and a mono
  // "Threads" label with the count above the list.
  const ensureSidebarChrome = () => {
    const sidebar = document.querySelector('[data-sidebar="sidebar"]');
    if (!sidebar) return;
    const search = sidebar.querySelector('[aria-label="Search threads"]');
    // The input sits in a wrapper span; the hint goes after that, in the row's flex line.
    const field = search?.closest("span") ?? search;
    const searchRow = field?.parentElement;
    if (searchRow && !searchRow.querySelector(":scope > .cx-kbd")) {
      const kbd = document.createElement("span");
      kbd.className = "cx-kbd";
      kbd.textContent = /Mac/.test(navigator.platform) ? "⌘K" : "Ctrl K";
      field.after(kbd);
    }
    if (search) setAttrIfChanged(search, "placeholder", "Search threads");
    // Header breadcrumb: the project's logo becomes the same mono chip as the rows.
    const crumb = document.querySelector('header[data-chat-header] button[aria-label^="New thread in "]');
    if (crumb) {
      const name = crumb.getAttribute("aria-label").slice("New thread in ".length);
      setAttrIfChanged(crumb, "data-mono", monogram(name));
      setAttrIfChanged(crumb, "data-tone", chipTone(name));
    }
    const firstCard = sidebar.querySelector('[data-testid="sidebar-row-card"]');
    const column = firstCard?.closest("li")?.parentElement;
    if (!column) return;
    let label = column.previousElementSibling;
    if (!label?.classList.contains("cx-section-label")) {
      label = document.createElement("div");
      label.className = "cx-section-label";
      label.innerHTML = "<span>Threads</span><span></span>";
      column.before(label);
    }
    // Count the threads above the Working / Snoozed / Settled shelves only.
    let count = 0;
    for (const li of column.children) {
      if (li.querySelector('[data-testid$="-shelf-toggle"]')) break;
      if (li.querySelector('[data-testid^="sidebar-row-"]')) count++;
    }
    setIfChanged(label.lastChild, "textContent", String(count));
  };

  // ---------- In-chat render captions ----------
  // Each render gets a mono caption from its title, above the frame (see codex.css).
  const ensureRenderCaptions = () => {
    for (const box of document.querySelectorAll('[data-timeline-row-kind="html-render"] .group\\/html-render')) {
      const title = box.querySelector("iframe")?.getAttribute("title")?.trim();
      let cap = box.previousElementSibling;
      if (!cap?.classList.contains("cx-render-cap")) {
        if (!title) continue;
        cap = document.createElement("div");
        cap.className = "cx-render-cap";
        cap.innerHTML = "<span></span>";
        box.before(cap);
      }
      setIfChanged(cap.firstChild, "textContent", title ?? "");
    }
  };

  // ---------- LED field ----------
  // An animated dot field behind the whole window, drawn in a worker on an OffscreenCanvas so
  // it never competes with T3 for the main thread. Nothing slides: the pattern morphs in place.
  //   floor    - every LED is always on: the lowest ground is a faint resting glow, never black
  //   relief   - one slow height field (broad land plus thin ridges) seen through a gentle warp
  //   layers   - soft terraces; ordered dither blends a layer into the next, so no lines
  //   amber    - fades in on the upper slopes, full on the summits; reaches lower while busy
  // The chat column is a calm, low zone, the field pauses when the window is hidden, and reduced
  // motion gets a single still frame.
  const FIELD_WORKER = `
    const CELL = 7, DOT = 2.2, FRAME_MS = 1000 / 30;
    const BAYER = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5].map((v) => (v + 0.5) / 16);
    let canvas, ctx, cells, cctx, img, mask, w = 0, h = 0, dpr = 1, cols = 0, rows = 0;
    // One LED cell in whole device pixels (cpx), and the same cell in CSS pixels (cell). At a
    // fractional scale (Windows 125%/150%, browser zoom) CELL * dpr is not a whole number: the
    // dot tile used to round while the cells did not, so dots slid across cell edges and split
    // in two every ~35 cells, drawing straight seams through the field. Snapping the cell to
    // whole device pixels keeps every dot inside its own cell at any scale.
    let cpx = CELL, cell = CELL;
    let ink = [150, 150, 154], amber = [255, 106, 26], alpha = 1, busy = false, running = false;
    let dimRects = [], dimMask = null, timer = 0, quietCenter = -1, quietHalf = 0;
    const DIM = 0.64, DIM_FEATHER = 18;
    const buildDim = () => {
      if (!cols) return;
      dimMask = new Float32Array(cols * rows);
      for (const [x, y, rw, rh] of dimRects) {
        const x0 = x / cell, y0 = y / cell, x1 = (x + rw) / cell, y1 = (y + rh) / cell;
        const i0 = Math.max(0, Math.floor(x0 - DIM_FEATHER)), i1 = Math.min(cols, Math.ceil(x1 + DIM_FEATHER));
        const j0 = Math.max(0, Math.floor(y0 - DIM_FEATHER)), j1 = Math.min(rows, Math.ceil(y1 + DIM_FEATHER));
        for (let j = j0; j < j1; j++) {
          const dy = j < y0 ? y0 - j : j > y1 ? j - y1 : 0;
          const row = j * cols;
          for (let i = i0; i < i1; i++) {
            const dx = i < x0 ? x0 - i : i > x1 ? i - x1 : 0;
            const d = Math.hypot(dx, dy);
            if (d >= DIM_FEATHER) continue;
            const u = 1 - d / DIM_FEATHER;
            const w = u * u * (3 - 2 * u);
            if (w > dimMask[row + i]) dimMask[row + i] = w;
          }
        }
      }
    };
    const h3 = (x, y, z) => {
      let h = (Math.imul(x, 374761393) + Math.imul(y, 668265263) + Math.imul(z, 1440662683)) | 0;
      h = Math.imul(h ^ (h >>> 13), 1274126177);
      return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
    };
    const n3 = (x, y, z) => {
      const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
      const xf = x - xi, yf = y - yi, zf = z - zi;
      const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), q = zf * zf * (3 - 2 * zf);
      const a = h3(xi, yi, zi), b = h3(xi + 1, yi, zi), c = h3(xi, yi + 1, zi), d = h3(xi + 1, yi + 1, zi);
      const e = h3(xi, yi, zi + 1), f = h3(xi + 1, yi, zi + 1), g = h3(xi, yi + 1, zi + 1), k = h3(xi + 1, yi + 1, zi + 1);
      const p = a + (b - a) * u, r = c + (d - c) * u, s = e + (f - e) * u, o = g + (k - g) * u;
      const m1 = p + (r - p) * v, m2 = s + (o - s) * v;
      return m1 + (m2 - m1) * q;
    };
    const setup = () => {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
      cpx = Math.max(2, Math.round(CELL * dpr));
      cell = cpx / dpr;
      cols = Math.ceil(canvas.width / cpx);
      rows = Math.ceil(canvas.height / cpx);
      cells = new OffscreenCanvas(cols, rows);
      cctx = cells.getContext("2d");
      img = cctx.createImageData(cols, rows);
      const tile = new OffscreenCanvas(cpx, cpx);
      const tctx = tile.getContext("2d");
      tctx.fillStyle = "#000";
      // Whole device pixels too, so every dot has the same crisp size.
      const dot = Math.max(1, Math.round(DOT * dpr));
      tctx.fillRect(0, 0, dot, dot);
      mask = ctx.createPattern(tile, "repeat");
    };
    // Brightness of each layer, from the resting floor (valley) to the summit.
    const LUM = [0.07, 0.1, 0.16, 0.25, 0.37, 0.52];
    const TOP = LUM.length - 1;
    // How high a spot must be to count as ground level (0) and as a summit (1).
    const LOW = 0.34, HIGH = 0.78;
    // The land is smooth, so it is worked out on every STEP-th cell and interpolated between.
    const STEP = 2;
    const smooth = (lo, hi, v) => {
      const x = v <= lo ? 0 : v >= hi ? 1 : (v - lo) / (hi - lo);
      return x * x * (3 - 2 * x);
    };
    let land = null, shimmer = null, gw = 0, gh = 0, warm = 0;
    let phase = Math.random() * 600, lastMs = 0;
    const survey = (t) => {
      gw = Math.ceil(cols / STEP) + 1;
      gh = Math.ceil(rows / STEP) + 1;
      if (!land || land.length !== gw * gh) {
        land = new Float32Array(gw * gh);
        shimmer = new Float32Array(gw * gh);
      }
      // The calm zone fades out inside the composer's edges, never past them: when the chat
      // column widens (thread details hidden, narrow windows) a feather reaching 200px beyond the
      // column used to cover the whole window and the field went black.
      const qc = quietCenter < 0 ? cols / 2 : quietCenter / cell, qh = quietHalf / cell, qe = Math.min(160, quietHalf) / cell;
      for (let gj = 0; gj < gh; gj++) {
        for (let gi = 0; gi < gw; gi++) {
          const i = gi * STEP, j = gj * STEP;
          const x = i + (n3(i * 0.03, j * 0.03, t * 0.065) - 0.5) * 20;
          const y = j + (n3(i * 0.03 + 57, j * 0.03 + 13, t * 0.065) - 0.5) * 20;
          // Broad landforms, then a finer layer folded into ridges; its axes are turned so the
          // two layers never line up with each other or with the dot grid.
          const broad = n3(x * 0.05 + y * 0.016, y * 0.054 - x * 0.016, t * 0.085);
          const fine = n3(x * 0.078 - y * 0.052 + 31, y * 0.08 + x * 0.052 + 7, t * 0.13);
          const ridge = 1 - Math.abs(fine * 2 - 1);
          let e = (0.58 * broad + 0.12 * fine + 0.3 * ridge - LOW) / (HIGH - LOW);
          const quiet = qh > 0 ? 1 - smooth(-qe, 0, Math.abs(i - qc) - qh) : 0;
          e -= quiet * (0.08 + 0.18 * Math.max(0, e));
          const g = gj * gw + gi;
          land[g] = e;
          shimmer[g] = 0.87 + 0.2 * n3(i * 0.16 + 3, j * 0.16 + 11, t * 0.42);
        }
      }
    };
    const draw = (t) => {
      if (!cols) return;
      survey(t);
      const data = img.data;
      // Working warms the field: amber starts lower and glows a little more, eased in and out.
      warm = running ? warm + ((busy ? 1 : 0) - warm) * 0.04 : busy ? 1 : 0;
      const amberLo = 0.56 - 0.1 * warm, amberHi = 0.86 - 0.1 * warm, glow = 0.15 + 0.17 * warm;
      const SOFT = 0.1;
      for (let j = 0; j < rows; j++) {
        const gj = (j / STEP) | 0, fj = j / STEP - gj;
        for (let i = 0; i < cols; i++) {
          const gi = (i / STEP) | 0, fi = i / STEP - gi;
          const g = gj * gw + gi, g2 = g + gw;
          const w00 = (1 - fi) * (1 - fj), w10 = fi * (1 - fj), w01 = (1 - fi) * fj, w11 = fi * fj;
          const raw = land[g] * w00 + land[g + 1] * w10 + land[g2] * w01 + land[g2 + 1] * w11;
          const e = raw < 0 ? 0 : raw > 1 ? 1 : raw;
          // Terraces: a flat shelf with a soft step up, mixed with the plain slope.
          const s = e * TOP;
          const l = s >= TOP ? TOP - 1 : s | 0;
          const f = s - l;
          const rise = 0.55 * smooth(0.3, 0.9, f) + 0.45 * f;
          // Ordered dither between this layer's brightness and the next (never down to black).
          // Each dot crosses softly, so nothing pops while the land moves.
          let up = (rise * (1 + 2 * SOFT) - SOFT - BAYER[(j & 3) * 4 + (i & 3)]) / (2 * SOFT) + 0.5;
          up = up < 0 ? 0 : up > 1 ? 1 : up;
          up = 0.85 * up + 0.15 * rise;
          const m = smooth(amberLo, amberHi, e);
          const breath = shimmer[g] * w00 + shimmer[g + 1] * w10 + shimmer[g2] * w01 + shimmer[g2 + 1] * w11;
          const c = j * cols + i;
          const k = c * 4;
          let a = (LUM[l] + (LUM[l + 1] - LUM[l]) * up) * breath * (1 + m * glow);
          // Behind text: softly ease only the relief above the resting floor across a wide feather,
          // so the LED floor stays continuous with zero boxy cutout.
          if (dimMask) {
            const d = dimMask[c];
            if (d > 0 && a > LUM[0]) a = LUM[0] + (a - LUM[0]) * (1 - (1 - DIM) * d);
          }
          data[k] = ink[0] + (amber[0] - ink[0]) * m;
          data[k + 1] = ink[1] + (amber[1] - ink[1]) * m;
          data[k + 2] = ink[2] + (amber[2] - ink[2]) * m;
          data[k + 3] = Math.min(255, a * alpha * 255);
        }
      }
      cctx.putImageData(img, 0, 0);
      // Device pixels throughout: each cell is exactly cpx pixels, the dot tile repeats every cpx.
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalCompositeOperation = "source-over";
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(cells, 0, 0, cols * cpx, rows * cpx);
      ctx.globalCompositeOperation = "destination-in";
      ctx.fillStyle = mask;
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.globalCompositeOperation = "source-over";
    };
    let frames = 0, spent = 0;
    const tick = () => {
      timer = 0;
      if (!running) return;
      const t0 = performance.now();
      const dt = lastMs ? Math.min(0.1, (t0 - lastMs) / 1000) : 0;
      lastMs = t0;
      phase += dt * (1 + 0.25 * warm);
      draw(phase);
      spent += performance.now() - t0;
      if (++frames === 60) {
        postMessage({ frameMs: spent / frames });
        frames = 0;
        spent = 0;
      }
      timer = setTimeout(tick, Math.max(4, FRAME_MS - (performance.now() - t0)));
    };
    // The page posts only the keys that changed, so every key is read on its own: a resize in one
    // direction (or a new display scale alone) must not wipe the others or skip the re-setup.
    // Reading them as a group used to leave h and dpr undefined after a width-only resize, and
    // ignore height-only and scale-only changes: the canvas froze and the compositor stretched
    // it, which beat the dots into vertical and horizontal seams.
    onmessage = ({ data: msg }) => {
      if (msg.canvas) {
        canvas = msg.canvas;
        ctx = canvas.getContext("2d");
      }
      const resized = "w" in msg || "h" in msg || "dpr" in msg;
      if ("w" in msg) w = msg.w;
      if ("h" in msg) h = msg.h;
      if ("dpr" in msg) dpr = msg.dpr;
      if ("ink" in msg) ink = msg.ink;
      if ("amber" in msg) amber = msg.amber;
      if ("alpha" in msg) alpha = msg.alpha;
      if (msg.dim) dimRects = msg.dim;
      if ("quietCenter" in msg) quietCenter = msg.quietCenter;
      if ("quietHalf" in msg) quietHalf = msg.quietHalf;
      if ("busy" in msg) busy = msg.busy;
      if (!canvas || !w || !h) return;
      if (resized || msg.canvas) setup();
      if (msg.dim || resized || msg.canvas) buildDim();
      if ("running" in msg) {
        running = msg.running;
        if (!running) lastMs = 0;
      }
      if (running && !timer) {
        lastMs = performance.now();
        tick();
      } else if (!running) {
        draw(phase);
      }
    };
  `;

  const toRgb = (color) => {
    const probe = document.createElement("canvas").getContext("2d");
    probe.fillStyle = "#000";
    probe.fillStyle = color;
    const hex = probe.fillStyle;
    return hex.startsWith("#") ? [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) : [255, 106, 26];
  };

  const field = { canvas: null, worker: null, sent: {} };
  // Post only what changed since the last message.
  const fieldSend = (msg, transfer) => {
    const out = {};
    for (const key in msg) {
      const value = msg[key];
      const json = JSON.stringify(value);
      if (key === "canvas" || field.sent[key] !== json) {
        out[key] = value;
        if (key !== "canvas") field.sent[key] = json;
      }
    }
    if (Object.keys(out).length) field.worker.postMessage(out, transfer ?? []);
  };

  // Where unboxed thread text sits on screen: the relief eases softly around it (wide feather,
  // no hard edges). Opaque cards (user bubbles, composer) cover the dots themselves.
  const textRects = () => {
    const rects = [];
    const h = window.innerHeight;
    for (const el of document.querySelectorAll("[data-timeline-row-kind] .chat-markdown, [data-timeline-row-kind]:not([data-timeline-row-kind=\"message\"]) > *")) {
      const r = el.getBoundingClientRect();
      if (r.bottom < 0 || r.top > h || !r.width || !r.height) continue;
      rects.push([Math.round(r.left), Math.round(r.top), Math.round(r.width), Math.round(r.height)]);
      if (rects.length >= 48) break;
    }
    return rects;
  };

  const fieldState = () => {
    const style = getComputedStyle(root);
    const composer = document.querySelector("[data-chat-composer-form]")?.getBoundingClientRect();
    return {
      w: window.innerWidth,
      h: window.innerHeight,
      // The real scale (up to 3x), not 2x: a capped canvas is stretched by the compositor at
      // zoomed or 3x scales, which blurs the dots and beats against the grid.
      dpr: Math.min(3, window.devicePixelRatio || 1),
      ink: style.getPropertyValue("--cx-field-ink").split(",").map((v) => Number(v.trim()) || 0),
      amber: toRgb(style.getPropertyValue("--cx-amber").trim()),
      alpha: Number(style.getPropertyValue("--cx-field-alpha")) || 1,
      dim: textRects(),
      quietCenter: composer?.width ? Math.round(composer.left + composer.width / 2) : -1,
      quietHalf: composer?.width ? Math.round(composer.width / 2) : 0,
      busy: working.length > 0,
      // "Still" and "Off" (Control Center) stop the loop: one still frame, no ongoing CPU.
      running: root.classList.contains("codex-skin") && settings.fieldMode === "animated" && !document.hidden && !reduceMotion.matches,
    };
  };

  const ensureField = () => {
    if (!document.body) return;
    if (!field.canvas?.isConnected) {
      if (field.canvas || !("transferControlToOffscreen" in HTMLCanvasElement.prototype)) return;
      const canvas = document.createElement("canvas");
      canvas.className = "cx-field is-ready";
      canvas.setAttribute("aria-hidden", "true");
      document.body.prepend(canvas);
      field.canvas = canvas;
      try {
        field.worker = new Worker(URL.createObjectURL(new Blob([FIELD_WORKER], { type: "text/javascript" })));
        // Average draw time per frame, in the worker (off the main thread), for __cxPerf.
        field.worker.onmessage = ({ data }) => {
          if (data?.frameMs != null) (window.__cxPerf ??= {}).fieldWorkerMs = Math.round(data.frameMs * 10) / 10;
        };
        const offscreen = canvas.transferControlToOffscreen();
        field.sent = {};
        fieldSend({ canvas: offscreen, ...fieldState() }, [offscreen]);
      } catch {
        canvas.remove();
      }
      return;
    }
    // A <canvas> that leaves the body can't be handed over again: re-attach the same one.
    if (field.canvas.parentElement !== document.body) document.body.prepend(field.canvas);
    // Field "Off": the canvas is hidden (CSS); only stop the worker, nothing to redraw.
    if (settings.fieldMode === "off") return fieldSend({ running: false });
    fieldSend(fieldState());
  };
  window.addEventListener("resize", () => field.worker && fieldSend(fieldState()));
  // A new display scale (window moved to another screen, OS scale or zoom) does not always fire
  // "resize": watch the current ratio and re-arm on every change.
  const watchScale = () => {
    const query = matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
    query.addEventListener?.(
      "change",
      () => {
        if (field.worker) fieldSend(fieldState());
        watchScale();
      },
      { once: true },
    );
  };
  watchScale();
  let dimQueued = false;
  document.addEventListener(
    "scroll",
    () => {
      if (dimQueued || !field.worker || settings.fieldMode === "off") return;
      dimQueued = true;
      requestAnimationFrame(() => {
        dimQueued = false;
        fieldSend({ dim: textRects() });
      });
    },
    { capture: true, passive: true },
  );
  document.addEventListener("visibilitychange", () => field.worker && fieldSend(fieldState()));
  reduceMotion.addEventListener?.("change", () => field.worker && fieldSend(fieldState()));

  // Collapsed sidebar: T3 makes the whole sidebar inert, rail included. T3 Vulcan keeps the
  // rail in use, so the skin lifts that and makes only the hidden search and list inert.
  const syncCollapsedRail = () => {
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    if (!sidebar) return;
    const collapsed = sidebar.getAttribute("data-state") === "collapsed";
    if (collapsed && sidebar.hasAttribute("inert")) sidebar.removeAttribute("inert");
    const column = sidebar.querySelector('[data-sidebar="sidebar"] > div:first-child');
    for (const part of column ? [column.children[1], column.children[2]] : []) {
      if (!part || part.matches('[data-slot="sidebar-footer"]')) continue;
      if (collapsed && !part.hasAttribute("inert")) {
        part.setAttribute("inert", "");
        part.dataset.cxInert = "";
      } else if (!collapsed && "cxInert" in part.dataset) {
        part.removeAttribute("inert");
        delete part.dataset.cxInert;
      }
    }
  };
  new MutationObserver(syncCollapsedRail).observe(document.documentElement, {
    subtree: true,
    attributes: true,
    attributeFilter: ["inert", "data-state"],
  });

  // Cost probe (read with __cxPerf in devtools): max and total ms per routine.
  const timed = (name, fn) => {
    const t = performance.now();
    try {
      return fn();
    } finally {
      const d = performance.now() - t;
      const m = (window.__cxPerf ??= {})[name] ?? (window.__cxPerf[name] = { max: 0, total: 0, n: 0 });
      m.max = Math.max(m.max, d);
      m.total += d;
      m.n++;
    }
  };

  // The bottom composer overlay is transparent (the pixel field runs under it), so the message
  // scroller fades out above it with a CSS mask. Mirror the overlay's live height (it grows with
  // the textarea and the top drawer) into --cx-composer-mask; written only when it changes.
  let maskOverlay = null;
  let maskLast = "";
  const maskObserver = new ResizeObserver(() => syncComposerMask());
  const syncComposerMask = () => {
    const el = document.querySelector("[data-chat-composer-overlay].bottom-0");
    if (el !== maskOverlay) {
      if (maskOverlay) maskObserver.unobserve(maskOverlay);
      maskOverlay = el;
      if (el) maskObserver.observe(el);
    }
    const h = el ? Math.round(el.getBoundingClientRect().height) : 0;
    const value = h ? `${h}px` : "";
    if (value === maskLast) return;
    maskLast = value;
    if (value) {
      root.style.setProperty("--cx-composer-mask", value);
      root.style.setProperty("--cx-composer-fade", "28px");
    } else {
      root.style.removeProperty("--cx-composer-mask");
      root.style.removeProperty("--cx-composer-fade");
    }
  };

  // Coalesce mutation bursts (streaming messages) into one check per frame.
  let scheduled = false;
  const schedule = () => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => {
      scheduled = false;
      timed("newChat", ensureNewChatRow);
      timed("rail", ensureRail);
      timed("stopSteer", ensureStopSteer);
      timed("captions", ensureRenderCaptions);
      timed("field", ensureField);
      timed("composerMask", syncComposerMask);
      timed("rows", ensureRows);
      timed("chrome", ensureSidebarChrome);
      syncVulcan();
      syncCollapsedRail();
      // Chat width follows the details card; a root attribute instead of a page-wide :has().
      const details = Boolean(document.querySelector("[data-thread-details-card]"));
      if (root.hasAttribute("data-cx-details") !== details) root.toggleAttribute("data-cx-details", details);
    });
  };

  const start = () => {
    ensureNewChatRow();
    ensureRail();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
    // Threads in a filtered-out project start and stop without touching the DOM; poll the stores.
    setInterval(() => {
      if (!document.hidden) schedule();
    }, 2000);
    // Refresh the project catalog once the app has settled, and when the window comes back.
    setTimeout(() => maybeHarvest(true), 2500);
    window.addEventListener("focus", () => setTimeout(() => maybeHarvest(true), 600));
  };

  if (document.body) start();
  else document.addEventListener("DOMContentLoaded", start, { once: true });
})();
