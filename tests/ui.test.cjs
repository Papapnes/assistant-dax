const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const { JSDOM } = require('jsdom');
const root = join(__dirname, '..');
function boot(dark = false) {
  const dom = new JSDOM(readFileSync(join(root, 'index.html'), 'utf8'), { url: 'https://example.test/assistant-dax/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  w.matchMedia = query => ({ matches: query.includes('dark') ? dark : false, addEventListener() {} });
  w.HTMLElement.prototype.scrollIntoView = function () {};
  Object.defineProperty(w.navigator, 'clipboard', { value: { writeText: async text => { w.copied = text; } } });
  w.eval(readFileSync(join(root, 'app.js'), 'utf8') + '\n' + readFileSync(join(root, 'ui.js'), 'utf8'));
  return dom;
}

test('landing preview is generated and can switch measures without changing the model', () => {
  const dom = boot(); const w = dom.window; const d = w.document;
  assert.match(d.querySelector('#demo-code').textContent, /SUM \( 'Transactions'\[Montant\] \)/);
  const select = d.querySelector('#demo-select'); select.value = 'ytd'; select.dispatchEvent(new w.Event('change'));
  assert.match(d.querySelector('#demo-code').textContent, /TOTALYTD/);
  assert.equal(d.querySelectorAll('.t').length, 1);
  assert.equal(d.querySelector('.n').value, '');
  dom.window.close();
});

test('empty and partly filled tables show an error instead of producing partial results', () => {
  const dom = boot(); const w = dom.window; const d = w.document;
  d.querySelector('#go').click();
  assert.equal(d.querySelector('#form-error').hidden, false);
  assert.equal(d.activeElement, d.querySelector('.n'));
  d.querySelector('.n').value = 'Ventes'; d.querySelector('.c').value = ', ;';
  d.querySelector('#go').click();
  assert.equal(d.querySelector('.c').getAttribute('aria-invalid'), 'true');
  assert.equal(d.querySelector('#out').children.length, 0);
  dom.window.close();
});

test('example generates categories, accessible tabs, copyable measures and TMDL', async () => {
  const dom = boot(); const w = dom.window; const d = w.document;
  d.querySelector('[data-example]').click();
  assert.equal(d.querySelectorAll('.t').length, 3);
  assert.equal(d.querySelector('#table-count').textContent, '3 tables');
  const tabs = d.querySelectorAll('[role=tab]');
  assert.equal(tabs.length, 5);
  tabs[0].focus(); tabs[0].dispatchEvent(new w.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(d.activeElement, tabs[1]);
  assert.equal(tabs[1].getAttribute('aria-selected'), 'true');
  assert.equal(d.querySelector('#result-panel-0').hidden, true);
  assert.equal(d.querySelector('#result-panel-1').hidden, false);
  d.querySelector('.measure-card .copy').click(); await Promise.resolve();
  assert.ok(w.copied.includes(' =\n'));
  d.querySelector('.tm').click();
  const text = d.querySelector('#ta').value;
  assert.match(text, /^createOrReplace/);
  assert.match(text, /ref table 'Transactions'/);
  assert.match(text, /measure 'Total Montant'/);
  assert.ok(!text.includes('undefined'));
  assert.equal(d.querySelectorAll('.measure-card').length, d.querySelectorAll('.sel').length);
  dom.window.close();
});

test('editing or adding a table invalidates the old export until analysis is rerun', () => {
  const dom = boot(); const w = dom.window; const d = w.document;
  d.querySelector('#ex').click(); d.querySelector('.tm').click();
  const field = d.querySelector('.c'); field.value += ', Test'; field.dispatchEvent(new w.Event('input', { bubbles: true }));
  assert.ok(d.querySelector('.stale-note'));
  assert.equal(d.querySelector('.tm').disabled, true);
  assert.equal(d.querySelector('#ta'), null);
  d.querySelector('#go').click();
  assert.equal(d.querySelector('.stale-note'), null);
  assert.equal(d.querySelector('.tm').disabled, false);
  d.querySelector('#add').click();
  assert.equal(d.querySelector('.tm').disabled, true);
  assert.equal(d.querySelectorAll('.t').length, 4);
  dom.window.close();
});

test('removing the last table offers a recovery and a new table remains usable', () => {
  const dom = boot(); const d = dom.window.document;
  d.querySelector('.rm').click();
  assert.equal(d.querySelector('#table-count').textContent, '0 tables');
  assert.ok(d.querySelector('#empty-tables'));
  d.querySelector('#add').click();
  assert.equal(d.querySelector('#empty-tables'), null);
  assert.equal(d.querySelectorAll('.t').length, 1);
  dom.window.close();
});

test('theme follows the system, toggles accessibly, and persists only its preference', () => {
  const dom = boot(true); const d = dom.window.document;
  assert.equal(d.querySelector('#theme-toggle').getAttribute('aria-pressed'), 'true');
  d.querySelector('#theme-toggle').click();
  assert.equal(d.documentElement.dataset.theme, 'light');
  assert.equal(d.querySelector('#theme-toggle').getAttribute('aria-pressed'), 'false');
  assert.equal(dom.window.localStorage.length, 1);
  assert.equal(dom.window.localStorage.getItem('assistant-dax-theme'), 'light');
  dom.window.close();
});

test('table names and columns containing markup stay text in generated results', () => {
  const dom = boot(); const d = dom.window.document;
  d.querySelector('.n').value = '<img src=x onerror=alert(1)>';
  d.querySelector('.c').value = 'Montant';
  d.querySelector('#go').click();
  assert.equal(d.querySelector('#out img'), null);
  assert.ok(d.querySelector('#out').textContent.includes('<img src=x onerror=alert(1)>'));
  dom.window.close();
});
