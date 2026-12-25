// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  buildCustomElementsManifest,
  collectDefinedTagsFromSource,
  type CustomElementsManifest,
} from './custom-element-extractor.js';

const EXPECTED_SBUS_TAGS = [
  'sbus-chart-panel',
  'sbus-confirm-dialog',
  'sbus-connector-multi-picker',
  'sbus-connector-picker',
  'sbus-dsp-chain-editor',
  'sbus-entity-tree',
  'sbus-help-modal',
  'sbus-interconnect-editor',
  'sbus-knob',
  'sbus-modal',
  'sbus-port-list-editor',
  'sbus-session-conflict-dialog',
  'sbus-signal-multi-picker',
  'sbus-speaker-acoustics-card',
  'sbus-status-banner',
  'sbus-toast',
] as const;

const tempDirs: string[] = [];

function createTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sbus-extractor-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir) fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('custom-element-extractor', () => {
  it('collectDefinedTagsFromSource handles top-level, guarded, function-wrapped, and aliased definitions', () => {
    const source = `
      import { SbusModal as ModalAlias } from '../ui/overlays/sbus-modal.js';
      import { SbusToast } from '../ui/overlays/sbus-toast.js';

      customElements.define('sbus-top', TopLevelEl);

      if (typeof customElements !== 'undefined' && !customElements.get('sbus-modal')) {
        customElements.define('sbus-modal', ModalAlias);
      }

      export function defineSbusToast(): void {
        if (typeof customElements !== 'undefined' && !customElements.get('sbus-toast')) {
          customElements.define('sbus-toast', SbusToast);
        }
      }

      window.customElements.define('SBUS-MIXED', MixedCaseEl);
    `;

    const tags = collectDefinedTagsFromSource(source, 'define-sample.ts');
    expect(tags.get('TopLevelEl')).toBe('sbus-top');
    expect(tags.get('SbusModal')).toBe('sbus-modal');
    expect(tags.get('SbusToast')).toBe('sbus-toast');
    expect(tags.get('MixedCaseEl')).toBe('sbus-mixed');
  });

  it('promotes cross-file guarded define/ classes including zero-prop classes and resolves inheritance', () => {
    const root = createTempDir();
    fs.mkdirSync(path.join(root, 'ui'), { recursive: true });
    fs.mkdirSync(path.join(root, 'define'), { recursive: true });

    fs.writeFileSync(
      path.join(root, 'ui', 'base-widget.ts'),
      `
        export class BaseWidget extends LitElement {
          @property({ type: Boolean }) open = false;
          emitClose() { this.dispatchEvent(new CustomEvent('widget-close')); }
        }
      `,
      'utf8',
    );

    fs.writeFileSync(
      path.join(root, 'ui', 'pure-panel.ts'),
      `
        import { BaseWidget } from './base-widget.js';
        export class PurePanel extends BaseWidget {
          @property({ type: String }) heading = '';
          render() {
            return html\`<slot name="header"></slot><slot></slot>\`;
          }
        }
      `,
      'utf8',
    );

    // Zero-prop, zero-event, non-identifier-extends class that must still be tracked for promotion
    fs.writeFileSync(
      path.join(root, 'ui', 'zero-prop.ts'),
      `
        export class ZeroPropElement {
          render() {
            return html\`<slot name="body"></slot>\`;
          }
        }
      `,
      'utf8',
    );

    fs.writeFileSync(
      path.join(root, 'define', 'x-pure-panel.ts'),
      `
        import { PurePanel as PanelImpl } from '../ui/pure-panel.js';
        export function definePurePanel(): void {
          if (typeof customElements !== 'undefined' && !customElements.get('x-pure-panel')) {
            customElements.define('x-pure-panel', PanelImpl);
          }
        }
        definePurePanel();
      `,
      'utf8',
    );

    fs.writeFileSync(
      path.join(root, 'define', 'x-zero-prop.ts'),
      `
        import { ZeroPropElement } from '../ui/zero-prop.js';
        if (typeof customElements !== 'undefined' && !customElements.get('x-zero-prop')) {
          customElements.define('x-zero-prop', ZeroPropElement);
        }
      `,
      'utf8',
    );

    const manifest = buildCustomElementsManifest([root]);

    const panel = manifest.elements['x-pure-panel'];
    expect(panel).toBeDefined();
    expect(panel?.className).toBe('PurePanel');
    expect(panel?.properties.map((p) => p.name)).toEqual(['open', 'heading']);
    expect(panel?.events).toEqual(['widget-close']);
    expect(panel?.slots).toEqual(['header']);
    expect(panel?.hasDefaultSlot).toBe(true);
    expect(manifest.baseClasses['PurePanel']).toBeUndefined();
    expect(manifest.baseClasses['BaseWidget']).toBeDefined();

    const zero = manifest.elements['x-zero-prop'];
    expect(zero).toBeDefined();
    expect(zero?.className).toBe('ZeroPropElement');
    expect(zero?.properties).toEqual([]);
    expect(zero?.events).toEqual([]);
    expect(zero?.slots).toEqual(['body']);
    expect(manifest.baseClasses['ZeroPropElement']).toBeUndefined();
  });

  it('emits all 16 sbus-* custom element tags in manifest and dist/eslint/sbus-elements.json', () => {
    const manifest = buildCustomElementsManifest([path.resolve('src')]);
    for (const tag of EXPECTED_SBUS_TAGS) {
      expect(manifest.elements[tag], `Missing ${tag} in live manifest`).toBeDefined();
    }
    expect(Object.keys(manifest.elements)).toEqual([...EXPECTED_SBUS_TAGS]);

    const distManifestPath = path.resolve('dist/eslint/sbus-elements.json');
    if (fs.existsSync(distManifestPath)) {
      const distManifest = JSON.parse(
        fs.readFileSync(distManifestPath, 'utf8'),
      ) as CustomElementsManifest;
      for (const tag of EXPECTED_SBUS_TAGS) {
        expect(
          distManifest.elements[tag],
          `Missing ${tag} in dist/eslint/sbus-elements.json`,
        ).toBeDefined();
      }
      expect(Object.keys(distManifest.elements)).toEqual([...EXPECTED_SBUS_TAGS]);
    }
  });
});
