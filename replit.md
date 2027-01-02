# Spriter Pro

Браузерный редактор костной 2D-анимации.

## Run & Operate

- `pnpm --filter @workspace/spriter run dev` — редактор
- `pnpm run typecheck` — проверка типов
- `pnpm --filter @workspace/spriter run build` — production build

## Stack

- pnpm workspaces, React 19, Vite, TypeScript
- Canvas 2D, состояние в React reducer

## Where things live

- `artifacts/spriter` — приложение Spriter Pro
- `artifacts/spriter/src/spriter` — кости, интерполяция, IK, экспорт
- `artifacts/spriter/src/components` — UI редактора
