/* A canvas and gesture driver shared by the round previews and their single-file exports. */
const DawnRound = (() => {
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const clamp = (x, min = 0, max = 1) => Math.max(min, Math.min(max, x));
  const font = Promise.all([350, 400, 500, 560, 600, 700].map(weight =>
    document.fonts.load(`${weight} 30px Outfit`))).catch(() => {});

  let count = 0;
  function make(draw, hand, options = {}) {
    return (stage, host) => {
      const canvas = document.createElement('canvas');
      canvas.className = 'dawn-round';
      canvas.width = canvas.height = 300;
      canvas.tabIndex = host.interactive() ? 0 : -1;
      const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
      const snapshot = document.createElement('canvas');
      stage.append(canvas);

      const offset = count++ % 24;
      let turn = offset % 2, frame = offset, clock = 0, previous = null, reading = null, down = null;
      let idleAt = 0, fade = 0, signature = null;
      font.then(() => { signature = null; });
      const position = event => {
        const rect = canvas.getBoundingClientRect();
        return [
          (event.clientX - rect.left) / rect.width * 2 - 1,
          (event.clientY - rect.top) / rect.height * 2 - 1,
        ];
      };
      const keepFrame = () => {
        snapshot.width = snapshot.height = canvas.width;
        snapshot.getContext('2d').drawImage(canvas, 0, 0);
        fade = 1;
      };
      const update = value => {
        if (value === undefined) return;
        if (!reading && !options.smooth) keepFrame();
        reading = value;
        idleAt = clock + 2.5;
      };
      const begin = (id, point) => {
        down = { id, t: clock, moved: false, at: point, from: reading };
        update(options.hold ? { p: 0 } : hand(...point, true, reading, clock));
      };
      const end = (id, tapped) => {
        if (down?.id !== id) return;
        if (tapped && !down.moved && options.tap) update(options.tap(down.from, clock));
        if (options.hold && reading && reading.p < 1) reading = null;
        down = null;
        idleAt = clock + 2.5;
      };
      canvas.addEventListener('pointerdown', event => {
        if (!host.interactive() || event.button || down) return;
        event.preventDefault();
        canvas.setPointerCapture(event.pointerId);
        canvas.focus({ preventScroll: true });
        begin(event.pointerId, position(event));
      });
      canvas.addEventListener('pointermove', event => {
        if (down?.id !== event.pointerId) return;
        const point = position(event);
        if (Math.hypot(point[0] - down.at[0], point[1] - down.at[1]) > .03) down.moved = true;
        if (!options.hold) update(hand(...point, false, reading, clock, down));
      });
      canvas.addEventListener('pointerup', event => end(event.pointerId, true));
      canvas.addEventListener('pointercancel', event => end(event.pointerId, false));
      canvas.addEventListener('lostpointercapture', event => end(event.pointerId, false));
      canvas.addEventListener('click', event => {
        if (host.interactive()) event.stopPropagation();
      });
      canvas.addEventListener('keydown', event => {
        if (!host.interactive()) return;
        const activation = event.key === ' ' || event.key === 'Enter';
        const direction = event.key === 'ArrowUp' ? 1 : event.key === 'ArrowDown' ? -1 : 0;
        if (!(activation && (options.tap || options.hold)) && !direction) return;
        event.preventDefault();
        event.stopPropagation();
        if (activation && !event.repeat) {
          if (options.hold && !down) begin('keyboard', [0, 0]);
          else if (options.tap) update(options.tap(reading, clock));
        } else if (direction && !down) {
          update({ ...reading, p: clamp((reading?.p ?? .5) + direction * (options.step || .05)), mask: undefined });
        }
      });
      canvas.addEventListener('keyup', event => {
        if (event.key === ' ' || event.key === 'Enter') end('keyboard', true);
      });
      canvas.addEventListener('blur', () => end('keyboard', false));

      host.tick(t => {
        const interactive = host.interactive();
        const tabIndex = interactive ? 0 : -1;
        if (canvas.tabIndex !== tabIndex) canvas.tabIndex = tabIndex;
        if (!interactive && turn++ % 2) return;
        const dt = previous == null ? 0 : clamp(t - previous, 0, .1);
        previous = t;
        clock += dt;
        if (frame++ % 24 === 0) {
          const width = canvas.getBoundingClientRect().width;
          const px = Math.round(clamp(width * Math.max(1.5, devicePixelRatio || 1), 150, 1300) / 10) * 10;
          if (width && px !== canvas.width) canvas.width = canvas.height = px;
        }
        if (options.hold && down) reading = { p: clamp((clock - down.t) / .84) };
        if (reading && !down && clock > idleAt) {
          if (!options.smooth) keepFrame();
          reading = null;
        }
        const next = still.matches ? `${canvas.width}|${reading?.p}|${reading?.mask}|${fade}` : null;
        if (still.matches && next === signature && frame % 60) return;
        signature = next;
        draw(ctx, still.matches ? 1.1 : t, reading);
        if (fade > 0) {
          ctx.setTransform(1, 0, 0, 1, 0, 0);
          ctx.globalAlpha = fade * fade;
          ctx.drawImage(snapshot, 0, 0, canvas.width, canvas.height);
          ctx.globalAlpha = 1;
          fade = Math.max(0, fade - dt / .3);
        }
      });
      return canvas;
    };
  }
  return { make, clamp, still };
})();
