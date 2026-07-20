import { chromium } from 'playwright';

/**
 * Extrae las fechas habilitadas en la página de horarios de Cinépolis.
 *
 * El selector `div.mf-schedules-date-item` corresponde a los botones de día
 * que aparecen en la vista de horarios de una película.
 *
 * @param {string} url  URL completa de la vista de horarios.
 * @returns {Promise<{available: string[], html: string}>}
 *   - available: lista de fechas en formato YYYY-MM-DD (o texto crudo si no parseable).
 *   - html: snapshot del contenedor para debug.
 */
export async function getAvailableDates(url) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
  });

  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });

    // Esperar a que aparezca al menos un botón de fecha.
    await page
      .locator('div.mf-schedules-date-item')
      .first()
      .waitFor({ state: 'visible', timeout: 30000 });

    // Pequeño buffer por si las fechas se renderizan progresivamente.
    await page.waitForTimeout(800);

    const items = await page.locator('div.mf-schedules-date-item').all();

    const available = [];
    for (const item of items) {
      const text = (await item.innerText()).trim();
      const iso = extractDateFromNode(item, text);
      available.push(iso);
    }

    const html = await page
      .locator('div.mf-schedules-date-item')
      .first()
      .evaluate((el) => el.parentElement?.outerHTML ?? el.outerHTML)
      .catch(() => '');

    return { available: available.filter(Boolean), html };
  } finally {
    await context.close();
    await browser.close();
  }
}

/**
 * Intenta extraer una fecha YYYY-MM-DD de un nodo de fecha.
 * Estrategias (en orden):
 *   1) data-date / data-value / datetime attribute
 *   2) Texto visible con formato "Jue 25 Jul" → se normaliza con el año actual.
 *
 * @param {import('playwright').Locator} node
 * @param {string} text
 * @returns {string|null}
 */
function extractDateFromNode(node, text) {
  // Nota: no podemos leer atributos de forma síncrona aquí; el caller ya tiene
  // el texto visible. Para atributos habría que usar getAttribute fuera.
  // Por ahora priorizamos texto visible y dejamos el atributo para una mejora futura.
  return normalizeDateText(text);
}

/**
 * Normaliza texto como "Jue 25 Jul" a "YYYY-MM-DD" usando el año actual.
 * Si el texto ya viene en formato ISO, lo devuelve tal cual.
 *
 * @param {string} text
 * @returns {string|null}
 */
export function normalizeDateText(text) {
  if (!text) return null;

  const trimmed = text.trim();

  // Ya es ISO (2026-07-25)
  const isoMatch = trimmed.match(/(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) {
    return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  }

  // Formato "Jue 25 Jul" o "25 Jul" (español)
  const meses = {
    ene: 1, feb: 2, mar: 3, abr: 4, may: 5, jun: 6,
    jul: 7, ago: 8, sep: 9, oct: 10, nov: 11, dic: 12,
  };

  const match = trimmed.match(/(\d{1,2})\s+([A-Za-záéíóú]{3})/i);
  if (match) {
    const dia = match[1].padStart(2, '0');
    const mesLower = match[2].toLowerCase().slice(0, 3);
    const mes = meses[mesLower];
    if (mes) {
      const year = new Date().getFullYear();
      return `${year}-${String(mes).padStart(2, '0')}-${dia}`;
    }
  }

  // No se pudo parsear: devolver texto crudo para que el caller pueda loguear.
  return trimmed;
}

/**
 * Versión con lectura de atributos, para uso en el scraper principal.
 * Devuelve { available, html } igual que getAvailableDates pero además
 * inspecciona data-date / datetime en cada item.
 */
export async function getAvailableDatesDetailed(url) {
  const browser = await chromium.launch({
    headless: true,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
  });

  const page = await context.newPage();

  try {
    await page.goto(url, { waitUntil: 'networkidle', timeout: 45000 });
    await page
      .locator('div.mf-schedules-date-item')
      .first()
      .waitFor({ state: 'visible', timeout: 30000 });
    await page.waitForTimeout(800);

    const raw = await page.evaluate(() => {
      const nodes = Array.from(document.querySelectorAll('div.mf-schedules-date-item'));
      return nodes.map((n) => ({
        text: (n.innerText || '').trim(),
        dataDate: n.getAttribute('data-date') || n.getAttribute('data-value') || '',
        datetime: n.getAttribute('datetime') || '',
      }));
    });

    const available = raw
      .map((r) => {
        if (r.dataDate) return normalizeDateText(r.dataDate);
        if (r.datetime) return normalizeDateText(r.datetime);
        return normalizeDateText(r.text);
      })
      .filter(Boolean);

    const html = await page.evaluate(() => {
      const first = document.querySelector('div.mf-schedules-date-item');
      return first ? (first.parentElement?.outerHTML ?? first.outerHTML) : '';
    });

    return { available, html, raw };
  } finally {
    await context.close();
    await browser.close();
  }
}
