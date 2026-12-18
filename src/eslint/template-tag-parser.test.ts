// Copyright (C) 2026 StageBus Contributors
// SPDX-License-Identifier: MIT

import { describe, expect, it } from 'vitest';
import { parseLitHtmlTemplate } from './template-tag-parser.js';

describe('parseLitHtmlTemplate', () => {
  it('discovers kebab-case custom elements vs built-in tags and lowercases tag names', () => {
    const tags = parseLitHtmlTemplate([
      '<DIV class="wrap"><Sbus-Status-Banner tone="info"></Sbus-Status-Banner><span-x></span-x></DIV>',
    ]);

    expect(tags.map((t) => ({ tagName: t.tagName, isCustomElement: t.isCustomElement }))).toEqual([
      { tagName: 'div', isCustomElement: false },
      { tagName: 'sbus-status-banner', isCustomElement: true },
      { tagName: 'span-x', isCustomElement: true },
    ]);
  });

  it('extracts attr, prop, bool, and event bindings with static values and exact quasi offsets', () => {
    const q0 =
      '<sbus-knob\n  id="gain"\n  label=\'Gain\'\n  tabindex=0\n  disabled\n  alt=""\n  .value=';
    const q1 = '\n  ?readonly=';
    const q2 = '\n  @sbus-change=';
    const q3 = '\n  data-dyn="a ';
    const q4 = ' b"\n></sbus-knob>';

    const tags = parseLitHtmlTemplate([q0, q1, q2, q3, q4]);
    expect(tags).toHaveLength(1);

    const tag = tags[0]!;
    expect(tag.tagName).toBe('sbus-knob');
    expect(tag.quasiIndex).toBe(0);
    expect(tag.offsetInQuasi).toBe(1);

    expect(
      tag.bindings.map((b) => ({
        kind: b.kind,
        name: b.name,
        staticValue: b.staticValue,
        quasiIndex: b.quasiIndex,
        offsetInQuasi: b.offsetInQuasi,
        length: b.length,
      })),
    ).toEqual([
      {
        kind: 'attr',
        name: 'id',
        staticValue: 'gain',
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('id='),
        length: 2,
      },
      {
        kind: 'attr',
        name: 'label',
        staticValue: 'Gain',
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('label='),
        length: 5,
      },
      {
        kind: 'attr',
        name: 'tabindex',
        staticValue: '0',
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('tabindex='),
        length: 8,
      },
      {
        kind: 'attr',
        name: 'disabled',
        staticValue: undefined,
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('disabled'),
        length: 8,
      },
      {
        kind: 'attr',
        name: 'alt',
        staticValue: '',
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('alt='),
        length: 3,
      },
      {
        kind: 'prop',
        name: 'value',
        staticValue: undefined,
        quasiIndex: 0,
        offsetInQuasi: q0.indexOf('.value='),
        length: 6,
      },
      {
        kind: 'bool',
        name: 'readonly',
        staticValue: undefined,
        quasiIndex: 1,
        offsetInQuasi: q1.indexOf('?readonly='),
        length: 9,
      },
      {
        kind: 'event',
        name: 'sbus-change',
        staticValue: undefined,
        quasiIndex: 2,
        offsetInQuasi: q2.indexOf('@sbus-change='),
        length: 12,
      },
      {
        kind: 'attr',
        name: 'data-dyn',
        staticValue: undefined,
        quasiIndex: 3,
        offsetInQuasi: q3.indexOf('data-dyn='),
        length: 8,
      },
    ]);
  });

  it('tracks enclosing parentCustomElement across nested, void, and self-closing tags', () => {
    const tags = parseLitHtmlTemplate([
      `<sbus-modal>
        <input type="text">
        <br />
        <sbus-knob />
        <button slot="footer">Save</button>
        <div><span>Inside div</span></div>
        <sbus-toast></sbus-toast>
      </sbus-modal>
      <button>Outside</button>`,
    ]);

    expect(
      tags.map((t) => ({ tagName: t.tagName, parentCustomElement: t.parentCustomElement })),
    ).toEqual([
      { tagName: 'sbus-modal', parentCustomElement: undefined },
      { tagName: 'input', parentCustomElement: 'sbus-modal' },
      { tagName: 'br', parentCustomElement: 'sbus-modal' },
      { tagName: 'sbus-knob', parentCustomElement: 'sbus-modal' },
      { tagName: 'button', parentCustomElement: 'sbus-modal' },
      { tagName: 'div', parentCustomElement: 'sbus-modal' },
      { tagName: 'span', parentCustomElement: undefined },
      { tagName: 'sbus-toast', parentCustomElement: 'sbus-modal' },
      { tagName: 'button', parentCustomElement: undefined },
    ]);
  });

  it('handles dynamic directive expressions inside opening tags and unquoted expression values', () => {
    const tags = parseLitHtmlTemplate([
      '<div ',
      ' class=',
      ' data-static=ok ',
      ' @click=',
      '></div>',
    ]);

    expect(tags).toHaveLength(1);
    expect(
      tags[0]!.bindings.map((b) => ({
        kind: b.kind,
        name: b.name,
        staticValue: b.staticValue,
      })),
    ).toEqual([
      { kind: 'attr', name: 'class', staticValue: undefined },
      { kind: 'attr', name: 'data-static', staticValue: 'ok' },
      { kind: 'event', name: 'click', staticValue: undefined },
    ]);
  });

  it('skips HTML comments, <style>, and <script> raw bodies and handles edge cases', () => {
    const tags = parseLitHtmlTemplate([
      `<!-- <sbus-commented attr="x"></sbus-commented> -->
      <style>
        .x > .y { content: "<sbus-in-style>"; }
      </style>
      <script>const lt = 1 < 2; const s = "<sbus-in-script>";</script>
      <p title="a > b" data-quote='it "works"'>1 < 2 and <3></p>
      <sbus-outer><span>unclosed</sbus-outer>
      <div>after-outer</div>
      <!-- unterminated comment <sbus-never></sbus-never>`,
    ]);

    expect(tags.map((t) => t.tagName)).toEqual([
      'style',
      'script',
      'p',
      'sbus-outer',
      'span',
      'div',
    ]);
    expect(tags[2]!.bindings).toEqual([
      expect.objectContaining({ kind: 'attr', name: 'title', staticValue: 'a > b' }),
      expect.objectContaining({ kind: 'attr', name: 'data-quote', staticValue: 'it "works"' }),
    ]);
    // Closing </sbus-outer> pops both <span> and <sbus-outer>, so <div> has no parentCustomElement
    expect(tags[5]!.parentCustomElement).toBeUndefined();
  });

  it('returns empty array for empty or tagless templates', () => {
    expect(parseLitHtmlTemplate([])).toEqual([]);
    expect(parseLitHtmlTemplate(['', 'plain text 1 < 2'])).toEqual([]);
  });
});
