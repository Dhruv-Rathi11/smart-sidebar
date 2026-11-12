import { spawn } from 'node:child_process';
import process from 'node:process';

const cmd = process.platform === 'win32' ? 'astro.cmd' : 'astro';
const child = spawn(cmd, ['dev', '--host', '127.0.0.1', '--port', '4321'], {
  stdio: 'inherit',
  shell: true,
  env: { ...process.env, ASTRO_TELEMETRY_DISABLED: '1' },
});

child.on('exit', (code) => {
  process.exit(code ?? 0);
});

