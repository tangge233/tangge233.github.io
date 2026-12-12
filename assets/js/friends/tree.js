// 域名树的构建与布局，只处理数据，不碰 DOM

const SELF_LABEL = "@";

// 纯排版间距，与 CSS 无关；节点和卡片的尺寸由调用方量好后传进来
const SPACING = {
  columnGap: 26,
  rowGap: 16,
  groupGap: 18,
  rootGap: 30,
  paddingX: 20,
  paddingY: 40,
  minColumn: 54,
};

export function buildForest(friends) {
  const root = createNode("", -1, null);

  for (const friend of friends) {
    if (!Array.isArray(friend.labels) || friend.labels.length === 0) continue;

    let node = root;
    for (const label of friend.labels) {
      let child = node.children.find((item) => item.label === label);
      if (!child) {
        child = createNode(label, node.depth + 1, node);
        node.children.push(child);
      }
      node = child;
    }
    node.friends.push(friend);
  }

  if (root.children.length === 0) return [];

  countFriends(root);
  sortChildren(root);
  liftSelfFriends(root);

  let nextId = 0;
  const assignId = (node) => {
    node.id = nextId;
    nextId += 1;
    node.children.forEach(assignId);
  };
  assignId(root);

  return root.children;
}

// metrics: { nodeWidths: Map<节点, 宽度>, leafWidth: 卡片宽度, leafHeight: 卡片高度 }
export function layoutForest(roots, metrics) {
  const { nodeWidths, leafWidth, leafHeight } = metrics;
  const rowHeight = leafHeight + SPACING.rowGap;

  const columnWidths = [];
  forEachNode(roots, (node) => {
    const width = nodeWidths.get(node);
    columnWidths[node.depth] = Math.max(columnWidths[node.depth] || 0, width, SPACING.minColumn);
  });

  const columnX = [SPACING.paddingX];
  for (let depth = 0; depth < columnWidths.length; depth += 1) {
    columnX[depth + 1] = columnX[depth] + columnWidths[depth] + SPACING.columnGap;
  }

  roots.forEach((root) => measureHeight(root, rowHeight));

  const positions = new Map();
  let cursor = SPACING.paddingY;
  roots.forEach((root) => {
    placeNode(root, cursor, columnX, positions, rowHeight);
    cursor += root.height + SPACING.rootGap;
  });

  let contentWidth = 0;
  for (const position of positions.values()) {
    contentWidth = Math.max(contentWidth, position.x + leafWidth);
  }

  return {
    width: contentWidth + SPACING.paddingX,
    height: cursor - SPACING.rootGap + SPACING.paddingY,
    positions,
  };
}

function createNode(label, depth, parent) {
  return {
    label,
    depth,
    parent,
    children: [],
    friends: [],
    count: 0,
    id: 0,
    x: 0,
    y: 0,
    height: 0,
  };
}

function countFriends(node) {
  node.count = node.friends.length;
  for (const child of node.children) {
    node.count += countFriends(child);
  }
  return node.count;
}

function sortChildren(node) {
  node.children.sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
  node.children.forEach(sortChildren);
}

function liftSelfFriends(node) {
  if (node.children.length > 0 && node.friends.length > 0) {
    const self = createNode(SELF_LABEL, node.depth + 1, node);
    self.friends = node.friends;
    self.count = self.friends.length;
    node.friends = [];
    node.children.unshift(self);
  }
  node.children.forEach(liftSelfFriends);
}

export function forEachNode(roots, visit) {
  const walk = (node) => {
    visit(node);
    node.children.forEach(walk);
  };
  roots.forEach(walk);
}

function measureHeight(node, rowHeight) {
  if (node.children.length === 0) {
    node.height = node.friends.length * rowHeight;
    return node.height;
  }

  let height = 0;
  node.children.forEach((child, index) => {
    height += measureHeight(child, rowHeight);
    if (index < node.children.length - 1) height += SPACING.groupGap;
  });
  node.height = height;
  return height;
}

function placeNode(node, top, columnX, positions, rowHeight) {
  node.x = columnX[node.depth];

  if (node.children.length === 0) {
    node.y = top + node.height / 2;
    node.friends.forEach((friend, index) => {
      positions.set(friend, {
        x: columnX[node.depth + 1],
        y: top + (index + 0.5) * rowHeight,
        node,
      });
    });
    return;
  }

  let cursor = top;
  node.children.forEach((child) => {
    placeNode(child, cursor, columnX, positions, rowHeight);
    cursor += child.height + SPACING.groupGap;
  });
  node.y = (node.children[0].y + node.children[node.children.length - 1].y) / 2;
}