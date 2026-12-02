// Tailwind silently emits nothing for classes it cannot parse, so a typo-like class renders as
// "no background" or "no border" with a green build. Compile the real config and prove otherwise.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';
import tailwindcss from 'tailwindcss';
import config from '../../tailwind.config.js';

const srcDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

const sourceFiles = readdirSync(srcDir, { recursive: true })
  .filter((file) => /\.(jsx?|tsx?)$/.test(file) && !file.startsWith('tests'))
  .map((file) => ({ file, text: readFileSync(path.join(srcDir, file), 'utf8') }));

// Utilities that have broken before: opacity modifiers, arbitrary CSS variables / color-mix,
// and border widths.
const isRisky = (token) =>
  /(^|:)(bg|text|border(-[trblxy])?|from|via|to|ring|shadow|fill|stroke)-.+\/(\d+|\[[\d.]+\])$/.test(token) ||
  /(^|:)(bg|text|border|from|via|to)-\[(color:)?(var\(|color-mix\()/.test(token) ||
  /(^|:)border(-[trblxy])?-\d+$/.test(token);

const usages = new Map();
for (const { file, text } of sourceFiles) {
  for (const token of text.split(/[\s"'`{}<>]+/)) {
    if (isRisky(token) && !usages.has(token)) usages.set(token, file);
  }
}

const compile = async (classNames) => {
  const result = await postcss([
    tailwindcss({ ...config, content: [{ raw: classNames.join(' '), extension: 'html' }] }),
  ]).process('@tailwind utilities;', { from: undefined });
  return result.root;
};

const escapeClass = (name) => name.replace(/[^a-zA-Z0-9_-]/g, (char) => `\\${char}`);

console.log('--- Running Tailwind class generation tests ---');

{
  assert.ok(usages.size > 100, 'the scan should find the app’s utility classes');
  const root = await compile([...usages.keys()]);
  const selectors = [];
  root.walkRules((rule) => selectors.push(rule.selector.replace(/\\2c /g, '\\,')));
  const css = selectors.join('\n');

  const missing = [...usages].filter(([name]) => !css.includes(`.${escapeClass(name)}`));
  assert.deepEqual(
    missing.map(([name, file]) => `${name}  (${file})`),
    [],
    'every utility class used in src must generate CSS'
  );
  console.log(`✓ all ${usages.size} colour and border utilities generate CSS`);
}

// color-mix values are ambiguous to Tailwind (colour vs width), so check the emitted property too.
{
  const expectedProp = {
    bg: /^background-color$/,
    text: /^color$/,
    border: /^border(-\w+)?-color$/,
    from: /^--tw-gradient-from$/,
    to: /^--tw-gradient-to$/,
  };
  const mixed = [...usages.keys()].filter((name) => name.includes('color-mix('));
  for (const name of mixed) {
    const [, prefix] = /(?:^|:)(bg|text|border|from|to)-(?:[trblxy]-)?\[/.exec(name);
    const props = [];
    (await compile([name])).walkDecls((decl) => {
      if (decl.value.includes('color-mix(')) props.push(decl.prop);
    });
    assert.ok(
      props.some((prop) => expectedProp[prefix].test(prop)),
      `${name} should set a ${prefix} colour, got [${props.join(', ')}]`
    );
  }
  console.log(`✓ ${mixed.length} color-mix utilities set the intended colour property`);
}

console.log('All Tailwind class generation tests passed!');
