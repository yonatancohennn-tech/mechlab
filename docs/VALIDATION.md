# MechLab Validation Ledger (`docs/VALIDATION.md`)

This document records every numerical formula and algorithm implemented in MechLab, its independent analytic reference case, and the **measured error** produced by running:

```bash
node --test test/*.test.js
node scripts/validate-metrics.mjs
```

> **Policy**: Every numerical solver must be checked against an **independent analytic result** (never against itself), and error values listed here must be produced by running the test/validation suite.

---

## 0. Numeric Core (`src/core`) — Verified

All values below were measured on Node.js with `node scripts/validate-metrics.mjs` and verified in `test/*.test.js`.

| Module / Function | Formula / Algorithm | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/complex.js` `cExp` | $e^{a+ib} = e^a(\cos b + i\sin b)$ | Euler identity $e^{i\pi} + 1 = 0$ | `1.225e-16` | `< 1e-15` |
| `src/core/complex.js` `cDiv` | Smith overflow-safe complex division | $(3+4i)\cdot 10^{200} / ((1+2i)\cdot 10^{200}) = 2.2 - 0.4i$ | `0.000e+0` | `< 1e-14` |
| `src/core/complex.js` `cPow` | Principal $z^w = e^{w\operatorname{Log}(z)}$ | $i^i = e^{-\pi/2} \approx 0.20787957635076193$ | `0.000e+0` | `< 1e-14` |
| `src/core/poly.js` `polyRoots` (deg 2) | Cancellation-safe Citardauq quadratic formula | Small root of $x^2 - 10^8 x + 1 = 0$ ($\approx 10^{-8}$, relative error) | `0.000e+0` | `< 1e-13` |
| `src/core/poly.js` `polyRoots` (deg ≥ 3) | Aberth-Ehrlich simultaneous complex iteration | $z^4 + 1 = 0$ vs $e^{i\pi(2k+1)/4}$ ($k=0,1,2,3$) | `2.483e-16` | `< 1e-12` |
| `src/core/linalg.js` `matDet` | Partial-pivoting LU determinant | Vandermonde $V(1,2,3,4)$: $\prod_{i<j}(x_j-x_i) = 12$ | `0.000e+0` | `< 1e-11` |
| `src/core/linalg.js` `solveLinear` | Partial-pivoting LU forward/back substitution | Ill-conditioned 4×4 Hilbert matrix $H x = b$, exact $x = [1,2,3,4]^T$ | `1.016e-12` | `< 1e-10` |
| `src/core/linalg.js` `qrDecompose` | Householder reflections $A = QR$ | 4×3 full-rank matrix, reconstruction $\|QR - A\|_F$ | `3.689e-15` | `< 1e-13` |
| `src/core/linalg.js` `eigenSymmetric` | Cyclic Jacobi orthogonal eigensolver | Rotated 3D Cauchy stress tensor $Q\,\mathrm{diag}(120,40,-30)\,Q^T$ | `0.000e+0` | `< 1e-11` |
| `src/core/calculus.js` `diffComplex` | Complex-step derivative $\operatorname{Im}(f(x+ih))/h$ | $\frac{d}{dx}e^x\big|_{x=1.2} = e^{1.2}$ | `4.441e-16` | `< 1e-14` |
| `src/core/calculus.js` `integrateGaussLegendre` | Composite 5-point Gauss-Legendre | $\int_0^1 \frac{4}{1+x^2}\,dx = \pi$ (8 panels) | `0.000e+0` | `< 1e-14` |
| `src/core/calculus.js` `integrateAdaptiveSimpson` | Adaptive Simpson quadrature | $\int_0^\pi \sin(x)\,dx = 2$ | `0.000e+0` | `< 1e-12` |
| `src/core/calculus.js` `contourIntegral` | Periodic trapezoid on closed analytic contour | Cauchy integral $\frac{1}{2\pi i}\oint_{|z|=2}\frac{e^z}{z-1}\,dz = e$ (64 panels) | `1.041e-17` | `< 1e-12` |
| `src/core/calculus.js` `brent` | Brent's bracketed root finder | Positive root of $x^2 - 2 = 0$ vs $\sqrt{2}$ | `9.326e-15` | `< 1e-12` |
| `src/core/calculus.js` `rk45Integrate` | Adaptive Dormand-Prince RK4(5) ODE solver | Underdamped 2nd-order step ($\omega_n=3, \zeta=0.25, t\in[0,6]$) vs closed-form | `4.554e-9` | `< 1e-6` |

---

## 1. Beams (`src/core/beams.js`) — Verified

Euler-Bernoulli beam theory ($dV/dx = -q(x)$, $dM/dx = V(x)$, $EI\,w''(x) = M(x)$, $\theta(x) = w'(x)$) solved with exact Macaulay singularity functions and dimensionless $O(1)$ linear boundary-condition assembly (`solveBeam`). All errors below are maximum relative errors measured with `node scripts/validate-metrics.mjs` and verified in `test/beams.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/beams.js` `solveBeam` | Simply supported beam, UDL $q$ | $M_{\max} = \frac{qL^2}{8}$, $w_{\max} = -\frac{5qL^4}{384EI}$ ($L=6\text{ m}, q=12\text{ kN/m}$) | `0.000e+0` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Cantilever (fixed at $0$), tip load $P$ | $w(L) = -\frac{PL^3}{3EI}$, $\theta(L) = -\frac{PL^2}{2EI}$ ($L=4\text{ m}, P=10\text{ kN}$) | `0.000e+0` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Simply supported, asymmetric point load $P$ at $a$ | $w_{\max} = -\frac{Pb(L^2-b^2)^{3/2}}{9\sqrt{3}LEI}$ at $x = \sqrt{(L^2-b^2)/3}$ ($L=10, a=7$) | `7.975e-16` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Simply supported, triangular load $q(x)=q_0 x/L$ | $M_{\max} = \frac{q_0 L^2}{9\sqrt{3}}$ at $\frac{L}{\sqrt{3}}$, $w_{\max}$ at $L\sqrt{1-\sqrt{8/15}}$ | `1.824e-16` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Simply supported, concentrated moment $M_0$ at $a$ | $\Delta M(a) = +M_0$, $w(a) = \frac{M_0 ab(a-b)}{3LEI}$ ($L=8, a=3$) | `0.000e+0` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Overhanging beam (pin $0$, roller $a$, tip load $P$ at $a+c$) | Castigliano tip deflection $w(a+c) = -\frac{Pc^2(a+c)}{3EI}$ ($a=5, c=2$) | `6.195e-16` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Indeterminate propped cantilever (deg 1), UDL $q$ | $R_B = \frac{3qL}{8}$, $M_A = \frac{qL^2}{8}$, $w_{\max}$ at $x=\frac{15-\sqrt{33}}{16}L$ | `2.008e-15` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Indeterminate fixed-fixed beam (deg 2), UDL $q$ | $M_A = \frac{qL^2}{12}$, $w(L/2) = -\frac{qL^4}{384EI}$ ($L=6\text{ m}$) | `3.694e-15` | `< 1e-12` |
| `src/core/beams.js` `solveBeam` | Indeterminate 2-span continuous beam, UDL $q$ | 3-moment theorem $R_B = \frac{10qa}{8}$, $M(a) = -\frac{qa^2}{8}$ ($a=4\text{ m}$) | `4.093e-15` | `< 1e-12` |
| `src/core/beams.js` `sectionProperties`, `maxBendingStress` | I-beam $I$ and flexural stress $\sigma_{\max} = \frac{|M|_{\max} c}{I}$ | $I = \frac{BH^3-(B-t_w)(H-2t_f)^3}{12}$, $M=50\text{ kN}\cdot\text{m}$ | `0.000e+0` | `< 1e-13` |

---

## 2. Stress, Torsion & Buckling (`src/core/stress.js`) — Verified

Plane stress transformation, 2D & 3D Mohr's circle, von Mises & Tresca yield criteria, solid/hollow/thin-walled (Bredt-Batho) & statically indeterminate torsion, 4-point combined shaft loading, and Euler / Johnson / Secant column buckling (`src/core/stress.js`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/stress.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/stress.js` `planeStressAnalysis` | Mohr circle $\sigma_{1,2} = \sigma_{\text{avg}} \pm R$, $\theta_{p1} = \frac{1}{2}\operatorname{atan2}(2\tau_{xy},\sigma_x-\sigma_y)$ | Plane stress $\sigma_x=80, \sigma_y=-40, \tau_{xy}=30$ MPa vs $20 \pm 30\sqrt{5}$, $\frac{1}{2}\arctan(0.5)$ (rel err) | `1.796e-15` | `< 1e-12` |
| `src/core/stress.js` `stressTransform2D` | Cauchy 2D stress transformation $(\sigma_{x'}, \sigma_{y'}, \tau_{x'y'})$ | Independent orthogonal matrix rotation $Q(\theta)^T \boldsymbol{\sigma} Q(\theta)$ at $\theta = 35^\circ$ (max abs err) | `7.105e-15` | `< 1e-12` |
| `src/core/stress.js` `planeStressAnalysis`, `stressTensor3DAnalysis` | 3D Mohr $\tau_{\max,\text{abs}} = (\sigma_I - \sigma_{III})/2$ & 3D Jacobi principals | Equal-sign biaxial $(150, 90, 0)\Rightarrow 75$ MPa; rotated $Q\,\mathrm{diag}(150,40,-60)\,Q^T$ (rel err) | `0.000e+0` | `< 1e-11` |
| `src/core/stress.js` `yieldCriteria` | von Mises $\sigma_{\text{vM}}$ & Tresca $\sigma_{\text{Tr}}$ | Pure shear $\tau = 100$ MPa vs $\sigma_{\text{vM}} = \sqrt{3}\tau$, $\sigma_{\text{Tr}} = 2\tau$ (rel err) | `0.000e+0` | `< 1e-12` |
| `src/core/stress.js` `solveTorsion`, `solveIndeterminateTorsion` | Solid/hollow $\tau = Tr/J, \phi = TL/GJ$, Bredt-Batho $\tau = T/(2tA_m)$, fixed-fixed shaft | $D=50\text{ mm}, T=1500\text{ N}\cdot\text{m}$; thin box $80\times 50\times 4\text{ mm}$; $T_0=1000\text{ N}\cdot\text{m}$ at $a=1, b=3\text{ m}$ (rel err) | `1.490e-16` | `< 1e-12` |
| `src/core/stress.js` `solveCombinedLoading` | Combined circular shaft bending $M$ + torsion $T$ superposition | $D=50\text{ mm}, M=1200, T=1600\text{ N}\cdot\text{m}$ vs $\sigma_{\text{vM}}=\frac{16}{\pi D^3}\sqrt{4M^2+3T^2}$, $\sigma_{\text{Tr}}=\frac{32}{\pi D^3}\sqrt{M^2+T^2}$ (rel err) | `0.000e+0` | `< 1e-12` |
| `src/core/stress.js` `solveColumnBuckling` | Euler $P_{\text{cr}} = \frac{\pi^2 EI_{\min}}{(KL)^2}$, Johnson $C^1$ tangent at $\lambda_c$, Secant formula | $K=1, 2, 0.5$ ($L=3\text{ m}, d=50\text{ mm}$), $\sigma_{\text{cr}}(\lambda_c)=S_y/2$, eccentric $e=5\text{ mm}$ at $P=0.5 P_{\text{cr}}$ (rel err) | `2.384e-16` | `< 1e-12` |

