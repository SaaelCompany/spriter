# BoneToon

Веб-студия костной 2D-анимации (в духе Spriter): скелет, спрайты, таймлайн, IK, экспорт.

## Run & Operate

- `pnpm --filter @workspace/spriter run dev` — редактор на http://127.0.0.1:5173
- `pnpm --filter @workspace/spriter run build` — production build
- `pnpm run typecheck` — проверка типов

## Stack

- pnpm workspaces, React 19, Vite 7, TypeScript 5.9
- Canvas 2D рендер, локальное сохранение проекта (localStorage + JSON)

## Where things live

- `artifacts/spriter` — приложение BoneToon
- `artifacts/spriter/src/engine` — кости, интерполяция, IK, демо-персонаж
- `artifacts/spriter/src/components` — UI редактора

## Product

- Иерархия костей, привязка спрайтов/картинок
- Ключевая анимация с кривыми и Auto-Key
- Onion skin, IK (2 кости), экспорт PNG/WebM
- Демо-персонаж с анимациями «Ходьба» и «Привет»
