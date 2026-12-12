// `pnpm test:e2e:smoke`: corre el humo (proyecto `smoke`) y borra sus resultados antes y después, también si se
// interrumpe (Ctrl+C, cerrar la terminal, cancelar en CI). Contra producción, un fallo deja en la carpeta de
// resultados un error-context.md con un snapshot de la página (datos de clientes); el reporter `line` no escribe
// reporte HTML. Los demás argumentos (p. ej. `-g`, un archivo de tests/smoke) pasan tal cual a Playwright.
import { spawn } from 'node:child_process';
import { rmSync } from 'node:fs';
import { createRequire } from 'node:module';

const output = 'test-results/smoke';
const args = process.argv.slice(2);

// Otra carpeta de resultados u otro reporter dejarían esos datos fuera de la limpieza; otro proyecto o config
// sacaría la corrida del humo de solo lectura (la suite completa escribe).
const rejected = args.find((a) => /^(--output|--reporter|--project|--config|-c|--ui(-host|-port)?|--debug)(=|$)/.test(a));
if (rejected) {
  console.error(`test:e2e:smoke no acepta ${rejected}: solo corre el proyecto smoke, con resultados en ${output} que se borran.`);
  process.exit(2);
}

const clean = () => rmSync(output, { recursive: true, force: true });
clean();

// El CLI de Playwright directo (sin pnpm de por medio) y en su propio grupo de procesos, para detener al proceso
// principal y a sus workers juntos. Al terminar, el principal ya esperó a sus workers: entonces se limpia.
const cli = createRequire(import.meta.url).resolve('@playwright/test/cli');
const child = spawn(
  process.execPath,
  [cli, 'test', '--project=smoke', '--reporter=line', `--output=${output}`, ...args],
  { stdio: 'inherit', detached: true },
);

// Primera señal: Playwright se detiene en orden (SIGINT), con logout de la sesión de admin. Una señal posterior,
// pasado 1 s, mata el grupo sin esperar. Las repetidas dentro de ese segundo se ignoran: con Ctrl+C llegan dos
// juntas, la de la terminal y la que reenvía pnpm.
let firstSignalAt = 0;
for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => {
    const now = Date.now();
    if (firstSignalAt && now - firstSignalAt < 1_000) return;
    try {
      process.kill(-child.pid, firstSignalAt ? 'SIGKILL' : 'SIGINT');
    } catch {
      // El grupo ya terminó.
    }
    firstSignalAt ||= now;
  });
}

child.on('error', (error) => {
  clean();
  console.error(error);
  process.exit(1);
});
child.on('exit', (code) => {
  clean();
  process.exit(code ?? 1);
});
