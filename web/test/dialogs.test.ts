import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';

// Band dabba nazar na aaye magar jagah le, to page screen se lamba ho jata hai. Phir "Check devices" jaisa button poori screen upar khiska deta tha.
test('band dabba page mein jagah nahi leta', () => {
  const css = readFileSync('src/style.css', 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  const rules = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)].map(([, who, what]) => ({ who: who!.trim(), what: what! }));
  const shown = rules.filter(({ who, what }) => /(^|;)\s*display:\s*(?!none)/.test(what) && who.split(',').some((w) => /^[^\s>+~]*:not\(\[open\]\)$/.test(w.trim())));
  expect(shown.map((r) => r.who)).toEqual([]);
  expect(rules.find((r) => r.who === '.call')!.what).toMatch(/display:\s*none/);
});
