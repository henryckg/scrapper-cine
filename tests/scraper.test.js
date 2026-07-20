import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeDateText } from '../src/scraper.js';

// Fixture HTML que imita el DOM real de la vista de horarios de Cinépolis.
const FIXTURE_HTML = `
<div class="mf-schedules-dates">
  <div class="mf-schedules-date-item" data-date="2026-07-20">
    <span class="mf-day-name">Lun</span>
    <span class="mf-day-number">20</span>
    <span class="mf-month-name">Jul</span>
  </div>
  <div class="mf-schedules-date-item" data-date="2026-07-21">
    <span class="mf-day-name">Mar</span>
    <span class="mf-day-number">21</span>
    <span class="mf-month-name">Jul</span>
  </div>
  <div class="mf-schedules-date-item" data-date="2026-07-22">
    <span class="mf-day-name">Mié</span>
    <span class="mf-day-number">22</span>
    <span class="mf-month-name">Jul</span>
  </div>
</div>
`;

/**
 * Simula la lógica de extracción que hace scraper.js contra el DOM real,
 * pero operando sobre el fixture HTML usando regex simples (sin navegador).
 */
function extractDatesFromHtml(html) {
  const itemRegex = /<div class="mf-schedules-date-item"[^>]*>/g;
  const dateAttrRegex = /data-date="([^"]+)"/;
  const items = html.match(itemRegex) || [];
  return items
    .map((tag) => {
      const attr = tag.match(dateAttrRegex);
      return attr ? normalizeDateText(attr[1]) : null;
    })
    .filter(Boolean);
}

test('normalizeDateText — formato ISO pasa igual', () => {
  assert.equal(normalizeDateText('2026-07-25'), '2026-07-25');
});

test('normalizeDateText — "25 Jul" con año actual', () => {
  const year = new Date().getFullYear();
  assert.equal(normalizeDateText('25 Jul'), `${year}-07-25`);
});

test('normalizeDateText — "Jue 25 Jul" con año actual', () => {
  const year = new Date().getFullYear();
  assert.equal(normalizeDateText('Jue 25 Jul'), `${year}-07-25`);
});

test('normalizeDateText — "Mié 22 Jul" maneja tildes', () => {
  const year = new Date().getFullYear();
  assert.equal(normalizeDateText('Mié 22 Jul'), `${year}-07-22`);
});

test('normalizeDateText — texto vacío devuelve null', () => {
  assert.equal(normalizeDateText(''), null);
  assert.equal(normalizeDateText(null), null);
});

test('normalizeDateText — mes no reconocido devuelve texto crudo', () => {
  assert.equal(normalizeDateText('25 Xxx'), '25 Xxx');
});

test('extractDatesFromHtml — extrae 3 fechas del fixture', () => {
  const dates = extractDatesFromHtml(FIXTURE_HTML);
  assert.equal(dates.length, 3);
  assert.ok(dates.includes('2026-07-20'));
  assert.ok(dates.includes('2026-07-21'));
  assert.ok(dates.includes('2026-07-22'));
});

test('extractDatesFromHtml — detecta día objetivo presente', () => {
  const dates = extractDatesFromHtml(FIXTURE_HTML);
  assert.equal(dates.includes('2026-07-21'), true);
});

test('extractDatesFromHtml — no detecta día objetivo ausente', () => {
  const dates = extractDatesFromHtml(FIXTURE_HTML);
  assert.equal(dates.includes('2026-07-25'), false);
});
