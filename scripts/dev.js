/**
 * Unified Full-Stack Development Launcher for Campulse
 * Starts both Backend (Express + Socket.io on :5000) and Frontend (Vite React on :5173)
 * in a single terminal with one `npm run dev` command.
 */
const { spawn } = require('child_process');
const path = require('path');

const rootDir = path.resolve(__dirname, '..');
const isWin = process.platform === 'win32';
const npmCmd = isWin ? 'npm.cmd' : 'npm';

function launch(name, cwd, args, color) {
  const child = spawn(npmCmd, args, {
    cwd: path.join(rootDir, cwd),
    stdio: ['inherit', 'pipe', 'pipe'],
    shell: isWin,
  });

  const prefix = `\x1b[${color}m[${name}]\x1b[0m `;
  child.stdout.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line || idx < lines.length - 1) {
        process.stdout.write(`${prefix}${line}\n`);
      }
    });
  });
  child.stderr.on('data', (chunk) => {
    const lines = chunk.toString().split(/\r?\n/);
    lines.forEach((line, idx) => {
      if (line || idx < lines.length - 1) {
        process.stderr.write(`${prefix}${line}\n`);
      }
    });
  });

  return child;
}

console.log('\nStarting Campulse Full-Stack Workspace (Backend :5000 + Frontend :5173)...\n');

const backend = launch('BACKEND ', 'backend', ['run', 'dev'], '32');
const frontend = launch('FRONTEND', 'frontend', ['run', 'dev'], '36');

function shutdown() {
  backend.kill();
  frontend.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

backend.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[BACKEND] exited with code ${code}`);
  }
});
frontend.on('exit', (code) => {
  if (code !== 0 && code !== null) {
    console.error(`[FRONTEND] exited with code ${code}`);
  }
});
