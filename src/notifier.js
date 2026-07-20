import nodemailer from 'nodemailer';
import dotenv from 'dotenv';

dotenv.config();

const GMAIL_USER = process.env.GMAIL_USER;
const GMAIL_APP_PASSWORD = process.env.GMAIL_APP_PASSWORD;
const NOTIFY_TO = process.env.NOTIFY_TO || GMAIL_USER;

/**
 * Envía un email de alerta indicando que los tickets ya están disponibles.
 *
 * @param {{targetDate: string, cinemaUrl: string, foundDates: string[]}} params
 * @returns {Promise<{success: boolean, messageId?: string, error?: string}>}
 */
export async function sendAlert({ targetDate, cinemaUrl, foundDates }) {
  if (!GMAIL_USER || !GMAIL_APP_PASSWORD) {
    return {
      success: false,
      error: 'Faltan GMAIL_USER o GMAIL_APP_PASSWORD en las variables de entorno',
    };
  }

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    host: 'smtp.gmail.com',
    port: 465,
    secure: true,
    auth: {
      user: GMAIL_USER,
      pass: GMAIL_APP_PASSWORD,
    },
  });

  const subject = `🎟️ Tickets disponibles — Cinépolis ${targetDate}`;
  const datesList = foundDates.map((d) => `• ${d}`).join('\n');

  const text = [
    `Ya habilitaron los tickets para el día ${targetDate} en Cinépolis Plaza Egaña.`,
    '',
    'Fechas disponibles actualmente:',
    datesList,
    '',
    `Reserva ya: ${cinemaUrl}`,
    '',
    '— scrapper-cine',
  ].join('\n');

  const html = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px;">
      <h2 style="color: #16a34a; margin: 0 0 12px;">🎟️ Tickets disponibles</h2>
      <p style="font-size: 16px; color: #111;">
        Ya habilitaron los tickets para el día
        <strong style="color: #f97316;">${targetDate}</strong>
        en <strong>Cinépolis Plaza Egaña</strong>.
      </p>
      <p style="font-size: 14px; color: #444;">Fechas disponibles actualmente:</p>
      <ul style="font-size: 14px; color: #444;">
        ${foundDates.map((d) => `<li>${d}</li>`).join('')}
      </ul>
      <p style="margin: 24px 0 0;">
        <a href="${cinemaUrl}"
           style="display: inline-block; background: #f97316; color: #fff; text-decoration: none; padding: 12px 20px; border-radius: 6px; font-weight: 600;">
          Reservar ahora →
        </a>
      </p>
      <hr style="margin: 24px 0; border: none; border-top: 1px solid #eee;" />
      <p style="font-size: 12px; color: #888;">Enviado por scrapper-cine</p>
    </div>
  `;

  try {
    const info = await transporter.sendMail({
      from: `"scrapper-cine" <${GMAIL_USER}>`,
      to: NOTIFY_TO,
      subject,
      text,
      html,
    });
    return { success: true, messageId: info.messageId };
  } catch (error) {
    return { success: false, error: error.message };
  }
}
