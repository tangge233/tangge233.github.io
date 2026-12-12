import { buildBoard } from "./board.js";
import {
  BALL_RADIUS,
  BALL_SPEED,
  BOARD_HEIGHT,
  BOARD_TOP,
  PADDLE_BOTTOM,
  PADDLE_EDGE_INSET,
  PADDLE_HEIGHT,
  PADDLE_SPEED,
  PADDLE_WIDTH,
  WORLD_HEIGHT,
  WORLD_WIDTH,
} from "./config.js";

const STEP = 1 / 120;
const MAX_FRAME = 0.05;
const MAX_BOUNCE_ANGLE = Math.PI / 3;

/**
 * 打砖块状态机：只负责物理、随机棋盘和游戏流程，绘制与 DOM 都交给外部。
 * 阶段：aim → playing ⇄ paused / friend → cleared
 */
export function createGame({ friends, renderer, events = {}, random = Math.random }) {
  if (!renderer) throw new Error("breakout: renderer is required");

  const geometry = computeGeometry(WORLD_WIDTH, WORLD_HEIGHT);
  const state = {
    phase: "aim",
    width: WORLD_WIDTH,
    height: WORLD_HEIGHT,
    bricks: [],
    paddle: { x: 0, y: 0, w: 0, h: 0 },
    paddleSpeed: 0,
    ballSpeed: BALL_SPEED,
    ball: { x: 0, y: 0, vx: 0, vy: 0, r: BALL_RADIUS },
    found: new Set(),
  };

  let active = false;
  let frameId = 0;
  let lastFrame = 0;
  let accumulator = 0;
  let dirty = true;
  let paddleDirection = 0;
  let suspendedPhase = "aim";
  let displayWidth = 0;
  let displayHeight = 0;

  buildRound();
  resetBall();

  return {
    resize,
    activate,
    deactivate,
    launch,
    pause,
    resume,
    restart,
    continueAfterFriend,
    setPaddleCenter,
    setPaddleDirection,
    invalidate,
    destroy,
    get phase() {
      return state.phase;
    },
    get width() {
      return state.width;
    },
  };

  function resize(width, height) {
    const w = Math.round(width);
    const h = Math.round(height);
    if (!Number.isFinite(w) || !Number.isFinite(h) || w < 1 || h < 1) return;
    if (w === displayWidth && h === displayHeight) return;

    displayWidth = w;
    displayHeight = h;
    renderer.resize(w, h, WORLD_WIDTH, WORLD_HEIGHT);
    dirty = true;
  }

  function activate() {
    if (active) return;
    active = true;
    lastFrame = 0;
    accumulator = 0;
    frameId = requestAnimationFrame(frame);
  }

  function deactivate() {
    if (!active) return;
    active = false;
    stopLoop();
    pause();
  }

  function launch() {
    if (state.phase !== "aim") return false;

    const angle = (0.16 + random() * 0.42) * (random() < 0.5 ? -1 : 1);
    state.ball.vx = Math.sin(angle) * state.ballSpeed;
    state.ball.vy = -Math.cos(angle) * state.ballSpeed;
    accumulator = 0;
    lastFrame = 0;
    setPhase("playing");
    return true;
  }

  function pause() {
    if (state.phase !== "aim" && state.phase !== "playing") return;
    suspendedPhase = state.phase;
    setPhase("paused");
  }

  function resume() {
    if (state.phase !== "paused") return;
    accumulator = 0;
    lastFrame = 0;
    setPhase(suspendedPhase === "playing" ? "playing" : "aim");
  }

  function restart() {
    state.found.clear();
    buildRound();
    resetBall();
    suspendedPhase = "aim";
    setPhase("aim");
    dirty = true;
    emitProgress();
  }

  function continueAfterFriend() {
    if (state.phase !== "friend") return;

    if (state.found.size >= friends.length) {
      setPhase("cleared");
      return;
    }

    accumulator = 0;
    lastFrame = 0;
    setPhase("playing");
  }

  function setPaddleCenter(center) {
    if (state.phase !== "aim" && state.phase !== "playing") return;

    const paddle = state.paddle;
    const next = clamp(
      center - paddle.w / 2,
      PADDLE_EDGE_INSET,
      state.width - paddle.w - PADDLE_EDGE_INSET
    );
    if (next === paddle.x) return;

    paddle.x = next;
    if (state.phase === "aim") syncBallToPaddle();
    dirty = true;
  }

  function setPaddleDirection(direction) {
    paddleDirection = clamp(Math.sign(direction), -1, 1);
  }

  function invalidate() {
    renderer.invalidateBoard();
    dirty = true;
  }

  function destroy() {
    active = false;
    stopLoop();
  }

  function computeGeometry(w, h) {
    return {
      board: {
        x: 0,
        y: BOARD_TOP,
        width: w,
        height: BOARD_HEIGHT,
      },
      paddleWidth: PADDLE_WIDTH,
      paddleHeight: PADDLE_HEIGHT,
      paddleY: h - PADDLE_BOTTOM - PADDLE_HEIGHT,
      paddleSpeed: PADDLE_SPEED,
      ballSpeed: BALL_SPEED,
      ballRadius: BALL_RADIUS,
    };
  }

  function buildRound() {
    const board = buildBoard({
      area: geometry.board,
      friends,
      found: state.found,
      random,
    });

    if (board.unplacedFriends > 0) {
      console.warn("breakout: " + board.unplacedFriends + " friend(s) could not be placed on the board");
    }

    state.bricks = board.bricks;
    renderer.invalidateBoard();
    state.paddle = {
      x: (state.width - geometry.paddleWidth) / 2,
      y: geometry.paddleY,
      w: geometry.paddleWidth,
      h: geometry.paddleHeight,
    };
    state.paddleSpeed = geometry.paddleSpeed;
    state.ballSpeed = geometry.ballSpeed;
    state.ball.r = geometry.ballRadius;
  }

  function resetBall() {
    const ball = state.ball;
    const paddle = state.paddle;
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r - 1;
    ball.vx = 0;
    ball.vy = 0;
  }

  function syncBallToPaddle() {
    const ball = state.ball;
    const paddle = state.paddle;
    ball.x = paddle.x + paddle.w / 2;
    ball.y = paddle.y - ball.r - 1;
  }

  function setPhase(phase) {
    if (state.phase === phase) return;
    state.phase = phase;
    dirty = true;
    if (events.onPhaseChange) events.onPhaseChange(phase);
  }

  function emitProgress() {
    if (events.onProgress) events.onProgress(state.found.size, friends.length);
  }

  function frame(now) {
    if (!active) return;
    if (!lastFrame) lastFrame = now;

    const delta = Math.min((now - lastFrame) / 1000, MAX_FRAME);
    lastFrame = now;

    if (state.phase === "playing") {
      accumulator += delta;
      let steps = 0;
      while (accumulator >= STEP && steps < 10) {
        step(STEP);
        accumulator -= STEP;
        steps += 1;
        if (state.phase !== "playing") break;
      }
      draw();
    } else if (dirty) {
      draw();
    }

    frameId = requestAnimationFrame(frame);
  }

  function stopLoop() {
    if (frameId) cancelAnimationFrame(frameId);
    frameId = 0;
  }

  function step(delta) {
    movePaddle(delta);

    const ball = state.ball;
    const prevX = ball.x;
    const prevY = ball.y;

    ball.x += ball.vx * delta;
    ball.y += ball.vy * delta;

    if (ball.x - ball.r < 0) {
      ball.x = ball.r;
      ball.vx = Math.abs(ball.vx);
    } else if (ball.x + ball.r > state.width) {
      ball.x = state.width - ball.r;
      ball.vx = -Math.abs(ball.vx);
    }

    if (ball.y - ball.r < 0) {
      ball.y = ball.r;
      ball.vy = Math.abs(ball.vy);
    }

    if (ball.y - ball.r > state.height) {
      resetBall();
      setPhase("aim");
      return;
    }

    if (ball.vy > 0) collidePaddle();

    collideBricks(prevX, prevY);
  }

  function movePaddle(delta) {
    if (paddleDirection === 0) return;
    if (state.phase !== "aim" && state.phase !== "playing") return;

    const paddle = state.paddle;
    paddle.x = clamp(
      paddle.x + paddleDirection * state.paddleSpeed * delta,
      PADDLE_EDGE_INSET,
      state.width - paddle.w - PADDLE_EDGE_INSET
    );
    if (state.phase === "aim") syncBallToPaddle();
    dirty = true;
  }

  function collidePaddle() {
    const ball = state.ball;
    const paddle = state.paddle;
    if (!circleHitsRect(ball, paddle)) return;

    ball.y = paddle.y - ball.r;

    const offset = clamp((ball.x - (paddle.x + paddle.w / 2)) / (paddle.w / 2), -1, 1);
    const angle = offset * MAX_BOUNCE_ANGLE;
    ball.vx = Math.sin(angle) * state.ballSpeed;
    ball.vy = -Math.cos(angle) * state.ballSpeed;
  }

  function collideBricks(prevX, prevY) {
    for (const brick of state.bricks) {
      if (!brick.alive) continue;
      if (!circleHitsRect(state.ball, brick)) continue;

      resolveBrickCollision(brick, prevX, prevY);
      brick.alive = false;
      renderer.invalidateBoard();

      if (brick.kind === "friend") handleFriendBrick(brick);
      return;
    }
  }

  function resolveBrickCollision(brick, prevX, prevY) {
    const ball = state.ball;
    const radius = ball.r;
    let bounced = false;

    if (prevX + radius <= brick.x) {
      ball.x = brick.x - radius;
      ball.vx = -Math.abs(ball.vx);
      bounced = true;
    } else if (prevX - radius >= brick.x + brick.w) {
      ball.x = brick.x + brick.w + radius;
      ball.vx = Math.abs(ball.vx);
      bounced = true;
    }

    if (prevY + radius <= brick.y) {
      ball.y = brick.y - radius;
      ball.vy = -Math.abs(ball.vy);
      bounced = true;
    } else if (prevY - radius >= brick.y + brick.h) {
      ball.y = brick.y + brick.h + radius;
      ball.vy = Math.abs(ball.vy);
      bounced = true;
    }

    if (bounced) return;

    // 极端情况下球心已经进入砖块：按最浅的穿透方向弹出
    const overlapLeft = ball.x + radius - brick.x;
    const overlapRight = brick.x + brick.w - (ball.x - radius);
    const overlapTop = ball.y + radius - brick.y;
    const overlapBottom = brick.y + brick.h - (ball.y - radius);
    const penetration = Math.min(overlapLeft, overlapRight, overlapTop, overlapBottom);

    if (penetration === overlapLeft) {
      ball.x = brick.x - radius;
      ball.vx = -Math.abs(ball.vx);
    } else if (penetration === overlapRight) {
      ball.x = brick.x + brick.w + radius;
      ball.vx = Math.abs(ball.vx);
    } else if (penetration === overlapTop) {
      ball.y = brick.y - radius;
      ball.vy = -Math.abs(ball.vy);
    } else {
      ball.y = brick.y + brick.h + radius;
      ball.vy = Math.abs(ball.vy);
    }
  }

  function handleFriendBrick(brick) {
    const index = brick.friendIndex;
    if (index < 0 || state.found.has(index)) return;

    state.found.add(index);
    emitProgress();
    setPhase("friend");

    if (events.onFriendHit) {
      events.onFriendHit(friends[index], index, state.found.size, friends.length);
    }
  }

  function draw() {
    renderer.draw({
      bricks: state.bricks,
      paddle: state.paddle,
      ball: state.ball,
      phase: state.phase,
    });
    dirty = false;
  }
}

function circleHitsRect(circle, rect) {
  const nearestX = clamp(circle.x, rect.x, rect.x + rect.w);
  const nearestY = clamp(circle.y, rect.y, rect.y + rect.h);
  const dx = circle.x - nearestX;
  const dy = circle.y - nearestY;
  return dx * dx + dy * dy <= circle.r * circle.r;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}
