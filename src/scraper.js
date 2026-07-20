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
  const { available, html } = await getAvailableDatesDetailed(url);
  return { available, html };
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

  const trimmed = String(text).trim();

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
 * Lanza un navegador Playwright con configuración anti-detección.
 */
async function launchBrowser() {
  const browser = await chromium.launch({
    headless: true,
    args: [
      '--disable-blink-features=AutomationControlled',
      '--disable-features=IsolateOrigins,site-per-process',
      '--disable-dev-shm-usage',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-gpu',
    ],
  });

  const context = await browser.newContext({
    userAgent:
      'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 ' +
      '(KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36',
    locale: 'es-CL',
    timezoneId: 'America/Santiago',
    viewport: { width: 1366, height: 768 },
    extraHTTPHeaders: {
      'Accept-Language': 'es-CL,es;q=0.9,en;q=0.8',
    },
  });

  // Ocultar la propiedad navigator.webdriver (anti-detección básica).
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  return { browser, context };
}

/**
 * Intenta extraer las fechas de la página. Si el selector no aparece,
 * genera diagnósticos (screenshot + HTML dump + info de redirección)
 * y los guarda en archivos para inspección desde los artifacts del workflow.
 *
 * @param {string} url
 * @returns {Promise<{available: string[], html: string, raw: Array}>}
 */
export async function getAvailableDatesDetailed(url) {
  const { browser, context } = await launchBrowser();
  const page = await context.newPage();

  try {
    // domcontentloaded es más confiable que networkidle en CI
    // (networkidle puede no alcanzarse nunca por analytics/polling).
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 45000 });

    // Esperar a que el selector esté adjunto al DOM (no necesariamente visible).
    try {
      await page
        .locator('div.mf-schedules-date-item')
        .first()
        .waitFor({ state: 'attached', timeout: 15000 });
    } catch {
      // No apareció: generar diagnósticos para debug desde CI.
      await dumpDiagnostics(page, url);
      throw new Error(
        'No se encontraron div.mf-schedules-date-item. ' +
          'Verifica los artifacts del run (screenshot + page.html) para diagnosticar. ' +
          'Causas comunes: geo-bloqueo (runner en US), anti-bot, o cambio de DOM.'
      );
    }

    // Ahora sí esperar a que sea visible (por si está detrás de un loader).
    await page
      .locator('div.mf-schedules-date-item')
      .first()
      .waitFor({ state: 'visible', timeout: 15000 })
      .catch(() => {});

    // Buffer por renderizado progresivo.
    await page.waitForTimeout(1500);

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

/**
 * Genera diagnósticos cuando el scraper falla en encontrar el selector.
 * Guarda screenshot + HTML + info de la página en ./debug/ para descargar
 * como artifact desde GitHub Actions.
 */
async function dumpDiagnostics(page, url) {
  const finalUrl = page.url();
  const title = await page.title().catch(() => '(sin título)');
  const html = await page.content().catch(() => '');

  console.error('=== DIAGNÓSTICO DE FALLA ===');
  console.error(`URL solicitada : ${url}`);
  console.error(`URL final      : ${finalUrl}`);
  console.error(`Título página  : ${title}`);
  console.error(`HTML (primeros 1500 chars):`);
  console.error(html.slice(0, 1500));
  console.error('=== FIN DIAGNÓSTICO ===');

  // Guardar archivos para artifact (solo relevante en CI).
  try {
    const fs = await import('node:fs/promises');
    const path = await import('node:path');
    const debugDir = path.join(process.cwd(), 'debug');
    await fs.mkdir(debugDir, { recursive: true });
    await fs.writeFile(path.join(debugDir, 'page.html'), html, 'utf-8');
    await fs.writeFile(
      path.join(debugDir, 'info.txt'),
      `URL solicitada: ${url}\nURL final: ${finalUrl}\nTítulo: ${title}\nTimestamp: ${new Date().toISOString()}\n`,
      'utf-8'
    );
    await page.screenshot({ path: path.join(debugDir, 'screenshot.png'), fullPage: true }).catch(() => {});
  } catch (e) {
    console.error('No se pudieron guardar diagnósticos:', e.message);
  }
}
