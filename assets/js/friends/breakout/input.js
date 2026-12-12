// 输入映射：鼠标悬停、按住拖动、触屏拖动与键盘都能控制挡板。
export function bindBreakoutInput({ canvas, stage, game }) {
  let dragging = false;
  let pointerId = null;
  const pressed = new Set();

  canvas.addEventListener("pointerdown", onPointerDown);
  canvas.addEventListener("pointermove", onPointerMove);
  canvas.addEventListener("pointerup", onPointerUp);
  canvas.addEventListener("pointercancel", onPointerUp);
  canvas.addEventListener("lostpointercapture", onLostPointerCapture);
  stage.addEventListener("keydown", onKeyDown);
  stage.addEventListener("keyup", onKeyUp);
  stage.addEventListener("blur", clearKeys);

  return { destroy };

  function destroy() {
    canvas.removeEventListener("pointerdown", onPointerDown);
    canvas.removeEventListener("pointermove", onPointerMove);
    canvas.removeEventListener("pointerup", onPointerUp);
    canvas.removeEventListener("pointercancel", onPointerUp);
    canvas.removeEventListener("lostpointercapture", onLostPointerCapture);
    stage.removeEventListener("keydown", onKeyDown);
    stage.removeEventListener("keyup", onKeyUp);
    stage.removeEventListener("blur", clearKeys);
  }

  function onPointerDown(event) {
    if (event.pointerType === "mouse" && event.button !== 0) return;

    stage.focus({ preventScroll: true });
    dragging = true;
    pointerId = event.pointerId;

    if (canvas.setPointerCapture) {
      try {
        canvas.setPointerCapture(event.pointerId);
      } catch (error) {
        // 某些浏览器在指针已释放时会抛错，忽略即可
      }
    }

    pointerToPaddle(event);
    game.launch();
    event.preventDefault();
  }

  function onPointerMove(event) {
    if (event.pointerType === "touch" && !dragging) return;
    if (!dragging && event.pointerType === "pen") return;
    pointerToPaddle(event);
  }

  function onPointerUp(event) {
    if (pointerId !== null && event.pointerId !== pointerId) return;
    if (canvas.releasePointerCapture) {
      try {
        canvas.releasePointerCapture(event.pointerId);
      } catch (error) {
        // 指针已经被系统释放
      }
    }
    clearPointer();
  }

  function onLostPointerCapture() {
    clearPointer();
  }

  function clearPointer() {
    dragging = false;
    pointerId = null;
  }

  function pointerToPaddle(event) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width < 1) return;
    const x = ((event.clientX - rect.left) / rect.width) * game.width;
    game.setPaddleCenter(x);
  }

  function onKeyDown(event) {
    if (event.target !== stage) return;

    const key = event.key.toLowerCase();

    if (key === "arrowleft" || key === "a") {
      pressed.add("left");
      updateDirection();
      event.preventDefault();
      return;
    }

    if (key === "arrowright" || key === "d") {
      pressed.add("right");
      updateDirection();
      event.preventDefault();
      return;
    }

    if (key === " " || key === "spacebar") {
      if (!event.repeat) game.launch();
      event.preventDefault();
      return;
    }

    if (key === "p") {
      if (event.repeat) {
        event.preventDefault();
        return;
      }
      if (game.phase === "playing" || game.phase === "aim") game.pause();
      else if (game.phase === "paused") game.resume();
      event.preventDefault();
    }
  }

  function onKeyUp(event) {
    if (event.target !== stage) return;

    const key = event.key.toLowerCase();
    if (key === "arrowleft" || key === "a") pressed.delete("left");
    if (key === "arrowright" || key === "d") pressed.delete("right");
    updateDirection();
  }

  function updateDirection() {
    const direction = (pressed.has("right") ? 1 : 0) - (pressed.has("left") ? 1 : 0);
    game.setPaddleDirection(direction);
  }

  function clearKeys() {
    pressed.clear();
    game.setPaddleDirection(0);
  }
}
