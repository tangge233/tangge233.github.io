import { createFriendCard } from "./cards.js";
import { createElement, createSvg } from "./dom.js";
import { buildForest, forEachNode, layoutForest } from "./tree.js";

export function renderGraph(container, friends) {
  const roots = buildForest(friends);
  if (roots.length === 0) throw new Error("no valid domains");

  const nodes = [];
  forEachNode(roots, (node) => nodes.push(node));

  const stage = createElement("div", "friends-graph__stage");
  container.replaceChildren(stage);

  // 节点和卡片先不带坐标放进舞台：它们的尺寸只由 CSS 决定，量完真实尺寸再排版
  const nodeElements = new Map();
  const nodeWidths = new Map();
  const nodeFragment = document.createDocumentFragment();

  for (const node of nodes) {
    const el = createElement("div", node.depth === 0 ? "fg-node fg-node--tld" : "fg-node");
    el.dataset.nodeId = String(node.id);
    el.append(
      createElement("span", "fg-node__dot"),
      createElement("span", "fg-node__label", node.label)
    );
    if (node.depth === 0) {
      el.appendChild(createElement("span", "fg-node__count", String(node.count)));
    }
    nodeFragment.appendChild(el);
    nodeElements.set(node, el);
  }
  stage.appendChild(nodeFragment);

  const cards = friends.map((friend) => createFriendCard(friend));
  stage.append(...cards);

  for (const node of nodes) {
    nodeWidths.set(node, nodeElements.get(node).offsetWidth);
  }

  const layout = layoutForest(roots, {
    nodeWidths,
    leafWidth: Math.max(...cards.map((card) => card.offsetWidth)),
    leafHeight: Math.max(...cards.map((card) => card.offsetHeight)),
  });
  if (layout.positions.size === 0) throw new Error("no friend positions");

  stage.style.width = `${layout.width}px`;
  stage.style.height = `${layout.height}px`;

  for (const node of nodes) {
    const el = nodeElements.get(node);
    el.style.left = `${node.x}px`;
    el.style.top = `${node.y}px`;
  }

  const placedCards = [];
  const friendByCard = new Map();

  cards.forEach((card, index) => {
    const friend = friends[index];
    const position = layout.positions.get(friend);
    if (!position) {
      card.remove();
      return;
    }
    card.style.left = `${position.x}px`;
    card.style.top = `${position.y}px`;
    card.dataset.nodeId = String(position.node.id);
    placedCards.push(card);
    friendByCard.set(card, friend);
  });

  const svg = createSvg("svg", {
    class: "friends-graph__links",
    width: layout.width,
    height: layout.height,
    viewBox: `0 0 ${layout.width} ${layout.height}`,
    "aria-hidden": "true",
  });
  stage.prepend(svg);

  const edgeByChild = new Map();
  const edgeByFriend = new Map();
  const pathFragment = document.createDocumentFragment();
  let pathIndex = 0;

  const addPath = (from, to, fromWidth, targetMap, key) => {
    const path = createSvg("path", {
      class: "friends-graph__link",
      pathLength: "1",
      d: pathData(from, to, fromWidth),
    });
    path.style.setProperty("--i", String(pathIndex));
    pathIndex += 1;
    pathFragment.appendChild(path);
    targetMap.set(key, path);
  };

  for (const node of nodes) {
    if (node.parent && node.parent.depth >= 0) {
      addPath(node.parent, node, nodeWidths.get(node.parent), edgeByChild, node.id);
    }

    if (node.children.length === 0) {
      for (const friend of node.friends) {
        const position = layout.positions.get(friend);
        if (!position) continue;
        addPath(node, position, nodeWidths.get(node), edgeByFriend, friend);
      }
    }
  }
  svg.appendChild(pathFragment);

  const clearHighlight = () => {
    container.classList.remove("is-highlighting");
    stage.querySelectorAll(".is-active").forEach((el) => el.classList.remove("is-active"));
  };

  const highlight = (card) => {
    const friend = friendByCard.get(card);
    const position = friend && layout.positions.get(friend);
    if (!position) return;

    clearHighlight();
    container.classList.add("is-highlighting");
    card.classList.add("is-active");

    let node = position.node;
    while (node) {
      const el = nodeElements.get(node);
      if (el) el.classList.add("is-active");
      const edge = edgeByChild.get(node.id);
      if (edge) edge.classList.add("is-active");
      node = node.parent;
    }

    const edge = edgeByFriend.get(friend);
    if (edge) edge.classList.add("is-active");
  };

  for (const card of placedCards) {
    card.addEventListener("mouseenter", () => highlight(card));
    card.addEventListener("mouseleave", clearHighlight);
    card.addEventListener("focus", () => highlight(card));
    card.addEventListener("blur", clearHighlight);
  }

  return { clearHighlight };
}

function pathData(from, to, fromWidth) {
  const startX = from.x + fromWidth + 6;
  const startY = from.y;
  const endX = to.x - 6;
  const endY = to.y;
  const bend = Math.max(18, (endX - startX) * 0.45);

  return `M ${startX} ${startY} C ${startX + bend} ${startY}, ${endX - bend} ${endY}, ${endX} ${endY}`;
}
