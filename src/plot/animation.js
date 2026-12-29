/**
 * Frame-rate-safe animation controller for linkages, slider-crank,
 * 2x2 linear transformations, and conformal map morphing.
 */

export function prefersReducedMotion() {
  return (
    typeof window !== 'undefined' &&
    typeof window.matchMedia === 'function' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

export class AnimationLoop {
  constructor(onFrame, { speed = 1, maxDt = 0.05 } = {}) {
    this.onFrame = onFrame;
    this.speed = speed;
    this.maxDt = maxDt;
    this.time = 0;
    this.running = false;
    this._rafId = null;
    this._lastTs = null;
    this._tick = this._tick.bind(this);
  }

  start() {
    if (this.running) return;
    this.running = true;
    this._lastTs = null;
    this._rafId = requestAnimationFrame(this._tick);
  }

  pause() {
    this.running = false;
    if (this._rafId !== null) {
      cancelAnimationFrame(this._rafId);
      this._rafId = null;
    }
    this._lastTs = null;
  }

  toggle() {
    if (this.running) this.pause();
    else this.start();
    return this.running;
  }

  reset() {
    this.time = 0;
    this.onFrame(0, 0);
  }

  setTime(t) {
    this.time = t;
    this.onFrame(this.time, 0);
  }

  setSpeed(speed) {
    this.speed = speed;
  }

  _tick(ts) {
    if (!this.running) return;
    if (this._lastTs === null) {
      this._lastTs = ts;
      this.onFrame(this.time, 0);
    } else {
      const dt = Math.min(this.maxDt, Math.max(0, (ts - this._lastTs) / 1000)) * this.speed;
      this._lastTs = ts;
      this.time += dt;
      this.onFrame(this.time, dt);
    }
    this._rafId = requestAnimationFrame(this._tick);
  }

  destroy() {
    this.pause();
  }
}
