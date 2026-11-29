// On iPhone, dialogs must clear the home indicator, sit above navigation, and keep their
// popovers inside the part of the screen the keyboard leaves visible.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadHook, mountHook } from './helpers/harness.js';
import { getPopoverPlacement } from '../utils/popoverPosition.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

console.log('--- Running modal layering tests ---');

{
  assert.match(read('index.html'), /name="viewport"[^>]*viewport-fit=cover/);
  console.log('✓ safe-area insets are enabled');
}

{
  // 844px phone with the keyboard covering the bottom 344px.
  const win = { innerWidth: 390, innerHeight: 844, visualViewport: { height: 500, offsetTop: 0 } };
  const field = { top: 400, bottom: 444, left: 20, right: 370 };
  const above = getPopoverPlacement(field, 240, win);
  assert.equal(above.openUpward, true, 'no room above the keyboard, so open upward');
  assert.equal(above.bottom, 844 - 400 + 6);
  assert.ok(above.maxHeight <= 390);

  const panned = getPopoverPlacement(
    { top: 360, bottom: 404 }, 240, { ...win, visualViewport: { height: 500, offsetTop: 300 } }
  );
  assert.equal(panned.openUpward, false);
  assert.ok(panned.top >= 310 && panned.top + panned.maxHeight <= 790, 'stays inside the visible area');

  const noKeyboard = getPopoverPlacement({ top: 100, bottom: 144 }, 240, { innerWidth: 390, innerHeight: 844 });
  assert.equal(noKeyboard.openUpward, false);
  assert.equal(noKeyboard.top, 150);
  assert.equal(noKeyboard.maxHeight, 240);
  console.log('✓ popovers are placed inside the visible viewport');
}

{
  const useBodyScrollLock = await loadHook('hooks/useBodyScrollLock.js');
  globalThis.document = { body: { style: { overflow: 'auto' } } };
  const overflow = () => globalThis.document.body.style.overflow;
  const first = mountHook(({ open }) => useBodyScrollLock(open), { open: true });
  const second = mountHook(() => useBodyScrollLock(), {});
  assert.equal(overflow(), 'hidden');
  first.rerender({ open: false });
  assert.equal(overflow(), 'hidden', 'another dialog is still open');
  second.unmount();
  assert.equal(overflow(), 'auto');
  console.log('✓ the page stays locked until the last dialog closes');
}

{
  const select = read('src/components/ui/forms/CustomSelect.jsx');
  const picker = read('src/components/ui/forms/CustomDatePicker.jsx');
  for (const source of [select, picker]) {
    assert.match(source, /z-\[200\]/, 'popovers sit below the confirmation dialog (220)');
    assert.doesNotMatch(source, /z-\[9999\]/);
  }
  assert.match(picker, /min-h-\[44px\] sm:min-h-\[32px\]/, 'day cells are tappable on a phone');
  for (const file of [
    'src/pages/SavingsGoalsPage.jsx',
    'src/components/subscriptions/AddSubscriptionModal.jsx',
    'src/components/subscriptions/SubscriptionDetailModal.jsx',
    'src/components/breakdown/CategoryLimitsModal.jsx',
  ]) {
    const source = read(file);
    assert.match(source, /<ModalPortal/, `${file} renders its dialogs on document.body`);
    assert.doesNotMatch(source, /fixed inset-0 z-50/, `${file} must sit above navigation`);
    assert.doesNotMatch(source, /max-h-\[90vh\]/, `${file} must use the dynamic viewport height`);
  }
  console.log('✓ dialogs and popovers are layered above navigation');
}

console.log('All modal layering tests passed!');
