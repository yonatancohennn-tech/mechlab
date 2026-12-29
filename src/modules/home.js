/**
 * Home dashboard + live interactive numeric-core & plotting verification sandbox.
 */

import { rk45Integrate } from '../core/calculus.js';
import { formatNum } from '../core/math.js';
import { CanvasPlot2D } from '../plot/canvas2d.js';
import { createSvg, svgEl, drawFixedSupport, drawArrow } from '../plot/svg.js';
import { h, mathBlock, kpiCard, bidiNodes } from '../ui/dom.js';
import { createSliderField } from '../ui/components.js';

/**
 * Exact closed-form unit-step response of y'' + 2*zeta*wn*y' + wn^2*y = wn^2, y(0)=y'(0)=0.
 */
function exactSecondOrderStep(t, wn, zeta) {
  if (zeta < 1 - 1e-6) {
    const wd = wn * Math.sqrt(1 - zeta * zeta);
    const phi = Math.atan2(Math.sqrt(1 - zeta * zeta), zeta);
    return 1 - (Math.exp(-zeta * wn * t) / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t + phi);
  }
  if (Math.abs(zeta - 1) <= 1e-6) {
    return 1 - Math.exp(-wn * t) * (1 + wn * t);
  }
  const s = Math.sqrt(zeta * zeta - 1);
  const r1 = wn * (zeta - s);
  const r2 = wn * (zeta + s);
  return 1 - (r2 * Math.exp(-r1 * t) - r1 * Math.exp(-r2 * t)) / (r2 - r1);
}

function buildCantileverPreviewSvg() {
  const svg = createSvg(420, 120, { 'aria-label': 'תרשים סכמטי של קורה זיזית עמוסה בכוח נקודתי בקצה' });
  svg.appendChild(drawFixedSupport(52, 62, 54, 'left'));
  // Beam body
  svg.appendChild(
    svgEl('rect', {
      x: 52,
      y: 56,
      width: 280,
      height: 12,
      rx: 2,
      fill: 'var(--accent-soft)',
      stroke: 'var(--accent)',
      'stroke-width': 2,
    })
  );
  // Point load arrow at tip
  svg.appendChild(drawArrow(332, 16, 332, 54, { color: 'var(--series-2)', label: 'P' }));
  // Length dimension
  svg.appendChild(svgEl('line', { x1: 52, y1: 96, x2: 332, y2: 96, stroke: 'var(--plot-axis)', 'stroke-width': 1.2 }));
  svg.appendChild(
    svgEl(
      'text',
      {
        x: 192,
        y: 112,
        fill: 'var(--text-secondary)',
        'font-size': 12,
        'text-anchor': 'middle',
      },
      ['אורך הקורה L']
    )
  );
  return svg;
}

