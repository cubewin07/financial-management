// On a phone the two 44px stepper buttons fill a w-28 box and crush the input to nothing.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import esbuild from 'esbuild';
import React from 'react';
import ReactDOMServer from 'react-dom/server';

const resolve = (relative) => fileURLToPath(new URL(relative, import.meta.url));

console.log('--- Running number input width tests ---');

{
  const { outputFiles } = await esbuild.build({
    entryPoints: [resolve('../components/ui/forms/CustomNumberInput.jsx')],
    bundle: true,
    write: false,
    platform: 'node',
    format: 'cjs',
    jsx: 'automatic',
    external: ['react', 'react/jsx-runtime', 'lucide-react'],
  });
  const module = { exports: {} };
  new Function('require', 'module', outputFiles[0].text)(createRequire(import.meta.url), module);

  const html = ReactDOMServer.renderToStaticMarkup(
    React.createElement(module.exports.CustomNumberInput, { prefix: '', value: '3', onChange: () => {} })
  );
  const inputClasses = /<input[^>]*class="([^"]*)"/.exec(html)[1].split(/\s+/);
  assert.ok(inputClasses.includes('min-w-[3.5rem]'), 'the input must keep a readable minimum width');
  assert.equal(inputClasses.includes('min-w-0'), false);
  console.log('✓ the number input cannot shrink below a readable width');
}

for (const file of ['AddSubscriptionModal.jsx', 'SubscriptionDetailModal.jsx']) {
  const source = readFileSync(resolve(`../components/subscriptions/${file}`), 'utf8');
  const reminder = source
    .split('<CustomNumberInput')
    .slice(1)
    .map((chunk) => chunk.slice(0, chunk.indexOf('/>')))
    .find((props) => props.includes('Days before the charge'));
  assert.ok(reminder, `${file} should render the reminder-days input`);
  assert.match(reminder, /showStepper=\{false\}/, `${file} reminder input is too narrow for steppers`);
  console.log(`✓ ${file} hides the steppers on the narrow reminder input`);
}

console.log('All number input width tests passed!');