---

## 3. Kinematics & Dynamics (`src/core/kinematics.js`) — Verified

Normal-tangential ($n$-$t$) and polar ($r$-$\theta$) particle kinematics & Newton's 2nd law (including curvature/osculating circle and Coriolis acceleration $2\dot{r}\dot{\theta}$), vacuum / linear-drag / quadratic-drag (RK45) projectile motion, inline & offset slider-crank mechanisms (position, velocity, acceleration & virtual-work dynamics), and planar 4-bar linkages (Grashof classification, Freudenstein loop closure, analytical velocity/acceleration, coupler curves & transmission angles). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/kinematics.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/kinematics.js` `evaluateCurveNT` | Parabolic track $y = kx^2$: $\rho = \frac{(1+(y')^2)^{3/2}}{|y''|}$, $a_t = \dot{v}$, $a_n = v^2/\rho$ | $k=0.1, x=4\text{ m}, v_x=5\text{ m/s}$ vs exact closed-form $\rho, a_t, a_n$ (rel err) | `1.692e-16` | `< 1e-12` |
| `src/core/kinematics.js` `evaluatePolarTrajectory` | Polar coordinates $a_r = \ddot{r} - r\dot{\theta}^2$, $a_\theta = r\ddot{\theta} + 2\dot{r}\dot{\theta}$ | Archimedean spiral $r=0.4+0.35t, \theta=2t+0.15t^2$ at $t=1.5\text{ s}$ (rel err) | `0.000e+0` | `< 1e-12` |
| `src/core/kinematics.js` `solveProjectileVacuum` | Projectile $R = \frac{v_0^2\sin(2\theta)}{g}$, $T = \frac{2v_0\sin\theta}{g}$, $H = \frac{v_0^2\sin^2\theta}{2g}$ | Level launch $v_0=30\text{ m/s}, \theta=35^\circ, g=9.81\text{ m/s}^2$ (rel err) | `2.354e-16` | `< 1e-12` |
| `src/core/kinematics.js` `solveProjectileLinearDrag`, `solveProjectileQuadraticDrag` | Linear drag $y(T)=0$ (Brent) & quadratic drag RK45 1D vertical drop | Exact closed-form $T = \frac{v_t}{g}\operatorname{arccosh}(e^{gy_0/v_t^2})$, $v_f = v_t\sqrt{1-e^{-2gy_0/v_t^2}}$ ($y_0=100\text{ m}, k/m=0.01$) | `1.870e-10` | `< 1e-7` |
| `src/core/kinematics.js` `solveSliderCrank` | Inline slider-crank $x_p(\theta) = r\cos\theta + \sqrt{l^2-r^2\sin^2\theta}$, $\dot{x}_p, \ddot{x}_p$ | TDC/BDC $x=l\pm r, \dot{x}=0, \ddot{x}=\mp r\omega^2(1\pm r/l)$ & quadrature $90^\circ$ ($r=0.2, l=0.6, \omega=10$) | `1.332e-16` | `< 1e-12` |
| `src/core/kinematics.js` `solveFourBar`, `classifyFourBar` | 4-bar Freudenstein loop closure, transmission angle $\mu_{\min}$ & parallelogram benchmark | Full $360^\circ$ closure $\|r_2+r_3-r_1-r_4\|=0$ ($L=10,4,9,7$); parallelogram $\omega_4=\omega_2, \alpha_4=\alpha_2$ | `2.701e-15` | `< 1e-12` |