export function mountHome(container, { modules, storage }) {
  const state = storage.getState();
  let wn = 3.0;
  let zeta = 0.25;

  // Header hero
  const hero = h('section', { className: 'ml-card', style: { marginBottom: '1.5rem' } }, [
    h('div', { className: 'ml-card-header' }, [
      h('div', {}, [
        h('h1', { style: { marginBottom: '0.25rem' } }, [
          h('span', { className: 'ltr', dir: 'ltr' }, 'MechLab'),
          ' — מעבדת לימוד אינטראקטיבית להנדסת מכונות',
        ]),
        h(
          'p',
          { style: { marginBottom: 0 } },
          bidiNodes('סביבת לימוד לא-מקוונת (Offline) הכוללת תיאוריה וגזירות, פותרים אינטראקטיביים עם גרפים מדעיים, פתרונות צעד-אחר-צעד בעברית ותרגול עם בדיקה אוטומטית.')
        ),
      ]),
      h('span', { className: 'ml-badge ml-badge-accent' }, [
        'פועל ללא אינטרנט • ',
        h('span', { className: 'ltr', dir: 'ltr' }, 'file://'),
      ]),
    ]),
    mathBlock('EI · w″″(x) = q(x)   |   σ₁,₂ = (σₓ+σᵧ)/2 ± √[((σₓ−σᵧ)/2)² + τₓᵧ²]   |   G(s) = ωₙ² / (s² + 2ζωₙs + ωₙ²)'),
  ]);

  // Module directory grid
  const cardsGrid = h('div', { className: 'ml-grid-auto', style: { marginBottom: '1.5rem' } });
  for (const mod of modules) {
    const prog = state.progress[mod.id] || { solved: 0, total: 10 };
    const statusLabel = mod.status === 'ready' ? 'זמין' : 'שלד מוכן';
    const statusClass = mod.status === 'ready' ? 'ml-badge-success' : 'ml-badge-warning';
    cardsGrid.appendChild(
      h('a', { href: `#/${mod.id}`, className: 'ml-module-card' }, [
        h('div', { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' } }, [
          h('span', { className: 'ml-badge ml-badge-accent ltr', dir: 'ltr' }, `0${mod.order}`),
          h('span', { className: `ml-badge ${statusClass}` }, statusLabel),
        ]),
        h('h3', { style: { marginBottom: '0.15rem' } }, bidiNodes(mod.title)),
        h('p', { style: { fontSize: 'var(--text-sm)', marginBottom: '0.4rem' } }, bidiNodes(mod.summary)),
        h('div', { style: { marginTop: 'auto', fontSize: 'var(--text-xs)', color: 'var(--text-muted)' } }, [
          'התקדמות תרגול: ',
          h('span', { className: 'num', dir: 'ltr' }, `${prog.solved}/${prog.total}`),
        ]),
      ])
    );
  }

  // Interactive demo sandbox (second-order step response + cantilever SVG)
  const canvas = h('canvas', {
    className: 'ml-plot-canvas',
    role: 'img',
    height: 280,
    'aria-label': 'גרף תגובת מדרגה למערכת מסדר שני — השוואת פתרון נומרי ואנליטי',
  });
  const kpiWrap = h('div', { className: 'ml-kpi-grid' });
  const plot = new CanvasPlot2D(canvas, {});

  function updateSandbox() {
    const tEnd = 8;
    const ode = (_t, y) => [y[1], wn * wn * (1 - y[0]) - 2 * zeta * wn * y[1]];
    const sol = rk45Integrate(ode, [0, 0], 0, tEnd, { absTol: 1e-8, relTol: 1e-7 });
    const exactYs = sol.t.map((ti) => exactSecondOrderStep(ti, wn, zeta));
    const numYs = sol.y.map((st) => st[0]);
    let maxErr = 0;
    for (let i = 0; i < sol.t.length; i++) {
      maxErr = Math.max(maxErr, Math.abs(numYs[i] - exactYs[i]));
    }
    const overshoot = zeta < 1 ? 100 * Math.exp((-Math.PI * zeta) / Math.sqrt(1 - zeta * zeta)) : 0;

    kpiWrap.replaceChildren(
      kpiCard('תדירות טבעית ωₙ', formatNum(wn), 'rad/s'),
      kpiCard('יחס ריסון ζ', formatNum(zeta)),
      kpiCard('חריגת יתר (Overshoot)', formatNum(overshoot), '%'),
      kpiCard('שגיאת RK45 מול אנליטי', formatNum(maxErr, { sigFigs: 3 }))
    );

    plot.setConfig({
      title: 'הדגמה חיה: תגובת מדרגה מסדר שני (אנליטי מול RK45)',
      xLabel: 't [s]',
      yLabel: 'y(t)',
      height: 280,
      includeZeroY: true,
      hLines: [{ y: 1, dash: [5, 5], label: 'מצב מתמיד y = 1' }],
      series: [
        { label: 'פתרון אנליטי', x: sol.t, y: exactYs, type: 'line', lineWidth: 2.2 },
        { label: 'נומרי RK45', x: sol.t, y: numYs, type: 'scatter', marker: 'ring', markerSize: 3.5 },
      ],
    });
  }

  const wnSlider = createSliderField({
    id: 'home-wn',
    label: 'תדירות טבעית (ωₙ)',
    min: 0.5,
    max: 10,
    step: 0.25,
    value: wn,
    unit: 'rad/s',
    onChange: (v) => {
      wn = v;
      updateSandbox();
    },
  });

  const zetaSlider = createSliderField({
    id: 'home-zeta',
    label: 'יחס ריסון (ζ)',
    min: 0.05,
    max: 1.8,
    step: 0.05,
    value: zeta,
    onChange: (v) => {
      zeta = v;
      updateSandbox();
    },
  });

  const sandbox = h('section', { className: 'ml-card' }, [
    h('div', { className: 'ml-card-header' }, [
      h('h2', { style: { marginBottom: 0 } }, 'הדגמה אינטראקטיבית חיה — תגובת מערכת מסדר שני'),
      h('span', { className: 'ml-badge ml-badge-success' }, 'פועל אופליין'),
    ]),
    kpiWrap,
    h('div', { className: 'ml-solver-layout' }, [
      h('div', {}, [
        wnSlider.element,
        zetaSlider.element,
        h('div', { className: 'ml-plot-card', style: { marginTop: '1rem' } }, [buildCantileverPreviewSvg()]),
      ]),
      h('div', { className: 'ml-plot-card' }, [canvas]),
    ]),
  ]);

  container.appendChild(hero);
  container.appendChild(h('h2', {}, 'מודולי הלימוד (8 נושאי ליבה)'));
  container.appendChild(cardsGrid);
  container.appendChild(sandbox);

  updateSandbox();

  return () => {
    plot.destroy();
  };
}
