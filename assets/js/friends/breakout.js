// 打砖块视图：把游戏状态映射成 HUD、暂停/通关遮罩和好友信息卡。
import { createGame } from "./breakout/game.js";
import { bindBreakoutInput } from "./breakout/input.js";
import { createRenderer } from "./breakout/renderer.js";

const FALLBACK_AVATAR = "/favicon.ico";
const RESIZE_DELAY = 140;

const HINTS = {
  aim: "拖动或使用 ← → 移动横杆，点击画布或按空格发球",
  playing: "击中好友头像方块会暂停游戏并展示信息",
  paused: "游戏已暂停",
  friend: "正在查看好友信息",
  cleared: "所有好友都被你找到了",
};

const OVERLAYS = {
  paused: {
    eyebrow: "PAUSED",
    title: "休息一下",
    copy: "游戏已经暂停，随时可以继续。",
    primary: "继续游戏",
    secondary: "重新开始",
  },
  cleared: {
    eyebrow: "ALL FOUND",
    title: "所有好友都找到啦",
    copy: "这一局的朋友都被你找到了。再玩一次会重新洗牌，头像的位置也会变化。",
    primary: "再玩一次",
  },
};

const TEMPLATE = `
    <div class="friends-breakout__hud">
      <div class="friends-breakout__progress">
        <span class="friends-breakout__progress-label">已发现</span>
        <span class="friends-breakout__progress-count"><strong data-breakout-found>0</strong><span aria-hidden="true">/</span><span data-breakout-total>0</span></span>
        <span class="friends-breakout__progress-track" data-breakout-track role="progressbar" aria-label="已发现的友链" aria-valuemin="0" aria-valuemax="0" aria-valuenow="0"><span class="friends-breakout__progress-fill" data-breakout-progress></span></span>
      </div>
      <div class="friends-breakout__actions" data-breakout-actions hidden>
        <button class="friends-breakout__action" type="button" data-breakout-pause>暂停</button>
        <button class="friends-breakout__action" type="button" data-breakout-restart>重新开始</button>
      </div>
    </div>

    <div class="friends-breakout__stage" data-breakout-stage tabindex="0" role="group" aria-label="打砖块好友游戏" aria-describedby="friends-breakout-hint" aria-keyshortcuts="ArrowLeft ArrowRight A D Space">
      <canvas class="friends-breakout__canvas" data-breakout-canvas aria-hidden="true"></canvas>

      <div class="friends-breakout__overlay" data-breakout-overlay hidden>
        <div class="friends-breakout__overlay-panel">
          <p class="friends-breakout__eyebrow" data-breakout-eyebrow></p>
          <h2 class="friends-breakout__title" data-breakout-title></h2>
          <p class="friends-breakout__copy" data-breakout-copy></p>
          <div class="friends-breakout__overlay-actions">
            <button class="friends-breakout__button friends-breakout__button--accent" type="button" data-breakout-primary></button>
            <button class="friends-breakout__button friends-breakout__button--ghost" type="button" data-breakout-secondary hidden></button>
          </div>
        </div>
      </div>

      <div class="friends-breakout__friend-layer" data-breakout-friend hidden>
        <article class="friends-breakout__friend-card" role="dialog" aria-modal="true" aria-labelledby="friends-breakout-friend-title">
          <p class="friends-breakout__friend-eyebrow">
            <span>发现好友</span>
            <span class="friends-breakout__friend-count" data-breakout-friend-count></span>
          </p>
          <img class="friends-breakout__friend-avatar" data-breakout-friend-avatar alt="" width="72" height="72">
          <h3 class="friends-breakout__friend-name" id="friends-breakout-friend-title" data-breakout-friend-name></h3>
          <p class="friends-breakout__friend-word" id="friends-breakout-friend-word" data-breakout-friend-word></p>
          <p class="friends-breakout__friend-host" data-breakout-friend-host></p>
          <div class="friends-breakout__friend-actions">
            <button class="friends-breakout__button friends-breakout__button--solid" type="button" data-breakout-continue>继续游戏</button>
            <a class="friends-breakout__button friends-breakout__button--ghost" data-breakout-visit target="_blank" rel="noopener">访问网站 <span aria-hidden="true">↗</span></a>
          </div>
        </article>
      </div>
    </div>

    <p class="friends-breakout__hint" id="friends-breakout-hint" data-breakout-hint aria-live="polite"></p>
`;

