// Einstiegspunkt: startet den lokalen Raid-Train-Server.
// Wird normalerweise von RaidTrain.exe gestartet (Umgebungsvariable RAIDTRAIN_LAUNCHER=1).
import { exec } from 'node:child_process';
import { createApp, APP_INFO } from './app.js';
import { UPDATE_EXIT_CODE } from './update.js';
import { logger } from './util.js';

const log = logger.scope('app');
let app;

const shutdown = async (code = 0) => {
  log.info('Beende …');
  await app?.close().catch(() => {});
  process.exit(code);
};

app = createApp({ onRestart: () => shutdown(UPDATE_EXIT_CODE) });

try {
  const port = await app.listen();
  const base = `http://localhost:${port}`;
  log.info(`${APP_INFO.name} ${APP_INFO.version} läuft.`);
  log.info(`Einstellungen:      ${base}/`);
  log.info(`OBS-Browser-Quelle: ${base}/overlay`);
  const openBrowser = process.env.RAIDTRAIN_LAUNCHER !== '1' && !process.argv.includes('--no-open');
  if (openBrowser && process.platform === 'win32') exec(`start "" "${base}/"`);
} catch (e) {
  if (e.code === 'EADDRINUSE') {
    log.error(`Port ${APP_INFO.port} ist belegt. Läuft Raid Train bereits?`);
    process.exit(3);
  }
  log.error(e.message);
  process.exit(1);
}

process.on('SIGINT', () => shutdown(0));
process.on('SIGTERM', () => shutdown(0));
// Der Launcher beendet den Server über stdin ("stop"), damit er sauber herunterfährt.
process.stdin.on('data', (d) => { if (String(d).trim() === 'stop') shutdown(0); });
process.stdin.on('error', () => {});
// Endet die App unerwartet (stdin geschlossen), beendet sich auch der Server – keine verwaisten Prozesse.
if (process.env.RAIDTRAIN_LAUNCHER === '1') process.stdin.on('end', () => shutdown(0));
process.on('unhandledRejection', (e) => log.error(`Unerwarteter Fehler: ${e?.message || e}`));
