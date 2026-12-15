// Accessibility & UI hygiene: contrast, noValidate on custom forms, recovery hash cleanup,
// focus management in ReceiptReviewDrawer & Topbar, consolidated StateComponents, and file input alerts.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { renderPage } from './helpers/harness.js';

const read = (path) => readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

console.log('--- Running accessibility & UI hygiene tests ---');

{
  const html = await renderPage('components/dashboard/SubscriptionWidget.jsx', {
    subscriptions: [
      { id: 1, label: 'iCloud+', amount: 4.99, frequency: 'monthly', start_date: '2026-10-01', active: true },
    ],
  });
  assert.doesNotMatch(html, /text-white[^>]*>IC</, 'widget initials must not use white text on pastel badges');
  assert.match(html, /text-slate-950[^>]*>IC</, 'widget initials use dark slate-950 text for contrast');

  const css = read('src/styles/design-tokens.css');
  const hex = css.match(/--outline:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(hex, '--outline hex token exists');
  const lum = (h) => {
    const ch = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255)
      .map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
    return 0.2126 * ch[0] + 0.7152 * ch[1] + 0.0722 * ch[2];
  };
  const surface = css.match(/--surface-container-highest:\s*(#[0-9a-fA-F]{6})/)?.[1];
  assert.ok(surface, '--surface-container-highest hex token exists');
  const ratio = (lum(hex) + 0.05) / (lum(surface) + 0.05);
  assert.ok(ratio >= 4.5, `--outline (${hex}) must have >= 4.5:1 contrast on --surface-container-highest (got ${ratio.toFixed(2)})`);
  console.log('✓ SubscriptionWidget initials and --outline token meet contrast requirements');
}

{
  const loginHtml = await renderPage('components/auth/LoginPage.jsx', {});
  assert.match(loginHtml, /<form[^>]*novalidate=""/i, 'LoginPage form uses noValidate');
  assert.doesNotMatch(loginHtml, /aria-label="Switch to (Sign In|Register)"/, 'LoginPage tabs preserve visible label');

  const loginSrc = read('src/components/auth/LoginPage.jsx');
  assert.match(loginSrc, /key="password-field-wrapper"[\s\S]*?px-1 -mx-1/, 'LoginPage password wrapper pads focus ring');

  const recoverySrc = read('src/components/auth/PasswordRecoveryModal.jsx');
  assert.match(recoverySrc, /<form[\s\S]*?noValidate/, 'PasswordRecoveryModal form uses noValidate');
  for (const param of ['access_token', 'refresh_token', 'expires_in', 'token_type', 'type']) {
    assert.match(recoverySrc, new RegExp(param), `PasswordRecoveryModal clears ${param} from recovery URL hash`);
  }

  const expenseFormSrc = read('src/components/expenses/ExpenseForm.jsx');
  assert.match(expenseFormSrc, /<motion\.form[\s\S]*?noValidate/, 'ExpenseForm uses noValidate');

  const limitsSrc = read('src/components/breakdown/CategoryLimitsModal.jsx');
  assert.match(limitsSrc, /<form[\s\S]*?noValidate/, 'CategoryLimitsModal form uses noValidate');

  const coverHtml = await renderPage('components/dashboard/CarryOverCoverCard.jsx', {
    remaining: -25,
    budget: 200,
    reserve: 100,
    onAllocate() {},
  });
  assert.match(coverHtml, /<form[^>]*novalidate=""/i, 'CarryOverCoverCard form uses noValidate');
  console.log('✓ Custom forms use noValidate, clean tab ARIA, and full recovery hash cleanup');
}

{
  const drawerSrc = read('src/components/expenses/ReceiptReviewDrawer.jsx');
  assert.match(
    drawerSrc,
    /useModalDialog\(\s*isOpen && receipts\.length > 0,\s*safeClose\s*,?\s*\)/,
    'ReceiptReviewDrawer stays registered in useModalDialog while open',
  );
  console.log('✓ ReceiptReviewDrawer keeps focus trapped while submitting/confirming');
}

{
  const errHtml = await renderPage('components/ui/ErrorState.jsx', {
    message: 'Something broke',
    onRetry() {},
  });
  assert.match(errHtml, /role="alert"/, 'ui/ErrorState announces role="alert"');
  assert.match(errHtml, /min-h-\[44px\]/, 'ui/ErrorState retry button meets 44px touch target');

  const loadHtml = await renderPage('components/ui/LoadingState.jsx', {});
  assert.doesNotMatch(loadHtml, /border-3/, 'ui/LoadingState uses canonical shell spinner without border-3');
  assert.match(loadHtml, /border-4/, 'ui/LoadingState renders canonical border-4 spinner');
  console.log('✓ ui/StateComponents consolidates to shell/ components');
}

{
  const topbarSrc = read('src/components/shell/Topbar.jsx');
  assert.match(topbarSrc, /id="topbar-notifications-panel"[\s\S]*?role="dialog"/, 'Topbar notification panel has role="dialog"');
  assert.match(topbarSrc, /panelRef\.current\?\.focus/, 'Topbar focuses notification panel on open');
  assert.match(topbarSrc, /bellButtonRef\.current\?\.focus/, 'Topbar returns focus to bell trigger on Escape');

  const fileInputSrc = read('src/components/ui/forms/CustomFileInput.jsx');
  assert.match(fileInputSrc, /Unsupported/i, 'CustomFileInput surfaces feedback for unsupported files');
  console.log('✓ Topbar popover manages focus and CustomFileInput reports unsupported files');
}

console.log('All accessibility & UI hygiene tests passed!');
process.exit(0);