export function createBreakoutView(container, friends) {
  if (!Array.isArray(friends) || friends.length === 0) {
    throw new Error("breakout: at least one friend is required");
  }

  container.innerHTML = TEMPLATE;

  const {
    stage,
    canvas,
    foundEl,
    totalEl,
    progressEl,
    progressTrack,
    actions,
    pauseButton,
    restartButton,
    hint,
    overlay,
    eyebrow,
    title,
    copy,
    primary,
    secondary,
    friendLayer,
    friendCard,
    friendAvatar,
    friendCount,
    friendName,
    friendWord,
    friendHost,
    continueButton,
    visitLink,
  } = queryElements(container);

  const images = friends.map((friend) => loadAvatar(friend.avatar));

  let active = false;
  let friendOpen = false;
  let resizeTimer = 0;
  let overlayPrimaryAction = null;
  let overlaySecondaryAction = null;
  let avatarToken = 0;
  let game = null;

  const renderer = createRenderer(canvas, { friends, images });
  game = createGame({
    friends,
    renderer,
    events: {
      onPhaseChange: syncPhase,
      onProgress: updateProgress,
      onFriendHit: showFriend,
    },
  });

  const input = bindBreakoutInput({ canvas, stage, game });
  const resizeObserver = new ResizeObserver(onResize);

  totalEl.textContent = String(friends.length);
  updateProgress(0, friends.length);
  syncPhase(game.phase);
  resizeObserver.observe(stage);

  pauseButton.addEventListener("click", togglePause);
  restartButton.addEventListener("click", restartGame);
  primary.addEventListener("click", () => {
    if (overlayPrimaryAction) overlayPrimaryAction();
  });
  secondary.addEventListener("click", () => {
    if (overlaySecondaryAction) overlaySecondaryAction();
  });
  continueButton.addEventListener("click", closeFriend);
  friendLayer.addEventListener("pointerdown", onFriendBackdrop);
  document.addEventListener("keydown", onFriendKeydown);
  document.addEventListener("visibilitychange", onVisibilityChange);
  window.addEventListener("onColorSchemeChange", onColorSchemeChange);

  return {
    activate,
    deactivate,
    destroy,
  };

  function activate() {
    if (active) return;
    active = true;
    syncSize();
    game.activate();
    if (friendOpen) {
      revealFriendCard();
      continueButton.focus({ preventScroll: true });
    }
  }

  function deactivate() {
    if (!active) return;
    active = false;
    game.deactivate();
  }

  function destroy() {
    active = false;
    if (resizeTimer) window.clearTimeout(resizeTimer);
    friendLayer.removeEventListener("pointerdown", onFriendBackdrop);
    document.removeEventListener("keydown", onFriendKeydown);
    document.removeEventListener("visibilitychange", onVisibilityChange);
    window.removeEventListener("onColorSchemeChange", onColorSchemeChange);
    resizeObserver.disconnect();
    input.destroy();
    game.destroy();
  }

  function syncSize() {
    const width = stage.clientWidth;
    const height = stage.clientHeight;
    if (width < 2 || height < 2) return;
    game.resize(width, height);
  }

  function onResize() {
    if (!active) return;
    if (resizeTimer) window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      resizeTimer = 0;
      syncSize();
    }, RESIZE_DELAY);
  }

  function syncPhase(phase) {
    const state = OVERLAYS[phase];

    if (state) {
      eyebrow.textContent = state.eyebrow;
      title.textContent = state.title;
      copy.textContent = state.copy;
      primary.textContent = state.primary;
      secondary.textContent = state.secondary || "";
      secondary.hidden = !state.secondary;

      overlayPrimaryAction = phase === "paused" ? resumeGame : restartGame;
      overlaySecondaryAction = state.secondary ? restartGame : null;

      overlay.hidden = false;
      if (active) primary.focus({ preventScroll: true });
    } else {
      overlayPrimaryAction = null;
      overlaySecondaryAction = null;
      overlay.hidden = true;
    }

    const showActions = phase !== "paused" && phase !== "cleared";
    actions.hidden = !showActions;
    pauseButton.textContent = phase === "paused" ? "继续" : "暂停";
    pauseButton.disabled = phase === "friend";
    restartButton.disabled = phase === "friend";
    stage.tabIndex = phase === "aim" || phase === "playing" ? 0 : -1;
    stage.dataset.phase = phase;

    if (!friendOpen) hint.textContent = HINTS[phase] || HINTS.playing;
  }

  function updateProgress(count, total) {
    foundEl.textContent = String(count);
    totalEl.textContent = String(total);
    progressEl.style.width = total > 0 ? (count / total) * 100 + "%" : "0%";
    progressTrack.setAttribute("aria-valuemax", String(total));
    progressTrack.setAttribute("aria-valuenow", String(count));
  }

  function resumeGame() {
    game.resume();
    focusStage();
  }

  function restartGame() {
    if (friendOpen) hideFriendLayer();
    game.restart();
    focusStage();
  }

  function togglePause() {
    if (game.phase === "paused") resumeGame();
    else game.pause();
  }

  function focusStage() {
    stage.focus({ preventScroll: true });
  }

  function onVisibilityChange() {
    if (document.hidden && active) game.pause();
  }

  function onColorSchemeChange() {
    game.invalidate();
  }

  function showFriend(friend, index, count, total) {
    friendOpen = true;
    friendLayer.hidden = false;

    friendCount.textContent = count + " / " + total;
    friendName.textContent = friend.name;
    friendHost.textContent = friend.host;
    visitLink.href = friend.url;
    visitLink.setAttribute("aria-label", "访问 " + friend.name + " 的网站（新窗口）");

    if (friend.word) {
      friendWord.textContent = friend.word;
      friendWord.hidden = false;
      friendCard.setAttribute("aria-describedby", "friends-breakout-friend-word");
    } else {
      friendWord.textContent = "";
      friendWord.hidden = true;
      friendCard.removeAttribute("aria-describedby");
    }

    setFriendAvatar(friend, index);
    hint.textContent = "发现好友：" + friend.name + "，游戏已暂停";
    revealFriendCard();
    continueButton.focus({ preventScroll: true });
  }

  function closeFriend() {
    if (!friendOpen) return;
    hideFriendLayer();
    game.continueAfterFriend();
    if (game.phase !== "cleared") focusStage();
  }

  function hideFriendLayer() {
    friendOpen = false;
    friendLayer.hidden = true;
    avatarToken += 1;
  }

  function revealFriendCard() {
    const rect = friendCard.getBoundingClientRect();
    const margin = 12;
    if (rect.top < margin || rect.bottom > window.innerHeight - margin) {
      friendCard.scrollIntoView({ block: "nearest" });
    }
  }

  function onFriendBackdrop(event) {
    if (event.target === friendLayer) {
      event.preventDefault();
      closeFriend();
    }
  }

  function onFriendKeydown(event) {
    if (!friendOpen || !active) return;

    if (event.key === "Escape") {
      event.preventDefault();
      closeFriend();
      return;
    }

    if (event.key !== "Tab") return;

    const focusable = Array.from(friendLayer.querySelectorAll("a[href], button:not([disabled])"))
      .filter((element) => !element.hidden);
    if (focusable.length === 0) return;

    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    if (!friendLayer.contains(document.activeElement)) {
      event.preventDefault();
      first.focus();
      return;
    }

    if (event.shiftKey && document.activeElement === first) {
      event.preventDefault();
      last.focus();
    } else if (!event.shiftKey && document.activeElement === last) {
      event.preventDefault();
      first.focus();
    }
  }

  function setFriendAvatar(friend, index) {
    const token = avatarToken + 1;
    avatarToken = token;
    const source = friend.avatar || FALLBACK_AVATAR;

    friendAvatar.onerror = () => {
      if (avatarToken !== token) return;
      if (friendAvatar.src.endsWith(FALLBACK_AVATAR)) return;
      friendAvatar.src = FALLBACK_AVATAR;
    };
    friendAvatar.src = source;

    const image = images[index];
    if (image && image.complete && image.naturalWidth > 0) {
      friendAvatar.src = image.src;
    }
  }

  function loadAvatar(source) {
    const image = new Image();
    let fallbackTried = false;

    image.decoding = "async";
    image.alt = "";
    image.addEventListener("load", () => game && game.invalidate());
    image.addEventListener("error", () => {
      if (fallbackTried) return;
      fallbackTried = true;
      image.src = FALLBACK_AVATAR;
    });
    image.src = source || FALLBACK_AVATAR;

    return image;
  }
}

