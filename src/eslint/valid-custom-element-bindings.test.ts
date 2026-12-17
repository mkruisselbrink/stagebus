// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { Linter } from 'eslint';
import { describe, expect, it } from 'vitest';
import {
  buildCustomElementsManifest,
  extractElementsFromSource,
  type CustomElementsManifest,
} from './custom-element-extractor.js';
import { validCustomElementBindingsRule } from './valid-custom-element-bindings.js';

const SAMPLE_MANIFEST: CustomElementsManifest = {
  elements: {
    'sbus-status-banner': {
      tagName: 'sbus-status-banner',
      className: 'SbusStatusBanner',
      properties: [
        { name: 'open', attribute: 'open' },
        { name: 'tone', attribute: 'tone' },
        { name: 'message', attribute: 'message' },
      ],
      events: [],
      slots: ['actions'],
      hasDefaultSlot: true,
    },
    'sm-modal': {
      tagName: 'sm-modal',
      className: 'SmModal',
      properties: [
        { name: 'open', attribute: 'open' },
        { name: 'heading', attribute: 'heading' },
        { name: 'store', attribute: false },
      ],
      events: ['sm-close', 'sm-modal-open'],
      slots: ['footer'],
      hasDefaultSlot: true,
    },
  },
  baseClasses: {},
};

function lintSnippet(code: string, options: Record<string, unknown> = {}) {
  const linter = new Linter({ configType: 'flat' });
  return linter.verify(code, [
    {
      languageOptions: { ecmaVersion: 2022, sourceType: 'module' },
      plugins: {
        sbus: {
          rules: {
            'valid-custom-element-bindings': validCustomElementBindingsRule,
          },
        },
      },
      rules: {
        'sbus/valid-custom-element-bindings': ['error', { manifest: SAMPLE_MANIFEST, ...options }],
      },
    },
  ]);
}

describe('sbus/valid-custom-element-bindings', () => {
  it('catches the exact broken <sbus-status-banner> update bar regression', () => {
    const msgs = lintSnippet(`
      const t = html\`
        <sbus-status-banner
          visible
          tone="info"
          badge="UPDATE"
          message="A newer version is ready."
          action-label="Reload"
          @sbus-action=\${() => {}}
        ></sbus-status-banner>
      \`;
    `);
    expect(msgs.map((m) => m.message)).toEqual([
      "Unknown attribute 'visible' on <sbus-status-banner>.",
      "Unknown attribute 'badge' on <sbus-status-banner>.",
      "Unknown attribute 'action-label' on <sbus-status-banner>.",
      "Unknown event '@sbus-action' on <sbus-status-banner> (not dispatched by this element or declared with @fires).",
    ]);
  });

  it('passes valid <sbus-status-banner> with slotted actions and modern native HTML attributes', () => {
    const msgs = lintSnippet(`
      const t = html\`
        <div popover="auto" closedby="any" focusgroup="toolbar" @toggle=\${() => {}}>
          <sbus-status-banner .open=\${true} tone="info" message="Ready" data-testid="banner">
            <button slot="actions" popovertarget="p" @click=\${() => {}}>Reload</button>
          </sbus-status-banner>
        </div>
      \`;
    `);
    expect(msgs).toEqual([]);
  });

  it('flags unknown slot names on direct children of a known custom element', () => {
    const msgs = lintSnippet(`
      const t = html\`
        <sbus-status-banner .open=\${true} message="Ready">
          <button slot="action">Reload</button>
        </sbus-status-banner>
      \`;
    `);
    expect(msgs).toHaveLength(1);
    expect(msgs[0]?.message).toContain("Unknown slot 'action' on <sbus-status-banner>");
  });

  it('flags attribute: false properties bound without a leading dot, and unknown .props/tags', () => {
    const msgs = lintSnippet(`
      const t = html\`
        <sm-modal store=\${s} .nonExistent=\${1} ?open=\${true} @sm-close=\${fn}></sm-modal>
        <sbus-staus-banner></sbus-staus-banner>
      \`;
    `);
    expect(msgs.map((m) => m.message)).toEqual([
      "Property 'store' on <sm-modal> has attribute: false; bind it with '.store=${...}' instead.",
      "Unknown property '.nonExistent' on <sm-modal>.",
      'Unknown custom element <sbus-staus-banner>.',
    ]);
  });

  it('extracts both @property decorator style and static properties style with inheritance and @fires', () => {
    const baseSrc = `
      export class BasePicker extends LitElement {
        @property({ type: String }) label = '';
        @property({ attribute: false }) items = [];
        @state() open = false;
        emitPick() { this.dispatchEvent(new CustomEvent('sbus-pick')); }
      }
    `;
    const childSrc = `
      /**
       * @fires custom-extra
       */
      export class ChildPicker extends BasePicker {
        static override properties = {
          allowEmpty: { type: Boolean, attribute: 'allow-empty' },
          internal: { state: true },
        };
        render() { return html\`<slot name="prefix"></slot><slot></slot>\`; }
      }
      customElements.define('sm-child-picker', ChildPicker);
    `;
    const b = extractElementsFromSource(baseSrc, 'base.ts');
    const c = extractElementsFromSource(childSrc, 'child.ts');
    expect(b.baseClasses).toHaveLength(1);
    expect(c.elements).toHaveLength(1);
    expect(c.elements[0]?.tagName).toBe('sm-child-picker');
    expect(c.elements[0]?.properties).toEqual([{ name: 'allowEmpty', attribute: 'allow-empty' }]);
    expect(c.elements[0]?.events).toEqual(['custom-extra']);
    expect(c.elements[0]?.slots).toEqual(['prefix']);
    expect(c.elements[0]?.hasDefaultSlot).toBe(true);

    // Inheritance resolution via buildCustomElementsManifest
    const merged = buildCustomElementsManifest([], {
      elements: { 'sm-child-picker': c.elements[0]! },
      baseClasses: { BasePicker: b.baseClasses[0]! },
    });
    const resolved = merged.elements['sm-child-picker']!;
    expect(resolved.properties.map((p) => p.name)).toEqual(['label', 'items', 'allowEmpty']);
    expect(resolved.events).toEqual(['custom-extra', 'sbus-pick']);
  });
});
