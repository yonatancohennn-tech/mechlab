/**
 * Adapter connecting all 7 engineering practice banks into Exam Mode.
 * Lives in `src/modules/exam/` so `src/core/exam.js` stays strictly pure with
 * zero upward imports into `src/modules/*`.
 */

import { generateBeamProblems } from '../beams/practice.js';
import { generateStressProblems } from '../stress/practice.js';
import { generateKinematicsProblems } from '../kinematics/practice.js';
import { generateControlProblems } from '../control/practice.js';
import { generateComplexProblems } from '../complex/practice.js';
import { generateLinalgProblems } from '../linalg/practice.js';
import { generateBitsProblems } from '../bits/practice.js';

export const MODULE_PRACTICE_BANKS = {
  beams: generateBeamProblems,
  stress: generateStressProblems,
  kinematics: generateKinematicsProblems,
  control: generateControlProblems,
  complex: generateComplexProblems,
  linalg: generateLinalgProblems,
  bits: generateBitsProblems,
};