---

## 4. Linear Systems & Control (`src/core/control.js`) — Verified

Transfer-function algebra, pole/zero & Type-$N$ error-constant analysis, controllable-canonical RK45 time-domain simulation with Brent peak refinement (`simulateStepResponse`, `simulateImpulseResponse`), analytic factored-phase Bode plots & exact algebraic crossover margins (`computeBode`, `computeMargins`), Nyquist stability criterion $Z=N+P$ & modulus margin (`computeNyquist`), Routh-Hurwitz stability arrays (normal, Case 1 $\varepsilon$, Case 2 auxiliary polynomial) with exact parametric gain ranges (`routhHurwitz`, `routhGainRange`), Evans Root Locus (`computeRootLocus`), and closed-loop PID simulation & Ziegler-Nichols tuning (`solvePidClosedLoop`, `zieglerNicholsTune`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/control.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/control.js` `simulateStepResponse` | 2nd-order step overshoot $M_p$ & peak time $t_p$ (general RK45 + Brent on $\dot{y}=0$) | $\omega_n=4, \zeta=0.25$: $M_p = e^{-\pi\zeta/\sqrt{1-\zeta^2}}$, $t_p = \pi/(\omega_n\sqrt{1-\zeta^2})$ (rel err) | `1.294e-10` | `< 1e-7` |
| `src/core/control.js` `tfEvalFreq`, `exactBodePhaseDeg` | Bode gain & continuous unwrapped phase of 1st-order lag $1/(1+\tau s)$ | At $\omega = 1/\tau$ ($\tau=0.5$): $-10\log_{10}(2) \approx -3.0103$ dB, $-45^\circ$ (max abs err) | `4.441e-16` | `< 1e-12` |
| `src/core/control.js` `computeMargins` | Exact algebraic crossovers $\omega_{pc}, \omega_{gc}$, Gain Margin & Phase Margin | Type-1 loop $10/[s(s+1)(s+5)]$: $\omega_{pc}=\sqrt{5}$, $\text{GM}=20\log_{10}(3)\approx 9.5424$ dB, exact PM (rel err) | `0.000e+0` | `< 1e-12` |
| `src/core/control.js` `routhHurwitz`, `routhGainRange` | Routh-Hurwitz stability table (normal, Case 1 $\varepsilon$, Case 2 $A(s)$) & parametric $K$ | $s^3+2s^2+3s+K$: marginal at $K=6, \omega=\sqrt{3}$; Case 1 $s^4+s^3+2s^2+2s+3$: 2 RHP | `0.000e+0` | `< 1e-12` |
| `src/core/control.js` `computeRootLocus` | Evans Root Locus centroid $\sigma_a$, breakaway $s_b$, $j\omega$-crossing & departure angle | $1/[s(s+1)(s+3)]$: $\sigma_a=-\frac{4}{3}, s_b=\frac{-4+\sqrt{7}}{3}, K_{\text{crit}}=12$; $(s+3)/[s(s^2+2s+5)]$: $\theta_{\text{dep}}=\arctan(2)-45^\circ$ | `7.709e-16` | `< 1e-10` |
| `src/core/control.js` `computeNyquist`, `zieglerNicholsTune` | Nyquist $Z=N+P$, modulus margin $\Delta M = \min\|1+L\|$, & Ziegler-Nichols $(K_u, T_u)$ | Stabilized unstable plant $2/(s-1)$: $P=1,N=-1,Z=0, \Delta M=1$; $1/(s+1)^3$: $K_u=8, T_u=2\pi/\sqrt{3}$ | `3.331e-16` | `< 1e-12` |

---

## 5. Complex Analysis (`src/core/complex-analysis.js`) — Verified

Conformal mappings ($z^2, 1/z, e^z, \sin z$, Möbius/Cayley, Joukowsky airfoil $w = z + c^2/z$, $\operatorname{Log} z$) with exact analytic derivatives and 4th-order Cauchy-Riemann verification (`evalConformalMap`, `verifyCauchyRiemann`, `joukowskyAirfoilCurve`), isolated singularity classification & residue computation for poles of order $m$, removable singularities, essential singularities, and arbitrary rational functions (`computeResidueCauchy`, `classifySingularity`, `analyzeRationalSingularities`), closed contour integration across circles/rectangles/upper semicircles/ellipses verified against Cauchy's Residue Theorem and real improper/trigonometric/Jordan integrals (`evaluateContourIntegral`), and multi-annulus Laurent series via periodic Cauchy DFT (`computeLaurentSeries`, `computeAnnuli`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/complex-analysis.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/complex-analysis.js` `joukowskyAirfoilCurve`, `evalConformalMap` | Joukowsky map $w = z + 1/z$ & Möbius Cayley map $w = \frac{z-i}{z+i}$ | Unit circle $|z|=1 \mapsto 2\cos\theta \in [-2,2]$; real axis $\mathbb{R} \mapsto |w|=1$ (max abs err) | `2.483e-16` | `< 1e-13` |
| `src/core/complex-analysis.js` `verifyCauchyRiemann` | 4th-order Cauchy-Riemann $u_x=v_y, u_y=-v_x$ & Jacobian $J=|f'(z)|^2$ | All 7 conformal maps evaluated at $z = 1.1 + 0.7i$ (max residual) | `2.267e-12` | `< 1e-9` |
| `src/core/complex-analysis.js` `computeResidueCauchy`, `analyzeRationalSingularities` | Residue at pole of order $m$, essential singularity & clustered double pole | $\operatorname{Res}(e^z/z^3, 0) = \frac{1}{2}$, $\operatorname{Res}(z^2 e^{1/z}, 0) = \frac{1}{6}$, $\sum\operatorname{Res}\!\left(\frac{z^2+1}{(z-1)^2(z+1)}\right)=1$ | `3.478e-16` | `< 1e-12` |
| `src/core/complex-analysis.js` `evaluateContourIntegral` | Cauchy Residue Theorem $\oint_\gamma f(z)\,dz = 2\pi i\sum W\operatorname{Res}$ | Multi-pole circle ($-\pi i$), trig $\int_0^{2\pi}\frac{d\theta}{5+3\cos\theta}=\frac{\pi}{2}$, Jordan $\int_{-\infty}^\infty\frac{\cos(1.2x)}{x^2+1.5^2}dx$ | `2.220e-15` | `< 1e-11` |
| `src/core/complex-analysis.js` `computeLaurentSeries` | Periodic Cauchy-DFT Laurent coefficients $a_n = \frac{1}{2\pi i}\oint \frac{f(z)}{(z-z_0)^{n+1}}dz$ | All 3 annuli ($|z|<1, 1<|z|<2, |z|>2$) of $\frac{1}{(z-1)(z-2)}$ vs exact geometric coeffs ($n\in[-5,5]$) | `1.421e-14` | `< 1e-11` |

---

## 6. Linear Algebra (`src/core/linalg-module.js`) — Verified

Gaussian elimination (REF & Gauss-Jordan RREF) with step-by-step elementary row operation traces, linear-system classification (unique / infinite parametric / inconsistent) & all Four Fundamental Subspaces (`eliminateMatrix`, `solveEliminationSystem`), general real & complex eigen-decomposition (symmetric Jacobi, exact characteristic polynomial + Faddeev-LeVerrier, Aberth-Ehrlich with derivative-Newton multiple-root polishing, complex null-space eigenspaces & defective matrix detection: `eigenDecompose`, `characteristicPolynomial`), full One-Sided Hestenes-Jacobi SVD ($A = U\Sigma V^T$) avoiding $A^T A$ condition-number squaring, Eckart-Young-Mirsky rank-$k$ approximation & Moore-Penrose pseudoinverse $A^+$ (`computeSVD`, `lowRankApprox`), and 2×2 geometric linear transformation analysis & exact 3-stage proper-rotation SVD animation (`analyzeTransform2x2`, `properSvd2x2`, `interpolateTransform2x2`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/linalg-module.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/linalg-module.js` `solveEliminationSystem` | Gauss-Jordan RREF, parametric solution & $\mathcal{C}(A^T)\perp\mathcal{N}(A)$ | Rank-2 3×4 system: $A(x_p+2.5v_1-1.5v_2)=b$ & exact subspace orthogonality (max abs err) | `0.000e+0` | `< 1e-12` |
| `src/core/linalg-module.js` `eigenDecompose` | Symmetric Jacobi, complex $PDP^{-1}$ & defective detection ($GM < AM$) | 3-DOF modes $\lambda = 2\pm\sqrt{2}, 2$; rotation $\lambda=1\pm 2i$; shear `[[2,1],[0,2]]` ($AM=2, GM=1$) | `1.138e-15` | `< 1e-11` |
| `src/core/linalg-module.js` `computeSVD` | One-Sided Hestenes-Jacobi SVD $A = U\Sigma V^T$ | $Q_1(35^\circ)\mathrm{diag}(5,2)Q_2(-25^\circ)^T$ ($\sigma=5,2$) & 2×3 `[[3,2,2],[2,3,-2]]` ($\sigma=5,3$) | `1.351e-15` | `< 1e-12` |
| `src/core/linalg-module.js` `computeSVD`, `lowRankApprox` | Eckart-Young $\|A-A_k\|_F = \sqrt{\sum_{i>k}\sigma_i^2}$ & Moore-Penrose $A^+$ | 3×2 matrix `[[1,2],[2,1],[1,-1]]`: Penrose axioms $AA^+A=A, A^+AA^+=A^+$ & $\|A-A_1\|_F=\sigma_2$ | `7.850e-16` | `< 1e-12` |
| `src/core/linalg-module.js` `properSvd2x2`, `interpolateTransform2x2` | 3-stage proper-rotation SVD animation $R(\phi)\mathrm{diag}(\sigma_1,\pm\sigma_2)R(-\psi)$ | Exact endpoint $M(3)=A$ across $\det>0$ shear, $\det<0$ reflection-scale & $\det=0$ projection | `5.551e-16` | `< 1e-12` |

---

## 7. Assembly & Bit Representations (`src/core/bits.js`) — Verified

Exact `BigInt` bit-level two's complement integer encoding/decoding (`4/8/16/32`-bit), sign-magnitude & one's complement comparison, `MOVSX`/`MOVZX` bit-width extension, N-bit ripple-carry binary addition/subtraction with x86/ARM CPU status flags (`ZF, SF, CF, OF, PF, AF` and `OF = C_in(MSB) ⊕ C_out(MSB)`), IEEE-754 `binary32` (Single) & `binary64` (Double) exact round-to-nearest ties-to-even encoding/decoding with exact dyadic decimal reconstruction, rounding error, ULP, subnormals & special values, arbitrary base conversions (`2..36`, integers & fractions with exact rational cycle detection), and bitwise ALU logic/shifts/rotates/endianness (`AND, OR, XOR, NOT, SHL, SHR, SAR, ROL, ROR, BSWAP`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/bits.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/bits.js` `encodeIEEE754`, `decodeIEEE754` | IEEE-754 `binary32` & `binary64` $(-1)^S(1+M/2^p)2^{E-\text{Bias}}$ | `-13.625` $\leftrightarrow$ `0xC15A0000` (single) & `0xC02B400000000000` (double) | `0.000e+0` | `= 0` (exact bits) |
| `src/core/bits.js` `encodeIEEE754`, `decodeIEEE754` | IEEE-754 round-to-nearest ties-to-even, exact dyadic decimal & subnormals | `0.1` $\to$ `0x3DCCCCCD` / `0x3FB999999999999A`, ties $1+2^{-24}, 1+3\cdot 2^{-24}$, min subnormal $2^{-149}$ | `0.000e+0` | `= 0` (exact bits) |
| `src/core/bits.js` `encodeTwosComplement`, `addSubTwosComplement` | Two's complement $-b_{N-1}2^{N-1}+\sum b_i 2^i$ & hardware overflow $OF = C_{\text{in}}\oplus C_{\text{out}}$ | 8-bit `-128` $\leftrightarrow$ `0b10000000`, `-1` $\leftrightarrow$ `0b11111111`; exhaustive 512× 4-bit ADD/SUB flag check | `0.000e+0` | `= 0` (0 mismatches) |
| `src/core/bits.js` `convertBase`, `parseBaseNumber` | Positional expansion $\sum d_k b^k$, repeated div/mul & exact cycle detection | `CAFE`$_{16}=51966_{10}$, `13.625`$_{10}=1101.101_2=\text{D.A}_{16}$, `0.1`$_{10}=0.0\overline{0011}_2$ | `0.000e+0` | `= 0` (exact match) |
| `src/core/bits.js` `evalBitwiseOp` | Bitwise ALU, logical vs arithmetic right shift (`SHR` vs `SAR`), `ROL`/`ROR`, `BSWAP` | `SAR(-32, 2) = -8` (`0xF8`), `SHR(0xE0, 2) = 56` (`0x38`), `ROR(ROL(0xDEADBEEF,13),13)`, `BSWAP(0x12345678)` | `0.000e+0` | `= 0` (exact match) |

---

## 8. Exam Mode, Progress Analytics & Printable Formula Sheet (`src/core/exam.js`) — Verified

Deterministic stratified exam composition across all 7 engineering practice banks (`composeExam`, `allocateStratifiedCounts`, `deriveModuleSeed`), strict numeric combined-tolerance grading ($|x - x^*| \le \varepsilon_{\text{abs}} + \varepsilon_{\text{rel}}\max(|x|,|x^*|)$) & multiple-choice scoring (`gradeAnswer`, `gradeExam`, `parseNumericResponse`), countdown timer state machine (`computeTimerState`, `formatCountdown`), offline progress & mastery statistics including Ordinary Least Squares (OLS) linear trend regression and composite Readiness Index $R = 0.45 M_{\text{practice}} + 0.40 M_{\text{exam}} + 0.15 C_{\text{coverage}}$ (`linearRegressionOLS`, `computeProgressAnalytics`), JSON backup validation/merging (`serializeProgressSnapshot`, `parseProgressSnapshot`, `mergeProgressSnapshots`), and complete 7-module printable A4 formula sheet catalog (`FORMULA_SHEET_SECTIONS`, `filterFormulaSheet`). All errors below were measured with `node scripts/validate-metrics.mjs` and verified in `test/exam.test.js`.

| Function | Formula / Case | Independent Analytic Reference Case | Measured Error | Tolerance Gate |
|---|---|---|---|---|
| `src/core/exam.js` `composeExam`, `gradeAnswer`, `gradeExam` | Stratified 14-Q composition (2/mod), deterministic key grading & tolerance bound $x_{\max} = \frac{x^*+\varepsilon_{\text{abs}}}{1-\varepsilon_{\text{rel}}}$ | Fixed seed `2026` 14-Q exam checked vs true key (`100%`) & boundary $x^*=100, \varepsilon_{\text{abs}}=0.5, \varepsilon_{\text{rel}}=2\% \Rightarrow x_{\max}=\frac{100.5}{0.98}$ | `0.000e+0` | `< 1e-12` |
| `src/core/exam.js` `linearRegressionOLS`, `computeProgressAnalytics` | Descriptive stats ($\mu, \text{median}, \sigma_{\text{pop}}, s$), OLS slope $m = \frac{\sum(t_i-\bar{t})(y_i-\bar{y})}{\sum(t_i-\bar{t})^2}$, $R^2$ & Readiness $R$ | Linear scores $[50, 57.5, 65, 72.5, 80] \Rightarrow m=7.5, b=42.5, R=61.35714\ldots$; noisy $(1,2),(2,3),(3,5),(4,4) \Rightarrow m=0.8, R^2=0.64$ | `0.000e+0` | `< 1e-12` |
| `src/core/exam.js` `FORMULA_SHEET_SECTIONS`, `filterFormulaSheet` | 7-module offline A4 printable formula sheet coverage & Hebrew/English search filtering | Exact 7/7 curriculum module coverage (`beams`..`bits`) with $\ge 3$ formula blocks & sign conventions each | `0.000e+0` | `= 0` (exact match) |
