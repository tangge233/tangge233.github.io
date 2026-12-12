// 画布绘制：点阵由舞台 CSS 提供，画布只画砖块、横杆、小球和瞄准线。
// 游戏使用 1440×810 逻辑坐标，再按容器尺寸和 DPR 等比映射到真实画布。

const DPR_LIMIT = 2;
const FONT_STACK = '-apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';

export function createRenderer(canvas, { friends, images }) {
  const ctx = canvas.getContext("2d", { alpha: true });
  if (!ctx) throw new Error("breakout: canvas 2d context is unavailable");

  const brickLayer = document.createElement("canvas");
  let width = 0;
  let height = 0;
  let displayWidth = 0;
  let displayHeight = 0;
  let dpr = 0;
  let brickLayerDirty = true;
  let cachedThemeKey = "";

  return {
    resize,
    draw,
    invalidateBoard,
  };

  function resize(nextDisplayWidth, nextDisplayHeight, nextWidth, nextHeight) {
    displayWidth = Math.max(1, Math.round(nextDisplayWidth));
    displayHeight = Math.max(1, Math.round(nextDisplayHeight));
    width = Math.max(1, Math.round(nextWidth));
    height = Math.max(1, Math.round(nextHeight));
    syncBuffer(true);
  }

  function draw(scene) {
    if (!width || !height) return;
    syncBuffer(false);

    const colors = readThemeColors();
    const themeKey = Object.values(colors).join("|");
    if (themeKey !== cachedThemeKey) {
      cachedThemeKey = themeKey;
      brickLayerDirty = true;
    }
    if (brickLayerDirty) {
      paintBrickLayer(scene.bricks, colors);
      brickLayerDirty = false;
    }

    ctx.clearRect(0, 0, width, height);
    ctx.drawImage(brickLayer, 0, 0, width, height);
    drawAimGuide(scene, colors);
    drawPaddle(scene.paddle, colors);
    if (scene.phase !== "cleared") drawBall(scene.ball, colors);
  }

  function invalidateBoard() {
    brickLayerDirty = true;
  }

  function syncBuffer(force) {
    const nextDpr = Math.min(window.devicePixelRatio || 1, DPR_LIMIT);
    const pixelWidth = Math.max(1, Math.round(displayWidth * nextDpr));
    const pixelHeight = Math.max(1, Math.round(displayHeight * nextDpr));

    if (!force && nextDpr === dpr && canvas.width === pixelWidth && canvas.height === pixelHeight) {
      return;
    }

    dpr = nextDpr;
    canvas.width = pixelWidth;
    canvas.height = pixelHeight;
    ctx.setTransform(pixelWidth / width, 0, 0, pixelHeight / height, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    brickLayerDirty = true;
  }

  function readThemeColors() {
    const styles = getComputedStyle(canvas);
    return {
      background: styles.getPropertyValue("--card-background").trim() || "#ffffff",
      paddle: styles.getPropertyValue("--breakout-paddle").trim() || "#263238",
      paddleMark: styles.getPropertyValue("--breakout-paddle-mark").trim() || "#f5f5fa",
      ball: styles.getPropertyValue("--breakout-ball").trim() || "#c2410c",
      selection: styles.getPropertyValue("--card-background-selected").trim() || "#f4f4f5",
      main: styles.getPropertyValue("--card-text-color-main").trim() || "#18181b",
      separator: styles.getPropertyValue("--card-separator-color").trim() || "#e4e4e7",
      secondary: styles.getPropertyValue("--card-text-color-secondary").trim() || "#52525b",
    };
  }

  function paintBrickLayer(bricks, colors) {
    brickLayer.width = canvas.width;
    brickLayer.height = canvas.height;

    const layerCtx = brickLayer.getContext("2d");
    if (!layerCtx) throw new Error("breakout: static canvas context is unavailable");
    layerCtx.setTransform(canvas.width / width, 0, 0, canvas.height / height, 0, 0);
    layerCtx.clearRect(0, 0, width, height);
    layerCtx.imageSmoothingEnabled = true;
    layerCtx.imageSmoothingQuality = "high";
    drawBricks(layerCtx, bricks, colors);
  }

  function drawBricks(layerCtx, bricks, colors) {
    for (const brick of bricks) {
      if (!brick.alive) continue;

      layerCtx.fillStyle = brick.kind === "friend" ? colors.background : colors.selection;
      layerCtx.fillRect(brick.x, brick.y, brick.w, brick.h);

      if (brick.kind === "friend") {
        drawFriendAvatar(layerCtx, brick, colors);
      }

      layerCtx.strokeStyle = colors.separator;
      layerCtx.lineWidth = 1;
      layerCtx.strokeRect(brick.x + 0.5, brick.y + 0.5, brick.w - 1, brick.h - 1);
    }
  }

  function drawFriendAvatar(layerCtx, brick, colors) {
    const inset = Math.max(1, Math.min(4, brick.w * 0.08));
    const size = Math.max(1, Math.min(brick.w, brick.h) - inset * 2);
    const x = brick.x + inset;
    const y = brick.y + inset;
    const image = images[brick.friendIndex];

    if (image && image.complete && image.naturalWidth > 0) {
      drawImageCover(layerCtx, image, x, y, size);
      return;
    }

    layerCtx.fillStyle = colors.secondary;
    layerCtx.globalAlpha = 0.1;
    layerCtx.fillRect(x, y, size, size);
    layerCtx.globalAlpha = 1;

    const name = friends[brick.friendIndex] && friends[brick.friendIndex].name;
    if (!name) return;
    layerCtx.fillStyle = colors.main;
    layerCtx.font = "600 " + Math.round(size * 0.4) + "px " + FONT_STACK;
    layerCtx.textAlign = "center";
    layerCtx.textBaseline = "middle";
    layerCtx.fillText(name.slice(0, 1), x + size / 2, y + size / 2);
  }

  function drawImageCover(layerCtx, image, x, y, size) {
    const scale = Math.max(size / image.naturalWidth, size / image.naturalHeight);
    const sourceWidth = size / scale;
    const sourceHeight = size / scale;
    const sourceX = (image.naturalWidth - sourceWidth) / 2;
    const sourceY = (image.naturalHeight - sourceHeight) / 2;
    layerCtx.drawImage(image, sourceX, sourceY, sourceWidth, sourceHeight, x, y, size, size);
  }

  function drawPaddle(paddle, colors) {
    const radius = paddle.h / 2;
    const markWidth = Math.min(24, paddle.w * 0.16);
    const markHeight = 2;

    roundedRectPath(ctx, paddle.x, paddle.y, paddle.w, paddle.h, radius);
    ctx.fillStyle = colors.paddle;
    ctx.fill();

    ctx.fillStyle = colors.paddleMark;
    ctx.fillRect(
      paddle.x + (paddle.w - markWidth) / 2,
      paddle.y + (paddle.h - markHeight) / 2,
      markWidth,
      markHeight
    );
  }

  function drawBall(ball, colors) {
    ctx.fillStyle = colors.ball;
    ctx.beginPath();
    ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI * 2);
    ctx.fill();
  }

  function drawAimGuide(scene, colors) {
    if (scene.phase !== "aim") return;

    const ball = scene.ball;
    const startY = ball.y - ball.r - 16;
    const endY = startY - 64;

    ctx.save();
    ctx.globalAlpha = 0.3;
    ctx.strokeStyle = colors.ball;
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 10]);
    ctx.beginPath();
    ctx.moveTo(ball.x, startY);
    ctx.lineTo(ball.x, endY);
    ctx.stroke();
    ctx.restore();
  }
}

function roundedRectPath(context, x, y, width, height, radius) {
  const r = Math.max(0, Math.min(radius, width / 2, height / 2));
  context.beginPath();
  context.moveTo(x + r, y);
  context.lineTo(x + width - r, y);
  context.quadraticCurveTo(x + width, y, x + width, y + r);
  context.lineTo(x + width, y + height - r);
  context.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
  context.lineTo(x + r, y + height);
  context.quadraticCurveTo(x, y + height, x, y + height - r);
  context.lineTo(x, y + r);
  context.quadraticCurveTo(x, y, x + r, y);
  context.closePath();
}
