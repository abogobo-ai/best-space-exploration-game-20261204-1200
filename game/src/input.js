// input.js — keyboard and mouse, gathered in one place. The game reads a
// plain controls object each frame (turn, thrust, brake, and the one-shot
// presses), so the screenshot autopilot can fly the same ship by writing
// the same shape — no second set of rules for the camera.

export function makeInput(canvas) {
  const keys = new Set();
  const pressed = new Set();
  const mouse = { x: 0, y: 0, down: false, clicked: false, wx: 0, wy: 0 };
  const onKey = (down) => (event) => {
    const code = event.code;
    if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'Space'].includes(code)) event.preventDefault();
    if (down && !keys.has(code)) pressed.add(code);
    if (down) keys.add(code);
    else keys.delete(code);
  };
  window.addEventListener('keydown', onKey(true));
  window.addEventListener('keyup', onKey(false));
  // A window that loses focus mid-burn must not keep the last key forever.
  window.addEventListener('blur', () => { keys.clear(); pressed.clear(); });
  canvas.addEventListener('mousemove', (event) => {
    const rect = canvas.getBoundingClientRect();
    mouse.x = (event.clientX - rect.left) * (canvas.width / rect.width);
    mouse.y = (event.clientY - rect.top) * (canvas.height / rect.height);
  });
  canvas.addEventListener('mousedown', () => { mouse.down = true; mouse.clicked = true; });
  window.addEventListener('mouseup', () => { mouse.down = false; });
  return {
    mouse,
    /** The held controls for this frame. */
    controls() {
      return {
        turn: (keys.has('KeyA') || keys.has('ArrowLeft') ? -1 : 0) + (keys.has('KeyD') || keys.has('ArrowRight') ? 1 : 0),
        thrust: keys.has('KeyW') || keys.has('ArrowUp'),
        brake: keys.has('KeyS') || keys.has('ArrowDown') || keys.has('ShiftLeft'),
        work: keys.has('KeyE'),
      };
    },
    /** True once for each fresh press of the given code. */
    pressed(code) {
      return pressed.has(code);
    },
    /** True while the given code is held. */
    held(code) {
      return keys.has(code);
    },
    /** Call at the end of the frame: one-shot presses last exactly one frame. */
    endFrame() {
      pressed.clear();
      mouse.clicked = false;
    },
  };
}
