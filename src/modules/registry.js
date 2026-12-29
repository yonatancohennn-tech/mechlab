/**
 * Central registry of all 8 MechLab study modules (matches BRIEF.md).
 * Individual modules replace `mount` with their dedicated implementation.
 */

import { createModuleStubMount } from './stubs.js';
import { mountBeams } from './beams/index.js';
import { mountStress } from './stress/index.js';
import { mountKinematics } from './kinematics/index.js';
import { mountControl } from './control/index.js';
import { mountComplex } from './complex/index.js';
import { mountLinalg } from './linalg/index.js';
import { mountBits } from './bits/index.js';
import { mountExam } from './exam/index.js';

const MODULE_SPECS = [
  {
    id: 'beams',
    order: 1,
    title: 'קורות וכפיפה',
    shortTitle: 'קורות',
    summary: 'סמכים, עומסים נקודתיים ומפורסים, מומנטים; דיאגרמות ראקציות, גזירה, מומנט, שיפוע ושקיעה.',
    status: 'ready',
    mount: mountBeams,
    topics: [
      'סוגי סמכים (פרק, גלגל, ריתום) וחישוב תגובות בשיווי משקל',
      'עומסים נקודתיים, עומס מפורס אחיד/לינארי ומומנטים מרוכזים',
      'מהלכי כוח גזירה V(x) ומומנט כפיפה M(x) ומציאת נקודות קיצון',
      'שיפוע θ(x) ושקיעה w(x) לפי אוילר-ברנולי (אינטגרציה ופונקציות סינגולריות)',
    ],
    formulas: [
      'dV/dx = -q(x) ,   dM/dx = V(x)',
      'EI · w″(x) = M(x) ,   θ(x) = w′(x)',
    ],
  },
  {
    id: 'stress',
    order: 2,
    title: 'מאמצים, פיתול וקריסה',
    shortTitle: 'מאמצים ומעגל מור',
    summary: 'מעגל מור, מאמצים ראשיים, פון-מיזס וטרסקה, פיתול, העמסה משולבת וקריסת עמודים.',
    status: 'ready',
    mount: mountStress,
    topics: [
      'מעגל מור למאמץ מישורי ומציאת מאמצים ראשיים וזווית ראשית',
      'קריטריוני כניעה: פון-מיזס (von Mises) וטרסקה (Tresca)',
      'פיתול במוטות עגולים ודקי-דופן (τ = Tr/J, φ = TL/GJ)',
      'העמסה משולבת (כפיפה + פיתול + כוח צירי) וקריסת אוילר לעמודים',
    ],
    formulas: [
      'σ₁,₂ = (σₓ + σᵧ)/2 ± √[((σₓ − σᵧ)/2)² + τₓᵧ²]',
      'σ_vM = √(σ₁² − σ₁σ₂ + σ₂²)   |   P_cr = π²EI / (K·L)²',
    ],
  },
  {
    id: 'kinematics',
    order: 3,
    title: 'קינמטיקה ודינמיקה',
    shortTitle: 'קינמטיקה ודינמיקה',
    summary: 'קואורדינטות נורמל–משיק ופולאריות, תנועה בליסטית, אנימציית מנגנון ארבעה מוטות וארכובה–בוכנה.',
    status: 'ready',
    mount: mountKinematics,
    topics: [
      'קינמטיקת חלקיק בקואורדינטות נורמל-משיק (n-t) ופולאריות (r-θ)',
      'תנועה בליסטית עם/בלי התנגדות אוויר',
      'ניתוח מיקום, מהירות ותאוצה של מנגנון ארבעה מוטות (Grashof)',
      'מנגנון ארכובה-בוכנה (Slider-Crank) כולל אנימציה אינטראקטיבית',
    ],
    formulas: [
      'a = (v̇)e_t + (v²/ρ)e_n   |   a = (r̈ − rθ̇²)e_r + (rθ̈ + 2ṙθ̇)e_θ',
      'x_p(θ) = r·cos(θ) + √(l² − r²·sin²(θ))',
    ],
  },
  {
    id: 'control',
    order: 4,
    title: 'מערכות לינאריות ובקרה',
    shortTitle: 'בקרה ומערכות',
    summary: 'פונקציות תמסורת, תגובת מדרגה, בודה, נייקוויסט, מקום גיאומטרי של השורשים, ראות׳ ומגרש PID.',
    status: 'ready',
    mount: mountControl,
    topics: [
      'פונקציות תמסורת, קטבים ואפסים ותגובת מדרגה (Tr, Tp, Ts, Mp)',
      'עקומי בודה (הגבר ב-dB ופאזה) ומרווחי יציבות (GM, PM)',
      'עקום נייקוויסט, קריטריון ראות׳-הורוויץ ומקום גיאומטרי של השורשים',
      'בקר PID אינטראקטיבי בחוג סגור עם השוואת ביצועים',
    ],
    formulas: [
      'T(s) = C(s)G(s) / (1 + C(s)G(s))',
      'C_PID(s) = K_p + K_i/s + K_d·s',
    ],
  },
  {
    id: 'complex',
    order: 5,
    title: 'אנליזה מרוכבת',
    shortTitle: 'אנליזה מרוכבת',
    summary: 'המחשת העתקות קונפורמיות, שאריות, אינטגרלים קוויים במסלול סגור וטורי לורן.',
    status: 'ready',
    mount: mountComplex,
    topics: [
      'העתקות קונפורמיות (w = z², 1/z, e^z, Möbius, Joukowsky) על רשת קואורדינטות',
      'מיון נקודות סינגולריות וחישוב שאריות (Residues)',
      'משפט השארית של קושי ואינטגרלים מסלוליים סגורים',
      'פיתוח טורי לורן באזורי טבעת (Annuli)',
    ],
    formulas: [
      '∮_γ f(z) dz = 2πi · Σ Res(f, z_k)',
      'f(z) = Σ_{n=-∞}^{∞} a_n (z − z₀)^n',
    ],
  },
  {
    id: 'linalg',
    order: 6,
    title: 'אלגברה לינארית',
    shortTitle: 'אלגברה לינארית',
    summary: 'דירוג גאוס צעד-אחר-צעד, ערכים ווקטורים עצמיים, פירוק SVD ואנימציית העתקה 2×2.',
    status: 'ready',
    mount: mountLinalg,
    topics: [
      'דירוג שורות (RREF / Gauss-Jordan) עם תיעוד כל פעולת שורה בעברית',
      'פירוק עצמי (Eigen-decomposition) ולכסון מטריצות',
      'פירוק לערכים סינגולריים (SVD: A = UΣVᵀ)',
      'אנימציית העתקה לינארית 2×2: רשת, מעגל יחידה, ערכים עצמיים ודטרמיננטה',
    ],
    formulas: [
      'A·v = λ·v   |   det(A − λI) = 0',
      'A = U · Σ · Vᵀ',
    ],
  },
  {
    id: 'bits',
    order: 7,
    title: 'אסמבלי וייצוג סיביות',
    shortTitle: 'סיביות ו-IEEE-754',
    summary: 'משלים ל-2, ייצוג נקודה צפה IEEE-754 (32/64 סיביות) והמרות בין בסיסי ספירה.',
    status: 'ready',
    mount: mountBits,
    topics: [
      'ייצוג מספרים שלמים במשלים ל-2 (8/16/32 סיביות), טווח וגלישה (Overflow)',
      'פירוק ובנייה של IEEE-754 (Sign, Exponent, Mantissa, NaN, Subnormals)',
      'המרות מהירות בין בסיס בינארי, אוקטלי, דצימלי והקסדצימלי',
      'פעולות סיביות (AND, OR, XOR, Shifts) ודגלי מעבד',
    ],
    formulas: [
      'x = (-1)^S · (1 + M / 2^23) · 2^(E − 127)   [IEEE-754 single]',
      'Two\'s complement (N bits): -x ≡ (~x + 1) mod 2^N',
    ],
  },
  {
    id: 'exam',
    order: 8,
    title: 'מצב מבחן ודף נוסחאות',
    shortTitle: 'מצב מבחן',
    summary: 'מבחן משולב מתוזמן מכל המודולים, מעקב התקדמות מקומי ב-localStorage ודף נוסחאות להדפסה.',
    status: 'ready',
    mount: mountExam,
    topics: [
      'מבחן מתוזמן מעורב מכל 7 מודולי ההנדסה עם טיימר וניקוד',
      'שמירת היסטוריית ציונים והתקדמות מקומית ב-localStorage',
      'דף נוסחאות מרוכז ומעוצב להדפסה ישירה (A4 print stylesheet)',
    ],
    formulas: [
      'Score = (Correct / Total) × 100%   |   R = 0.45·M_practice + 0.40·M_exam + 0.15·C_coverage',
    ],
  },
];

export const MODULES = MODULE_SPECS.map((spec) => ({
  ...spec,
  mount: spec.mount || createModuleStubMount(spec),
}));

export function getModuleById(id) {
  return MODULES.find((m) => m.id === id) || null;
}
