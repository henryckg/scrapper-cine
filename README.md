# scrapper-cine

Alerta por email cuando Cinépolis Chile habilita los tickets para un día específico.

El scraper visita periódicamente la página de horarios de una película/cine, revisa los botones de fecha (`div.mf-schedules-date-item`) y, cuando detecta que el día objetivo está disponible, envía un email por Gmail SMTP.

## Requisitos

- Node.js 20+
- pnpm 9+
- Una cuenta de Gmail con **App Password** (no funciona con la contraseña normal — requiere 2FA activado)

## Configuración local

1. Instalar dependencias:

```bash
pnpm install
pnpm playwright:install
```

2. Copiar `.env.example` a `.env` y completar los valores:

```bash
cp .env.example .env
```

| Variable | Descripción |
|----------|-------------|
| `CINEMA_URL` | URL de la página de horarios (ya configurada para Plaza Egaña + La Odisea) |
| `TARGET_DATE` | Día a detectar en formato `YYYY-MM-DD` |
| `GMAIL_USER` | Tu correo de Gmail |
| `GMAIL_APP_PASSWORD` | App Password de 16 caracteres (ver más abajo) |
| `NOTIFY_TO` | Destinatario del alerta (puede ser el mismo que `GMAIL_USER`) |
| `FORCE_NOTIFY` | `true` para forzar envío ignorando `state.json` (útil para pruebas) |

### Crear App Password de Gmail

1. Activa la verificación en 2 pasos: https://myaccount.google.com/security
2. Ve a https://myaccount.google.com/apppasswords
3. Genera una contraseña de app (16 caracteres) y pégala en `GMAIL_APP_PASSWORD`

## Uso

### Ejecutar manualmente

```bash
pnpm start
```

Para probar el envío de email sin esperar al día real, setea `FORCE_NOTIFY=true` y `TARGET_DATE` a una fecha que aparezca en la página actual:

```bash
FORCE_NOTIFY=true TARGET_DATE=2026-07-20 pnpm start
```

### Tests

```bash
pnpm test
```

Valida la lógica de parsing de fechas con un fixture HTML que imita los `div.mf-schedules-date-item`.

## Ejecución automática con GitHub Actions

El workflow `.github/workflows/check.yml` corre cada 10 minutos y verifica la disponibilidad.

### Configurar secrets y variables

En **Settings → Secrets and variables → Actions** del repo:

**Secrets:**
- `GMAIL_USER`
- `GMAIL_APP_PASSWORD`
- `NOTIFY_TO`

**Variables** (Settings → Secrets and variables → Actions → Variables):
- `CINEMA_URL` — la URL a monitorear
- `TARGET_DATE` — el día objetivo

### Trigger manual

También puedes disparar el workflow manualmente desde la pestaña **Actions** con un input `target_date` para forzar un check puntual.

## Cambiar de película o cine

Edita la URL en `CINEMA_URL` (variable del repo o `.env`):

```
https://cinepolis.com/cl/horarios?country=cl&cinema=<slug-del-cine>&movie=<slug-pelicula>
```

## Cómo funciona

1. Playwright abre la URL en modo headless con user-agent real.
2. Espera a que aparezcan los `div.mf-schedules-date-item`.
3. Extrae la fecha de cada botón (atributo `data-date`/`datetime` o texto visible "Jue 25 Jul").
4. Compara contra `TARGET_DATE`.
5. Si coincide y no se notificó antes, envía email y guarda el estado en `state.json`.

## Notas

- `state.json` se excluye del git (está en `.gitignore`). En GitHub Actions el estado se resetea cada run, lo que está bien: el cron corre cada 10 min y solo querremos saber "¿está disponible ahora?".
- Si los selectores cambian en el sitio, revisa el HTML guardado en los logs del workflow y ajusta `div.mf-schedules-date-item` en `src/scraper.js`.
