import dotenv from 'dotenv';
import { getAvailableDatesDetailed } from './scraper.js';
import { sendAlert } from './notifier.js';
import { loadState, saveState, shouldNotify } from './state.js';

dotenv.config();

const CINEMA_URL =
  process.env.CINEMA_URL ||
  'https://cinepolis.com/cl/horarios?country=cl&cinema=cinepolis-plaza-egana-santiago-oriente&movie=la-odisea';

const TARGET_DATE = process.env.TARGET_DATE;

if (!TARGET_DATE) {
  console.error('ERROR: define TARGET_DATE en el entorno (formato YYYY-MM-DD).');
  process.exit(1);
}

async function main() {
  const now = new Date().toISOString();
  console.log(`[${now}] Verificando disponibilidad para ${TARGET_DATE}`);
  console.log(`URL: ${CINEMA_URL}`);

  const state = await loadState();
  state.lastCheckedAt = now;

  let result;
  try {
    result = await getAvailableDatesDetailed(CINEMA_URL);
  } catch (error) {
    console.error('Error al hacer scraping:', error.message);
    state.lastFoundDates = [];
    await saveState(state);
    process.exit(2);
  }

  const { available, html, raw } = result;
  state.lastFoundDates = available;

  console.log(`Fechas habilitadas (${available.length}): ${available.join(', ') || '(ninguna)'}`);
  if (raw && raw.length) {
    console.log('Textos crudos detectados:', JSON.stringify(raw.map((r) => r.text)));
  }

  const isAvailable = available.includes(TARGET_DATE);

  if (!isAvailable) {
    console.log(`❌ ${TARGET_DATE} todavía no está habilitada.`);
    await saveState(state);
    return;
  }

  console.log(`✅ ${TARGET_DATE} está habilitada!`);

  if (!shouldNotify(state, TARGET_DATE)) {
    console.log(`ℹ️ Ya se notificó para ${TARGET_DATE} — se omite el reenvío.`);
    await saveState(state);
    return;
  }

  console.log('Enviando alerta por email...');
  const emailResult = await sendAlert({
    targetDate: TARGET_DATE,
    cinemaUrl: CINEMA_URL,
    foundDates: available,
  });

  if (emailResult.success) {
    state.lastNotifiedDate = TARGET_DATE;
    state.lastNotifiedAt = new Date().toISOString();
    await saveState(state);
    console.log(`📧 Email enviado. messageId=${emailResult.messageId}`);
  } else {
    console.error('Error al enviar email:', emailResult.error);
    await saveState(state);
    process.exit(3);
  }
}

main().catch((err) => {
  console.error('Error inesperado:', err);
  process.exit(1);
});
