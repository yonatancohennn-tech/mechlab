/**
 * HiDPI Canvas 2D scientific plotting engine for MechLab.
 * Supports linear & log-X axes (Bode), equal aspect ratio (Mohr, Nyquist,
 * linkages, conformal maps), filled area diagrams (shear/moment), pole-zero
 * markers, vectors, reference circles/lines, interactive cursor crosshair,
 * custom canvas overlays, explicit RTL/LTR text direction handling,
 * responsive mobile sizing (padding-safe), and automatic light/dark syncing.
 */

import {
  niceTicks,
  niceLogTicks,
  linearScale,
  logScale,
  computeBounds,
  equalAspectBounds,
  formatTick,
} from './scale.js';
import { getPlotTheme } from './theme.js';
import { hasHebrew, isolateBidiString } from '../core/bidi.js';

function hexToRgba(color, alpha) {
  if (!color || !color.startsWith('#')) return color;
  let hex = color.slice(1);
  if (hex.length === 3) hex = hex.split('').map((c) => c + c).join('');
  if (hex.length !== 6) return color;
  const r = parseInt(hex.slice(0, 2), 16);
  const g = parseInt(hex.slice(2, 4), 16);
  const b = parseInt(hex.slice(4, 6), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

/**
 * Draw text onto a Canvas 2D context with explicit bidi direction so negative
 * numbers, formulas, brackets, and Hebrew+math titles render identically on an
 * `<html dir="rtl">` page.
 */
function fillBidiText(ctx, rawText, x, y, maxWidth) {
  const str = String(rawText ?? '');
  if (!str) return;
  const prevDir = ctx.direction;
  const isHe = hasHebrew(str);
  ctx.direction = isHe ? 'rtl' : 'ltr';
  const out = isHe ? isolateBidiString(str) : str;
  if (Number.isFinite(maxWidth) && maxWidth > 0) {
    ctx.fillText(out, x, y, maxWidth);
  } else {
    ctx.fillText(out, x, y);
  }
  if (prevDir !== undefined) ctx.direction = prevDir;
}

/**
 * Compute inner content width of `parent` (excluding horizontal padding so the
 * canvas never overflows `.ml-plot-card` and gets clipped in RTL).
 */
function getParentInnerWidth(parent) {
  if (!parent) return 0;
  const cw = parent.clientWidth || 0;
  if (!cw) return 0;
  if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
    const cs = window.getComputedStyle(parent);
    if (cs) {
      const pl = parseFloat(cs.paddingLeft) || 0;
      const pr = parseFloat(cs.paddingRight) || 0;
      const inner = cw - pl - pr;
      if (inner > 0) return inner;
    }
  }
  return cw;
}

export class CanvasPlot2D {
  constructor(canvas, config = {}) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    this.config = config;
    this.hoverPx = null;
    this.scales = null;
    this.plotRect = null;
    this._destroyed = false;

    // Ensure screen readers recognize every plot canvas as an image landmark
    if (canvas && typeof canvas.getAttribute === 'function' && !canvas.getAttribute('role')) {
      canvas.setAttribute('role', 'img');
    }

    this._onPointerMove = this._handlePointerMove.bind(this);
    this._onPointerLeave = this._handlePointerLeave.bind(this);
    this._onThemeChange = () => this.render();

    canvas.addEventListener('pointermove', this._onPointerMove);
    canvas.addEventListener('pointerleave', this._onPointerLeave);
    if (typeof window !== 'undefined') {
      window.addEventListener('mechlab:theme-change', this._onThemeChange);
    }

    if (typeof ResizeObserver !== 'undefined' && canvas.parentElement) {
      this._ro = new ResizeObserver(() => {
        if (!this._destroyed) this.render();
      });
      this._ro.observe(canvas.parentElement);
    }
  }

  setConfig(config) {
    this.config = config;
    this.render();
  }

  _handlePointerMove(e) {
    if (!this.plotRect || !this.scales || this.config.interactive === false) return;
    const rect = this.canvas.getBoundingClientRect();
    const x = e.clientX - rect.left;
    const y = e.clientY - rect.top;
    const { left, right, top, bottom } = this.plotRect;
    if (x >= left && x <= right && y >= top && y <= bottom) {
      this.hoverPx = { x, y };
      if (typeof this.config.onHover === 'function') {
        this.config.onHover({
          x: this.scales.x.invert(x),
          y: this.scales.y.invert(y),
        });
      }
      this.render();
    } else if (this.hoverPx) {
      this.hoverPx = null;
      this.render();
    }
  }

  _handlePointerLeave() {
    if (this.hoverPx) {
      this.hoverPx = null;
      if (typeof this.config.onHover === 'function') this.config.onHover(null);
      this.render();
    }
  }

  render() {
    if (this._destroyed || !this.canvas || !this.ctx) return;
    const cfg = this.config || {};
    const theme = getPlotTheme();
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    const parent = this.canvas.parentElement;
    const availW = getParentInnerWidth(parent);
    const rawWidth = cfg.width
      ? (availW > 0 ? Math.min(cfg.width, availW) : cfg.width)
      : (availW || this.canvas.clientWidth || 560);
    const cssWidth = Math.max(210, Math.floor(rawWidth));
    const isNarrow = cssWidth < 380;
    const cssHeight = Math.max(175, Math.floor(cfg.height || this.canvas.clientHeight || 320));

    this.canvas.width = Math.round(cssWidth * dpr);
    this.canvas.height = Math.round(cssHeight * dpr);
    this.canvas.style.width = `${cssWidth}px`;
    this.canvas.style.height = `${cssHeight}px`;

    const ctx = this.ctx;
    ctx.save();
    ctx.scale(dpr, dpr);
    // Default canvas direction to LTR so numbers/math never inherit RTL reversal
    ctx.direction = 'ltr';

    // Background
    ctx.fillStyle = theme.bg;
    ctx.fillRect(0, 0, cssWidth, cssHeight);

    const hasTitle = Boolean(cfg.title);
    const defaultPad = {
      top: hasTitle ? 34 : 16,
      right: isNarrow ? 12 : 20,
      bottom: cfg.xLabel ? 44 : 30,
      left: cfg.yLabel ? (isNarrow ? 56 : 66) : (isNarrow ? 42 : 48),
    };
    const cfgPad = cfg.padding || {};
    const pad = {
      top: cfgPad.top ?? defaultPad.top,
      right: isNarrow && cfgPad.right ? Math.min(cfgPad.right, 16) : (cfgPad.right ?? defaultPad.right),
      bottom: cfgPad.bottom ?? defaultPad.bottom,
      left: isNarrow && cfgPad.left ? Math.min(cfgPad.left, 56) : (cfgPad.left ?? defaultPad.left),
    };

    const plotW = Math.max(60, cssWidth - pad.left - pad.right);
    const plotH = Math.max(60, cssHeight - pad.top - pad.bottom);
    const rect = { left: pad.left, top: pad.top, width: plotW, height: plotH, right: pad.left + plotW, bottom: pad.top + plotH };
    this.plotRect = rect;

    const logX = cfg.xScale === 'log';
    const series = cfg.series || [];
    const circles = cfg.circles || [];

    let bounds = computeBounds(series, {
      xMin: cfg.xMin ?? null,
      xMax: cfg.xMax ?? null,
      yMin: cfg.yMin ?? null,
      yMax: cfg.yMax ?? null,
      padX: cfg.padX ?? 0.04,
      padY: cfg.padY ?? 0.08,
      includeZeroY: Boolean(cfg.includeZeroY),
      logX,
      circles,
    });

    if (cfg.equalAspect && !logX) {
      bounds = equalAspectBounds(bounds, plotW, plotH);
    }

    const effXTickCount = isNarrow
      ? Math.max(3, Math.min(cfg.xTickCount || 6, Math.floor(plotW / 54)))
      : (cfg.xTickCount || 6);
    const effYTickCount = plotH < 180
      ? Math.max(3, Math.min(cfg.yTickCount || 6, 4))
      : (cfg.yTickCount || 6);

    const xTicksInfo = logX
      ? niceLogTicks(bounds.xMin, bounds.xMax)
      : niceTicks(bounds.xMin, bounds.xMax, effXTickCount);
    const yTicksInfo = niceTicks(bounds.yMin, bounds.yMax, effYTickCount);

    const domXMin = cfg.xMin ?? (cfg.equalAspect ? bounds.xMin : xTicksInfo.min);
    const domXMax = cfg.xMax ?? (cfg.equalAspect ? bounds.xMax : xTicksInfo.max);
    const domYMin = cfg.yMin ?? (cfg.equalAspect ? bounds.yMin : yTicksInfo.min);
    const domYMax = cfg.yMax ?? (cfg.equalAspect ? bounds.yMax : yTicksInfo.max);

    const sx = logX
      ? logScale(domXMin, domXMax, rect.left, rect.right)
      : linearScale(domXMin, domXMax, rect.left, rect.right);
    const sy = linearScale(domYMin, domYMax, rect.bottom, rect.top);
    this.scales = { x: sx, y: sy, bounds: { xMin: domXMin, xMax: domXMax, yMin: domYMin, yMax: domYMax } };

    // Title (clamped to cssWidth - 16 so long titles never clip off mobile edges)
    if (hasTitle) {
      ctx.fillStyle = theme.text;
      ctx.font = `600 ${isNarrow ? 12 : 13}px ${theme.fontSans}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      fillBidiText(ctx, cfg.title, cssWidth * 0.5, 9, cssWidth - 16);
    }

    // Gridlines
    if (cfg.grid !== false) {
      if (logX && xTicksInfo.minor) {
        ctx.strokeStyle = theme.gridMinor;
        ctx.lineWidth = 1;
        ctx.beginPath();
        for (const xv of xTicksInfo.minor) {
          const px = sx(xv);
          if (px > rect.left && px < rect.right) {
            ctx.moveTo(px, rect.top);
            ctx.lineTo(px, rect.bottom);
          }
        }
        ctx.stroke();
      }
      ctx.strokeStyle = theme.grid;
      ctx.lineWidth = 1;
      ctx.beginPath();
      const majorX = logX ? xTicksInfo.major : xTicksInfo.ticks;
      for (const xv of majorX) {
        const px = sx(xv);
        if (px >= rect.left - 0.5 && px <= rect.right + 0.5) {
          ctx.moveTo(px, rect.top);
          ctx.lineTo(px, rect.bottom);
        }
      }
      for (const yv of yTicksInfo.ticks) {
        const py = sy(yv);
        if (py >= rect.top - 0.5 && py <= rect.bottom + 0.5) {
          ctx.moveTo(rect.left, py);
          ctx.lineTo(rect.right, py);
        }
      }
      ctx.stroke();
    }

    // Zero reference axes
    if (cfg.zeroLines !== false) {
      ctx.strokeStyle = theme.zeroLine;
      ctx.lineWidth = 1.25;
      ctx.beginPath();
      if (!logX && domXMin < 0 && domXMax > 0) {
        const x0 = sx(0);
        ctx.moveTo(x0, rect.top);
        ctx.lineTo(x0, rect.bottom);
      }
      if (domYMin < 0 && domYMax > 0) {
        const y0 = sy(0);
        ctx.moveTo(rect.left, y0);
        ctx.lineTo(rect.right, y0);
      }
      ctx.stroke();
    }

    // Clip to plotting frame for data rendering
    ctx.save();
    ctx.beginPath();
    ctx.rect(rect.left, rect.top, rect.width, rect.height);
    ctx.clip();

    // Reference horizontal/vertical lines
    for (const hl of cfg.hLines || []) {
      const py = sy(hl.y);
      ctx.save();
      ctx.strokeStyle = hl.color || theme.textMuted;
      ctx.lineWidth = hl.width || 1.2;
      if (hl.dash) ctx.setLineDash(hl.dash);
      ctx.beginPath();
      ctx.moveTo(rect.left, py);
      ctx.lineTo(rect.right, py);
      ctx.stroke();
      if (hl.label) {
        ctx.fillStyle = hl.color || theme.textMuted;
        ctx.font = `11px ${hasHebrew(hl.label) ? theme.fontSans : theme.fontMono}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'bottom';
        fillBidiText(ctx, hl.label, rect.left + 6, py - 3, rect.width - 12);
      }
      ctx.restore();
    }
    for (const vl of cfg.vLines || []) {
      const px = sx(vl.x);
      ctx.save();
      ctx.strokeStyle = vl.color || theme.textMuted;
      ctx.lineWidth = vl.width || 1.2;
      if (vl.dash) ctx.setLineDash(vl.dash);
      ctx.beginPath();
      ctx.moveTo(px, rect.top);
      ctx.lineTo(px, rect.bottom);
      ctx.stroke();
      if (vl.label) {
        ctx.fillStyle = vl.color || theme.textMuted;
        ctx.font = `11px ${hasHebrew(vl.label) ? theme.fontSans : theme.fontMono}`;
        const alignRight = px > rect.right - 90;
        ctx.textAlign = alignRight ? 'right' : 'left';
        ctx.textBaseline = 'top';
        fillBidiText(ctx, vl.label, alignRight ? px - 4 : px + 4, rect.top + 4, rect.width * 0.6);
      }
      ctx.restore();
    }

    // Reference circles (Mohr's circle, Nyquist unit circle)
    for (const c of circles) {
      const cx = sx(c.cx);
      const cy = sy(c.cy);
      const rx = Math.abs(sx(c.cx + c.r) - cx);
      const ry = Math.abs(sy(c.cy + c.r) - cy);
      ctx.save();
      ctx.strokeStyle = c.color || theme.series[0];
      ctx.lineWidth = c.width || 2;
      if (c.dash) ctx.setLineDash(c.dash);
      ctx.beginPath();
      ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2);
      if (c.fill) {
        ctx.fillStyle = c.fill;
        ctx.fill();
      }
      ctx.stroke();
      ctx.restore();
    }

    // Plot series
    series.forEach((s, idx) => {
      const color = s.color || theme.series[idx % theme.series.length];
      const type = s.type || 'line';

      if (type === 'vectors' && Array.isArray(s.vectors)) {
        this._drawVectors(ctx, s.vectors, sx, sy, color, s.lineWidth || 2);
        return;
      }

      const xs = s.x || (s.points ? s.points.map((p) => p.x) : []);
      const ys = s.y || (s.points ? s.points.map((p) => p.y) : []);
      const n = Math.min(xs.length, ys.length);
      if (n === 0) return;

      if (type === 'area') {
        const yBase = sy(s.baseline ?? 0);
        this._drawArea(ctx, xs, ys, n, sx, sy, yBase, color, s.fillAlpha ?? 0.18);
      }

      if (type === 'line' || type === 'area') {
        ctx.save();
        ctx.strokeStyle = color;
        ctx.lineWidth = s.lineWidth || 2.1;
        ctx.lineJoin = 'round';
        ctx.lineCap = 'round';
        if (s.dash) ctx.setLineDash(s.dash);
        ctx.beginPath();
        let penDown = false;
        for (let i = 0; i < n; i++) {
          const px = sx(xs[i]);
          const py = sy(ys[i]);
          if (!Number.isFinite(px) || !Number.isFinite(py)) {
            penDown = false;
            continue;
          }
          if (!penDown) {
            ctx.moveTo(px, py);
            penDown = true;
          } else {
            ctx.lineTo(px, py);
          }
        }
        ctx.stroke();
        ctx.restore();
      }

      if (type === 'scatter' || type === 'markers' || s.marker) {
        const shape = s.marker || 'circle';
        const r = s.markerSize || 4.5;
        this._drawMarkers(ctx, xs, ys, n, sx, sy, color, shape, r, theme.bg);
      }
    });

    // Annotations (clamped inside plot rect so right/top annotations never clip on mobile)
    for (const ann of cfg.annotations || []) {
      const px = sx(ann.x);
      const py = sy(ann.y);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      ctx.save();
      ctx.fillStyle = ann.color || theme.text;
      ctx.font = `500 11px ${hasHebrew(ann.text) ? theme.fontSans : theme.fontMono}`;
      const maxAnnW = Math.max(40, rect.width - 12);
      const tw = Math.min(ctx.measureText(String(ann.text)).width, maxAnnW);
      let align = ann.align || 'left';
      let dx = ann.dx ?? 6;
      let dy = ann.dy ?? -6;
      let tx = px + dx;
      if (align === 'left' && tx + tw > rect.right - 4) {
        align = 'right';
        tx = Math.min(rect.right - 4, px - Math.abs(dx || 6));
      } else if (align === 'right' && tx - tw < rect.left + 4) {
        align = 'left';
        tx = Math.max(rect.left + 4, px + Math.abs(dx || 6));
      } else if (align === 'center') {
        tx = Math.max(rect.left + tw * 0.5 + 4, Math.min(rect.right - tw * 0.5 - 4, tx));
      }
      const baseline = ann.baseline || 'bottom';
      let ty = py + dy;
      if (baseline === 'bottom' && ty < rect.top + 14) ty = Math.min(rect.bottom - 4, py + Math.abs(dy || 6) + 12);
      else if (baseline === 'top' && ty > rect.bottom - 14) ty = Math.max(rect.top + 4, py - Math.abs(dy || 6) - 12);
      ctx.textAlign = align;
      ctx.textBaseline = baseline;
      fillBidiText(ctx, ann.text, tx, ty, maxAnnW);
      ctx.restore();
    }

    // Custom overlay hook (linkages, conformal morphing, eigen-basis)
    // Runs with ctx.direction = 'ltr' by default so math labels never flip
    if (typeof cfg.customDraw === 'function') {
      ctx.save();
      ctx.direction = 'ltr';
      cfg.customDraw(ctx, { sx, sy, rect, theme, bounds: this.scales.bounds });
      ctx.restore();
    }

    // Hover crosshair inside clipped region
    if (this.hoverPx) {
      ctx.save();
      ctx.strokeStyle = theme.textMuted;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(this.hoverPx.x, rect.top);
      ctx.lineTo(this.hoverPx.x, rect.bottom);
      ctx.moveTo(rect.left, this.hoverPx.y);
      ctx.lineTo(rect.right, this.hoverPx.y);
      ctx.stroke();
      ctx.restore();
    }

    ctx.restore(); // end clip

    // Plot frame border
    ctx.strokeStyle = theme.axis;
    ctx.lineWidth = 1;
    ctx.strokeRect(rect.left, rect.top, rect.width, rect.height);

    // Tick labels (explicitly LTR numeric strings so negative signs never mirror)
    ctx.direction = 'ltr';
    ctx.fillStyle = theme.textMuted;
    ctx.font = `${isNarrow ? 10 : 11}px ${theme.fontMono}`;
    const majorX = logX ? xTicksInfo.major : xTicksInfo.ticks;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    let lastTickRight = -Infinity;
    for (const xv of majorX) {
      const px = sx(xv);
      if (px < rect.left - 2 || px > rect.right + 2) continue;
      ctx.beginPath();
      ctx.moveTo(px, rect.bottom);
      ctx.lineTo(px, rect.bottom + 4);
      ctx.stroke();
      const lbl = formatTick(xv, xTicksInfo.step || 1);
      const halfW = ctx.measureText(lbl).width * 0.5;
      if (px - halfW >= lastTickRight + 4) {
        ctx.fillText(lbl, px, rect.bottom + 7);
        lastTickRight = px + halfW;
      }
    }

    ctx.textAlign = 'right';
    ctx.textBaseline = 'middle';
    const yTickMaxW = cfg.yLabel
      ? Math.max(20, rect.left - (isNarrow ? 28 : 34))
      : Math.max(24, rect.left - 14);
    for (const yv of yTicksInfo.ticks) {
      const py = sy(yv);
      if (py < rect.top - 2 || py > rect.bottom + 2) continue;
      ctx.beginPath();
      ctx.moveTo(rect.left - 4, py);
      ctx.lineTo(rect.left, py);
      ctx.stroke();
      ctx.fillText(formatTick(yv, yTicksInfo.step), rect.left - 7, py, yTickMaxW);
    }

    // Axis titles
    ctx.fillStyle = theme.text;
    ctx.font = `500 ${isNarrow ? 11 : 12}px ${theme.fontSans}`;
    if (cfg.xLabel) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'bottom';
      fillBidiText(ctx, cfg.xLabel, rect.left + rect.width * 0.5, cssHeight - 5, rect.width);
    }
    if (cfg.yLabel) {
      ctx.save();
      ctx.translate(isNarrow ? 6 : 8, rect.top + rect.height * 0.5);
      ctx.rotate(-Math.PI / 2);
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      fillBidiText(ctx, cfg.yLabel, 0, 0, rect.height);
      ctx.restore();
    }

    // Legend (top-right inside plot, clamped so it never overflows plot left edge)
    const legendItems = series
      .map((s, idx) => ({ label: s.label, color: s.color || theme.series[idx % theme.series.length] }))
      .filter((item) => item.label);
    if (legendItems.length > 0 && cfg.legend !== false) {
      this._drawLegend(ctx, legendItems, rect, theme, isNarrow);
    }

    // Hover coordinate badge (explicitly LTR)
    if (this.hoverPx) {
      const hx = sx.invert(this.hoverPx.x);
      const hy = sy.invert(this.hoverPx.y);
      const text = `(${formatTick(hx, xTicksInfo.step || 1)}, ${formatTick(hy, yTicksInfo.step)})`;
      ctx.save();
      ctx.direction = 'ltr';
      ctx.font = `11px ${theme.fontMono}`;
      const tw = ctx.measureText(text).width + 12;
      const bx = Math.min(rect.right - tw - 6, Math.max(rect.left + 6, this.hoverPx.x + 10));
      const by = Math.max(rect.top + 6, this.hoverPx.y - 24);
      ctx.fillStyle = theme.surface;
      ctx.strokeStyle = theme.axis;
      ctx.lineWidth = 1;
      ctx.fillRect(bx, by, tw, 20);
      ctx.strokeRect(bx, by, tw, 20);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(text, bx + 6, by + 10);
      ctx.restore();
    }

    ctx.restore();
  }

  _drawArea(ctx, xs, ys, n, sx, sy, yBase, color, alpha) {
    ctx.save();
    ctx.fillStyle = hexToRgba(color, alpha);
    let segStart = null;
    const flush = (endIdx) => {
      if (segStart === null || endIdx <= segStart) return;
      ctx.beginPath();
      ctx.moveTo(sx(xs[segStart]), yBase);
      for (let i = segStart; i <= endIdx; i++) {
        ctx.lineTo(sx(xs[i]), sy(ys[i]));
      }
      ctx.lineTo(sx(xs[endIdx]), yBase);
      ctx.closePath();
      ctx.fill();
      segStart = null;
    };
    for (let i = 0; i < n; i++) {
      if (Number.isFinite(sx(xs[i])) && Number.isFinite(sy(ys[i]))) {
        if (segStart === null) segStart = i;
      } else if (segStart !== null) {
        flush(i - 1);
      }
    }
    if (segStart !== null) flush(n - 1);
    ctx.restore();
  }

  _drawMarkers(ctx, xs, ys, n, sx, sy, color, shape, r, bgColor) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = 2;
    for (let i = 0; i < n; i++) {
      const px = sx(xs[i]);
      const py = sy(ys[i]);
      if (!Number.isFinite(px) || !Number.isFinite(py)) continue;
      if (shape === 'cross') {
        ctx.beginPath();
        ctx.moveTo(px - r, py - r);
        ctx.lineTo(px + r, py + r);
        ctx.moveTo(px - r, py + r);
        ctx.lineTo(px + r, py - r);
        ctx.stroke();
      } else if (shape === 'ring') {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fillStyle = bgColor;
        ctx.fill();
        ctx.stroke();
      } else if (shape === 'square') {
        ctx.fillRect(px - r, py - r, r * 2, r * 2);
      } else {
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();
  }

  _drawVectors(ctx, vectors, sx, sy, color, width) {
    ctx.save();
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    for (const v of vectors) {
      const x0 = sx(v.x0);
      const y0 = sy(v.y0);
      const x1 = sx(v.x1);
      const y1 = sy(v.y1);
      if (!Number.isFinite(x0) || !Number.isFinite(y0) || !Number.isFinite(x1) || !Number.isFinite(y1)) continue;
      const angle = Math.atan2(y1 - y0, x1 - x0);
      const head = 8;
      ctx.beginPath();
      ctx.moveTo(x0, y0);
      ctx.lineTo(x1, y1);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x1 - head * Math.cos(angle - Math.PI / 6), y1 - head * Math.sin(angle - Math.PI / 6));
      ctx.lineTo(x1 - head * Math.cos(angle + Math.PI / 6), y1 - head * Math.sin(angle + Math.PI / 6));
      ctx.closePath();
      ctx.fill();
    }
    ctx.restore();
  }

  _drawLegend(ctx, items, rect, theme, isNarrow = false) {
    ctx.save();
    ctx.font = `${isNarrow ? 10 : 11}px ${theme.fontSans}`;
    const rowH = isNarrow ? 16 : 18;
    const maxTextW = Math.max(...items.map((it) => ctx.measureText(it.label).width));
    const maxAllowedBoxW = Math.max(80, rect.width - 12);
    const boxW = Math.min(maxTextW + 30, maxAllowedBoxW);
    const boxH = items.length * rowH + 10;
    const x = Math.max(rect.left + 6, rect.right - boxW - 8);
    const y = rect.top + 8;

    ctx.fillStyle = hexToRgba(theme.bg, 0.9);
    ctx.strokeStyle = theme.grid;
    ctx.lineWidth = 1;
    ctx.fillRect(x, y, boxW, boxH);
    ctx.strokeRect(x, y, boxW, boxH);

    const textMaxW = Math.max(40, boxW - 32);
    items.forEach((it, idx) => {
      const cy = y + 5 + rowH * (idx + 0.5);
      ctx.fillStyle = it.color;
      ctx.fillRect(x + 8, cy - 3, 12, 6);
      ctx.fillStyle = theme.text;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      fillBidiText(ctx, it.label, x + 25, cy, textMaxW);
    });
    ctx.restore();
  }

  destroy() {
    this._destroyed = true;
    this.canvas.removeEventListener('pointermove', this._onPointerMove);
    this.canvas.removeEventListener('pointerleave', this._onPointerLeave);
    if (typeof window !== 'undefined') {
      window.removeEventListener('mechlab:theme-change', this._onThemeChange);
    }
    if (this._ro) this._ro.disconnect();
  }
}

export function renderPlot2D(canvas, config) {
  const plot = new CanvasPlot2D(canvas, config);
  plot.render();
  return plot;
}