function queryElements(container) {
  return {
    stage: required(container, "[data-breakout-stage]"),
    canvas: required(container, "[data-breakout-canvas]"),
    foundEl: required(container, "[data-breakout-found]"),
    totalEl: required(container, "[data-breakout-total]"),
    progressEl: required(container, "[data-breakout-progress]"),
    progressTrack: required(container, "[data-breakout-track]"),
    actions: required(container, "[data-breakout-actions]"),
    pauseButton: required(container, "[data-breakout-pause]"),
    restartButton: required(container, "[data-breakout-restart]"),
    hint: required(container, "[data-breakout-hint]"),
    overlay: required(container, "[data-breakout-overlay]"),
    eyebrow: required(container, "[data-breakout-eyebrow]"),
    title: required(container, "[data-breakout-title]"),
    copy: required(container, "[data-breakout-copy]"),
    primary: required(container, "[data-breakout-primary]"),
    secondary: required(container, "[data-breakout-secondary]"),
    friendLayer: required(container, "[data-breakout-friend]"),
    friendCard: required(container, ".friends-breakout__friend-card"),
    friendAvatar: required(container, "[data-breakout-friend-avatar]"),
    friendCount: required(container, "[data-breakout-friend-count]"),
    friendName: required(container, "[data-breakout-friend-name]"),
    friendWord: required(container, "[data-breakout-friend-word]"),
    friendHost: required(container, "[data-breakout-friend-host]"),
    continueButton: required(container, "[data-breakout-continue]"),
    visitLink: required(container, "[data-breakout-visit]"),
  };
}

function required(root, selector) {
  const element = root.querySelector(selector);
  if (!element) throw new Error("breakout: missing element " + selector);
  return element;
}
