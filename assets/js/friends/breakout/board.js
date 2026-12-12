// 打砖块棋盘：按经典砖墙排列 32×32 方块，并随机把友链头像绑定到其中一部分。
import { BRICK_GAP, BRICK_PITCH, BRICK_SIZE } from "./config.js";

/**
 * @param {{ area: {x:number,y:number,width:number,height:number}, friends: object[], found?: Set<number>, random?: () => number }} options
 */
export function buildBoard({ area, friends, found = new Set(), random = Math.random }) {
  const width = Number(area && area.width) || 0;
  const height = Number(area && area.height) || 0;

  if (width < 1 || height < 1) {
    return {
      bricks: [],
      unplacedFriends: friends.length,
    };
  }

  const columns = Math.max(1, Math.floor(width / BRICK_PITCH));
  const rows = Math.max(1, Math.floor(height / BRICK_PITCH));
  const gridWidth = columns * BRICK_PITCH - BRICK_GAP;
  const gridHeight = rows * BRICK_PITCH - BRICK_GAP;
  const offsetX = area.x + (width - gridWidth) / 2;
  const offsetY = area.y + (height - gridHeight) / 2;

  const pending = [];
  friends.forEach((_, index) => {
    if (!found.has(index)) pending.push(index);
  });

  const cells = Array.from({ length: columns * rows }, (_, index) => index);
  shuffle(cells, random);

  const friendByCell = new Map();
  cells.slice(0, pending.length).forEach((cellIndex, pendingIndex) => {
    friendByCell.set(cellIndex, pending[pendingIndex]);
  });

  const bricks = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const cellIndex = row * columns + column;
      const friendIndex = friendByCell.get(cellIndex);
      bricks.push({
        kind: friendIndex === undefined ? "normal" : "friend",
        friendIndex: friendIndex === undefined ? -1 : friendIndex,
        x: offsetX + column * BRICK_PITCH,
        y: offsetY + row * BRICK_PITCH,
        w: BRICK_SIZE,
        h: BRICK_SIZE,
        alive: true,
      });
    }
  }

  return {
    bricks,
    unplacedFriends: Math.max(0, pending.length - cells.length),
  };
}

function shuffle(items, random) {
  for (let index = items.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    const value = items[index];
    items[index] = items[swap];
    items[swap] = value;
  }
  return items;
}
