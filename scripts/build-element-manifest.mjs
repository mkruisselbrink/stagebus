// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

/**
 * Generates `dist/eslint/sbus-elements.json` containing the extracted schemas
 * of all `<sbus-*>` custom elements and reusable Lit base classes so consuming
 * apps can validate `<sbus-*>` templates without needing `stagebus/src/`.
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildCustomElementsManifest } from '../dist/eslint/custom-element-extractor.js';

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = path.join(rootDir, 'src');
const outFile = path.join(rootDir, 'dist', 'eslint', 'sbus-elements.json');

const manifest = buildCustomElementsManifest([srcDir]);
fs.mkdirSync(path.dirname(outFile), { recursive: true });
fs.writeFileSync(outFile, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8');
console.log(
  `Generated ${path.relative(rootDir, outFile)} (${Object.keys(manifest.elements).length} elements, ${Object.keys(manifest.baseClasses).length} base classes)`,
);
