import { spawnSync } from "node:child_process";
import { cpSync, mkdirSync, rmSync, writeFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "dist", "portable");

const build = spawnSync("pnpm", ["exec", "vite", "build", "--config", "vite.config.ts"], {
  cwd: root,
  stdio: "inherit",
  env: { ...process.env, BASE_PATH: "./", NODE_ENV: "production" },
  shell: process.platform === "win32",
});
if (build.status !== 0) process.exit(build.status ?? 1);

rmSync(outDir, { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });
cpSync(path.join(root, "dist", "public"), outDir, { recursive: true });

const readme = `Spriter Pro — локальная сборка

Откройте start.sh (Linux/macOS) или start.bat (Windows).
Сервер слушает http://127.0.0.1:4173

Если Python не установлен, откройте index.html через любой статический сервер.
Прямое открытие файла может не загрузить модули браузера.
`;

writeFileSync(path.join(outDir, "README.txt"), readme);
writeFileSync(path.join(outDir, "start.sh"), `#!/usr/bin/env bash
cd "$(dirname "$0")"
PORT=4173
if command -v python3 >/dev/null 2>&1; then
  echo "Spriter Pro: http://127.0.0.1:$PORT"
  python3 -m http.server "$PORT"
elif command -v python >/dev/null 2>&1; then
  echo "Spriter Pro: http://127.0.0.1:$PORT"
  python -m http.server "$PORT"
else
  echo "Python not found. Serve this folder with any static server."
  exit 1
fi
`);
writeFileSync(path.join(outDir, "start.bat"), `@echo off
cd /d "%~dp0"
echo Spriter Pro: http://127.0.0.1:4173
python -m http.server 4173
`);
writeFileSync(path.join(outDir, "start.command"), `#!/bin/bash
cd "$(dirname "$0")"
./start.sh
`);

if (!existsSync(path.join(outDir, "index.html"))) {
  console.error("Portable build is missing index.html");
  process.exit(1);
}
console.log(`Portable build written to ${outDir}`);
