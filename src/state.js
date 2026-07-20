import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const STATE_FILE = path.join(__dirname, '..', 'state.json');

/**
 * Estado persistente para evitar reenviar el mismo alerta.
 * @typedef {Object} State
 * @property {string} lastNotifiedDate   Fecha objetivo del último alerta enviado.
 * @property {string} lastNotifiedAt     ISO timestamp del último envío.
 * @property {string} lastCheckedAt      ISO timestamp del último check.
 * @property {string[]} lastFoundDates   Fechas encontradas en el último check.
 */

/**
 * Carga el estado desde state.json. Devuelve un estado vacío si no existe.
 * @returns {Promise<State>}
 */
export async function loadState() {
  try {
    const raw = await fs.readFile(STATE_FILE, 'utf-8');
    return JSON.parse(raw);
  } catch {
    return {
      lastNotifiedDate: '',
      lastNotifiedAt: '',
      lastCheckedAt: '',
      lastFoundDates: [],
    };
  }
}

/**
 * Guarda el estado en state.json.
 * @param {State} state
 */
export async function saveState(state) {
  await fs.writeFile(STATE_FILE, JSON.stringify(state, null, 2), 'utf-8');
}

/**
 * Determina si se debe enviar un alerta para la fecha objetivo.
 * Reglas:
 *   - Si FORCE_NOTIFY=true, siempre envía.
 *   - Si ya se notificó para esta fecha, no reenvía (anti-spam).
 *
 * @param {State} state
 * @param {string} targetDate
 * @returns {boolean}
 */
export function shouldNotify(state, targetDate) {
  if (process.env.FORCE_NOTIFY === 'true') return true;
  return state.lastNotifiedDate !== targetDate;
}
