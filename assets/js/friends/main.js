// 友链页入口：解析数据、切换图谱/卡片/打砖块，处理无 JS 时的降级
import { createBreakoutView } from "./breakout.js";
import { renderCardGrid } from "./cards.js";
import { renderGraph } from "./graph.js";

const hub = document.querySelector("[data-friends-hub]");
if (hub) init(hub);

function init(hub) {
  const dataEl = hub.querySelector("[data-friends-data]");
  const fallbackEl = hub.querySelector("[data-friends-fallback]");
  const graphEl = hub.querySelector("[data-friends-graph]");
  const cardsEl = hub.querySelector("[data-friends-cards]");
  const graphPanel = hub.querySelector("#friends-panel-graph");
  const cardsPanel = hub.querySelector("#friends-panel-cards");
  const breakoutPanel = hub.querySelector("#friends-panel-breakout");
  const breakoutEl = hub.querySelector("[data-friends-breakout]");
  const graphTab = hub.querySelector("#friends-tab-graph");
  const breakoutTab = hub.querySelector("#friends-tab-breakout");
  const tabs = Array.from(hub.querySelectorAll("[data-friends-view]"));

  if (!dataEl || !graphEl || !graphPanel || !cardsEl || !cardsPanel || !breakoutPanel || !breakoutEl) {
    return;
  }

  const friends = readFriends(dataEl);
  if (friends.length === 0) return;

  // 图谱要先显示出来才能量尺寸；渲染失败时隐藏入口，默认落到卡片视图
  graphPanel.hidden = false;
  let graph = null;
  try {
    graph = renderGraph(graphEl, friends);
  } catch (error) {
    console.error("friends: failed to render graph", error);
    if (graphTab) graphTab.hidden = true;
    graphPanel.hidden = true;
  }

  if (fallbackEl) fallbackEl.remove();
  hub.classList.add("is-ready");

  const state = {
    current: null,
    cardsRendered: false,
    breakout: null,
    breakoutBroken: false,
  };

  const viewPanels = {
    graph: graphPanel,
    cards: cardsPanel,
    breakout: breakoutPanel,
  };

  for (const tab of tabs) {
    tab.addEventListener("click", () => setView(tab.dataset.friendsView));
    tab.addEventListener("keydown", (event) => onTabKeydown(event, tab));
  }

  setView(graph ? "graph" : "cards");

  function setView(view, focusTab = false) {
    if (view === "graph" && !graph) view = "cards";
    if (view === "breakout" && state.breakoutBroken) view = "cards";
    if (!view) return;

    if (view === state.current) {
      updateTabs(view, focusTab);
      return;
    }

    if (state.current) deactivateView(state.current);
    state.current = null;

    for (const panel of Object.values(viewPanels)) panel.hidden = true;

    const panel = viewPanels[view];
    panel.hidden = false;

    if (view === "breakout" && !ensureBreakout()) {
      panel.hidden = true;
      setView("cards", focusTab);
      return;
    }

    if (view === "cards" && !state.cardsRendered) {
      renderCardGrid(cardsEl, friends);
      state.cardsRendered = true;
    }

    if (view === "breakout") state.breakout.activate();

    state.current = view;
    updateTabs(view, focusTab);
  }

  function ensureBreakout() {
    if (state.breakout) return true;
    if (state.breakoutBroken) return false;

    try {
      state.breakout = createBreakoutView(breakoutEl, friends);
      return true;
    } catch (error) {
      console.error("friends: failed to initialize breakout", error);
      state.breakoutBroken = true;
      if (breakoutTab) breakoutTab.hidden = true;
      return false;
    }
  }

  function deactivateView(view) {
    if (view === "graph" && graph) graph.clearHighlight();
    if (view === "breakout" && state.breakout) state.breakout.deactivate();

    const panel = viewPanels[view];
    if (panel && panel.contains(document.activeElement)) {
      document.activeElement.blur();
    }
  }

  function updateTabs(view, focusTab) {
    for (const tab of tabs) {
      if (tab.hidden) continue;
      const isActive = tab.dataset.friendsView === view;
      tab.classList.toggle("is-active", isActive);
      tab.setAttribute("aria-selected", String(isActive));
      tab.tabIndex = isActive ? 0 : -1;
      if (isActive && focusTab) tab.focus();
    }
  }

  function onTabKeydown(event, tab) {
    const visibleTabs = tabs.filter((item) => !item.hidden);
    const index = visibleTabs.indexOf(tab);
    if (index < 0) return;

    let nextIndex = null;
    if (event.key === "ArrowRight") nextIndex = (index + 1) % visibleTabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + visibleTabs.length) % visibleTabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = visibleTabs.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    setView(visibleTabs[nextIndex].dataset.friendsView, true);
  }

  function readFriends(el) {
    try {
      const data = JSON.parse(el.textContent);
      return Array.isArray(data.friends) ? data.friends : [];
    } catch (error) {
      console.error("friends: invalid data", error);
      return [];
    }
  }
}
