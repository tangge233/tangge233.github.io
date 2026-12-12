// 友链页入口：解析数据、切换图谱/卡片、处理无 JS 时的降级
import { renderCardGrid } from "./cards.js";
import { renderGraph } from "./graph.js";

const hub = document.querySelector("[data-friends-hub]");
if (hub) init(hub);

function init(hub) {
  const graphEl = hub.querySelector("[data-friends-graph]");
  const dataEl = hub.querySelector("[data-friends-data]");
  const graphPanel = hub.querySelector("#friends-panel-graph");
  const cardsPanel = hub.querySelector("#friends-panel-cards");
  const cardsEl = hub.querySelector("[data-friends-cards]");
  const fallbackEl = hub.querySelector("[data-friends-fallback]");
  const tabs = Array.from(hub.querySelectorAll("[data-friends-view]"));

  if (!graphEl || !dataEl || !graphPanel || !cardsPanel || !cardsEl) return;

  const friends = readFriends(dataEl);
  if (friends.length === 0) return;

  // 卡片视图不是默认视图，第一次切过去再渲染
  let cardsRendered = false;

  // 图谱要先显示出来才能量尺寸
  graphPanel.hidden = false;
  let graph = null;
  try {
    graph = renderGraph(graphEl, friends);
  } catch (error) {
    console.error("friends: failed to render graph", error);
  }

  if (fallbackEl) fallbackEl.remove();

  if (!graph) {
    // 图谱不可用：退回卡片视图，工具栏保持隐藏
    setView("cards");
    return;
  }

  hub.classList.add("is-ready");

  for (const tab of tabs) {
    tab.addEventListener("click", () => setView(tab.dataset.friendsView));
    tab.addEventListener("keydown", (event) => onTabKeydown(event, tab));
  }

  setView("graph");

  function setView(view, focusTab = false) {
    const showGraph = view === "graph" && graph !== null;

    if (showGraph) {
      graphPanel.hidden = false;
      cardsPanel.hidden = true;
    } else {
      if (!cardsRendered) {
        renderCardGrid(cardsEl, friends);
        cardsRendered = true;
      }
      graphPanel.hidden = true;
      cardsPanel.hidden = false;
      if (graphPanel.contains(document.activeElement)) {
        document.activeElement.blur();
      }
      if (graph) graph.clearHighlight();
    }

    for (const tab of tabs) {
      const active = tab.dataset.friendsView === view;
      tab.classList.toggle("is-active", active);
      tab.setAttribute("aria-selected", String(active));
      tab.tabIndex = active ? 0 : -1;
      if (active && focusTab) tab.focus();
    }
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

  function onTabKeydown(event, tab) {
    const index = tabs.indexOf(tab);
    let nextIndex = null;

    if (event.key === "ArrowRight") nextIndex = (index + 1) % tabs.length;
    else if (event.key === "ArrowLeft") nextIndex = (index - 1 + tabs.length) % tabs.length;
    else if (event.key === "Home") nextIndex = 0;
    else if (event.key === "End") nextIndex = tabs.length - 1;

    if (nextIndex === null) return;
    event.preventDefault();
    setView(tabs[nextIndex].dataset.friendsView, true);
  }
}
