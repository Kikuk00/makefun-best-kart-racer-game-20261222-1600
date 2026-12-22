// input-controls.js — keyboard (arrows/WASD + SHIFT gust + SPACE item + X
// drift) and mouse (clickable HUD/menu buttons, hold a screen side to steer).

export function createInput(canvas, callbacks) {
  const input = {
    left: false, right: false, up: false, down: false,
    drift: false, pointerSteer: 0,
    pressed: new Set(),       // edge-triggered actions consumed by main
  };
  const keyMap = {
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    KeyX: 'drift',
  };
  const actionMap = {
    Space: 'item', ShiftLeft: 'gust', ShiftRight: 'gust',
    Enter: 'start', KeyP: 'pause', KeyR: 'restart', KeyM: 'mute', KeyH: 'help',
  };

  window.addEventListener('keydown', (e) => {
    if (keyMap[e.code] || actionMap[e.code]) e.preventDefault();
    if (keyMap[e.code]) input[keyMap[e.code]] = true;
    if (actionMap[e.code] && !e.repeat) input.pressed.add(actionMap[e.code]);
    callbacks.onGesture();
  });
  window.addEventListener('keyup', (e) => {
    if (keyMap[e.code]) input[keyMap[e.code]] = false;
  });
  window.addEventListener('blur', () => {
    input.left = input.right = input.up = input.down = input.drift = false;
    input.pointerSteer = 0;
  });

  function canvasPos(e) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: (e.clientX - rect.left) * (canvas.width / rect.width),
      y: (e.clientY - rect.top) * (canvas.height / rect.height),
    };
  }

  canvas.addEventListener('pointerdown', (e) => {
    callbacks.onGesture();
    const pos = canvasPos(e);
    const hit = callbacks.hitButton(pos.x, pos.y);
    if (hit) { input.pressed.add(hit); return; }
    // Holding the left/right third of the screen steers that way.
    if (pos.x < canvas.width * 0.36) input.pointerSteer = -1;
    else if (pos.x > canvas.width * 0.64) input.pointerSteer = 1;
    else input.pointerSteer = 0;
  });
  const release = () => { input.pointerSteer = 0; };
  canvas.addEventListener('pointerup', release);
  canvas.addEventListener('pointerleave', release);
  canvas.addEventListener('pointercancel', release);

  input.steerAxis = () => {
    let axis = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (axis === 0) axis = input.pointerSteer;
    return axis;
  };
  input.takePressed = (action) => {
    if (!input.pressed.has(action)) return false;
    input.pressed.delete(action);
    return true;
  };
  return input;
}
