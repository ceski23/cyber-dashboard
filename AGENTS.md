# Agent Development Guide — cyber-dashboard

**Stack:** TanStack Start (SSR), React 19, TypeScript 5.9, Bun, Vite, Vanilla Extract, better-auth, TanStack Query  
**NEVER COMMIT** — do not create git commits under any circumstances.

---

## Quick Commands

```bash
bun run dev            # Dev server on port 3000
bun run build          # Production build
bun run typecheck      # tsc --noEmit (catch type errors without building)
bun run lint           # oxlint (type-aware)
bun run lint:fix       # Auto-fix lint issues
bun run format         # oxfmt --write
bun run format:check   # Check formatting only
bun run generate:schema  # Regenerate config.schema.json from Zod schema
```

Pre-commit (husky enforced): `bun run lint && bun run format:check`

---

## Architecture Overview

This is a **homelab dashboard** rendered via TanStack Start (SSR). Widgets, config, and status data all flow server→client via server functions and TanStack Query streaming.

### Config System (`src/lib/config/`)

Dashboard is configured from a file at the project root (`config.jsonc`, `config.json`, `config.yaml`, or `config.yml`), with env variable overrides via `CONFIG_` prefix. Config is parsed and validated against `configSchema` (Zod, in `src/lib/config/schema.ts`) and cached server-side via `createServerOnlyFn`. Auth mode (basic or OIDC) and status providers are declared in this config, not in `.env`.

```bash
# Regenerate config.schema.json after editing schema.ts
bun run generate:schema
```

### Widget System (`src/widgets/`)

All widgets share a core two-file pattern. Larger widgets may add supporting files:

- **`schema.ts`** — widget options schema (required)
- **`index.tsx`** — widget definition and component (required)
- **`data.ts`** — server functions, query options, Zod schemas, and data types (when data fetching is non-trivial)
- **`utils.ts`** — pure utility functions and hooks (formatters, custom hooks, etc.)

**`schema.ts`** — define options using `defineWidgetOptions(type, zodSchema)`:

```typescript
export const myWidgetOptions = defineWidgetOptions(
	'my-widget',
	z.strictObject({
		someField: z.string(),
	}),
)
```

**`index.tsx`** — register using `defineWidget({ type, optionsSchema, Component, provideLinks? })`:

```typescript
export const myWidget = defineWidget({
type: 'my-widget',
optionsSchema: myWidgetOptions,
Component: ({ options, columns }) => <div style={{ gridColumn: `span ${columns ?? 1}` }}>...</div>,
	// Optional: expose links to the Command Palette
	provideLinks: ({ url, name, icon }) => [{ type: 'Category', label: name, url, icon }],
})
```

`provideLinks` feeds the Command Palette — return an array of `{ type, label, url, icon? }` to make the widget's target URL discoverable via the palette. See `src/widgets/serviceLink/index.tsx` for a real example.

Server functions that stream use `async function*` generators. Client-side consumption uses `experimental_streamedQuery` from TanStack Query:

```typescript
// Server (inside createServerFn handler):
handler: async function* ({ data }) {
	while (!signal.aborted) {
		yield someData
		await Bun.sleep(interval)
	}
}

// Client:
queryFn: experimental_streamedQuery({
initialValue: [],
reducer: (_prev, next) => next,
	streamFn: ({ signal }) => myServerFn({ data: { ... }, signal }),
})
```

See `src/widgets/cpuLoad/index.tsx` and `src/services/status/index.ts` for full examples.

For widgets with server functions and query options extracted to `data.ts`, see `src/widgets/gatus/` and `src/widgets/blocky/` as reference implementations.

### Status Providers (`src/services/status/`)

Pluggable backends (docker, gatus, ping) returning `ServiceStatus[]`. The `streamStatus` server function dispatches to the correct provider based on `config.statusProviders[name].type`. Widget instances reference providers by name via `status.provider`.

### Authentication (`src/lib/auth/`)

Auth is **config-driven** — instantiated at runtime from `config.auth` (not hardcoded env vars). Supports `basic` or `oidc`. `tanstackStartCookies()` **must be the last plugin** in the better-auth plugins array.

### Logging (`src/lib/utils/logger.ts`)

Uses **LogTape** (`@logtape/logtape`). Configured at module import time via `configureSync`. Logs to console (stdout/stderr via console sink) — Docker standard. Control verbosity with `LOG_LEVEL` env var (`trace` | `debug` | `info` | `warning` | `error` | `fatal`), defaults to `info`. ANSI color formatter in dev, plain in prod.

```typescript
import { getLogger } from '#lib/utils/logger'

const logger = getLogger(['config'])  // category: ["cyber-dashboard", "config"]
logger.info('Config loaded')
logger.error('Failed to fetch: {error}', { error })

// Error shorthand:
try { ... } catch (error) {
	logger.error(error, { context: 'fetchData' })
}
```

**Categories:** always use `getLogger(['subsystem', ...])` — the `cyber-dashboard` root is auto-prepended. Hierarchical categories enable selective filtering. Never use `console.log`/`console.error`.

For server functions, use `createLoggingMiddleware(category)` instead of wrapping handlers in try/catch:

```typescript
const fetchMyData = createServerFn({ method: 'GET' })
	.middleware([createLoggingMiddleware(['widget', 'my-widget'])])
	.handler(async ({ data }) => {
		// errors are automatically logged
	})
```

This middleware logs errors at `error` level and re-throws, preserving existing error propagation to TanStack Query's retry mechanism.

---

## Library Conventions

### `ms` — Human-readable millisecond values

Use the `ms` package when specifying large millisecond values in config schemas, constants, or comparisons. Import as `import { ms } from 'ms'`.

```typescript
// ✅ Prefer
z.number().min(ms('5s')).default(ms('30s'))
if (remaining > ms('10m')) ...

// ❌ Avoid
z.number().min(5000).default(30000)
if (remaining > 600000) ...
```

### `ts-pattern` — Exhaustive pattern matching

Use `match(...)` from `ts-pattern` instead of nested ternary chains or long `if/else` blocks when branching on discriminated unions or multi-condition inputs. Import with `import { match, P } from 'ts-pattern'`.

```typescript
// ✅ Prefer
const label = match(status)
	.with('available', () => 'Up')
	.with('unavailable', () => 'Down')
	.with('unknown', () => '—')
	.exhaustive()

// ❌ Avoid
const label = status === 'available' ? 'Up' : status === 'unavailable' ? 'Down' : '—'
```

### `Skeleton` — Loading states

Always use `<Skeleton />` from `#components/skeleton` for loading states. Never use plain text like "Loading…". Render skeleton rows that structurally match the widget's content layout.

```tsx
import { Skeleton } from '#components/skeleton'

{isLoading ? (
	<div className={styles.skeletonList}>
		{Array.from({ length: 5 }, (_, skeletonIdx) => (
			<div key={skeletonIdx} className={styles.skeletonRow}>
				<Skeleton width={8} height={8} borderRadius="50%" />
				<Skeleton height={14} style={{ flex: 1 }} />
			</div>
		))}
	</div>
) : (
	/* actual content */
)}
```

---

## Styling

**Vanilla Extract only.** All styles are written in `.css.ts` files — any Tailwind `className` usage in the codebase is a leftover being removed, do not add new Tailwind classes.

Theme tokens live in `src/theme.css.ts` (`vars.color.*`, `vars.spacing.*`, `vars.text.*`, `vars.radius.*`, etc.). Always reference `vars` — never hardcode values in `.css.ts` files. See `.agents/skills/vanilla-extract/SKILL.md` for more information.

```typescript
import { vars } from '#theme.css'
// src/components/MyWidget.css.ts
import { style } from '@vanilla-extract/css'

export const root = style({
	background: vars.color.backgroundAlt,
	borderRadius: vars.radius.md,
	color: vars.color.foreground,
})
```

Import the class name into the component:

```typescript
import * as styles from './MyWidget.css'
// or for module CSS:
import style from './myWidget.module.css'
```

---

## Design Guidelines

Refer to `DESIGN.md` for detailed design guidelines, including visual style, color usage, typography, and code style conventions.

---

## Code Style (oxlint + oxfmt enforced)

- **`type` not `interface`** — oxlint enforced
- **Arrow function expressions**, not function declarations
- **Tabs** for indentation, single quotes (except JSX), 120-char line width
- **`#...` package subpath imports** for `src/` modules (e.g. `#lib/*`, `#components/*`, `#widgets`) — oxfmt auto-sorts imports into groups
- `noUnusedLocals`/`noUnusedParameters` strict — prefix intentionally unused with `_`
- `vite-plugin-circular-dependency` is active — avoid circular imports between modules
- `src/components/ui/*` (shadcn/ui) is excluded from oxlint
- **Don't use single-letter variable names** (e.g. `e`, `i`, `d`) — be descriptive for readability, even in small scopes like array methods

---

## Key Files

| File                       | Purpose                                          |
| -------------------------- | ------------------------------------------------ |
| `src/lib/config/schema.ts` | Master Zod schema for `config.jsonc`             |
| `src/widgets/helpers.ts`   | `defineWidget` / `defineWidgetOptions` factories |
| `src/widgets/index.ts`     | Widget registry (add new widgets here)           |
| `src/widgets/schemas.ts`   | Zod union of all widget option schemas           |
| `src/lib/utils/logger.ts`  | LogTape configuration and `getLogger` helper     |
| `src/theme.css.ts`         | Vanilla Extract global theme tokens              |
| `src/routeTree.gen.ts`     | **Auto-generated** — never edit manually         |
| `config.jsonc`             | Live dashboard configuration (project root)      |

---

## File Structure

```
src/
  routes/           # TanStack file-based routing (createFileRoute)
  components/       # Reusable UI components
    ui/             # shadcn/ui (linting excluded)
  widgets/          # One folder per widget type: schema.ts + index.tsx [+ data.ts + utils.ts]
  services/         # Server-side data providers (status, location)
  lib/
    auth/           # better-auth setup (config-driven, not env-driven)
    config/         # Config loading, schema, server middleware
    utils/          # Shared utilities
  theme.css.ts      # Global Vanilla Extract theme tokens
  styles.css        # Global CSS reset
```

<!--VITE PLUS START-->

# Using Vite+, the Unified Toolchain for the Web

This project is using Vite+, a unified toolchain built on top of Vite, Rolldown, Vitest, tsdown, Oxlint, Oxfmt, and Vite Task. Vite+ wraps runtime management, package management, and frontend tooling in a single global CLI called `vp`. Vite+ is distinct from Vite, and it invokes Vite through `vp dev` and `vp build`. Run `vp help` to print a list of commands and `vp <command> --help` for information about a specific command.

Docs are local at `node_modules/vite-plus/docs` or online at https://viteplus.dev/guide/.

## Built-in Commands vs Scripts

`vp <name>` runs a built-in command. `vp run <name>` runs a `package.json` script or a `vite.config.ts` task. Scripts cannot overwrite built-ins, so `vp dev` and `vp run dev` may do different things. Check `package.json` and `vite.config.ts` first, and run `vp run <name>` when the project defines a script or task with that name.

## Imports

Import `defineConfig` from `vite-plus` in `vite.config.ts`. Import test APIs from `vite-plus/test`, for example `import { describe, expect, it } from 'vite-plus/test'`, not from `vitest`. A single `vite-plus` install provides them.

## Running Scripts

Run TypeScript and JavaScript files with `vpx <file>`, for example `vpx ./scripts/seed.ts --dry-run`. It handles enums, decorators, JSX, and tsconfig `paths`, so do not add `tsx` or `ts-node` to run scripts. `vpx --watch <file>` reruns the file when a file it uses changes, in place of `tsx watch`. `vp node <file>` runs plain Node.js.

## Tool Versions

Run `vp toolchain` to show versions and relationships in the active Vite+
release. Add a tool name to select part of the graph. For example, run
`vp toolchain vite`. Use `--global` to ignore the local `vite-plus` package. Use
`vp why <package>` to show the package-manager dependency graph.

## Review Checklist

- [ ] Run `vp install` after pulling remote changes and before getting started.
- [ ] Run `vp check` and `vp test` to format, lint, type check and test changes.
- [ ] Check if there are `vite.config.ts` tasks or `package.json` scripts necessary for validation, run via `vp run <script>`.
- [ ] If setup, runtime, or package-manager behavior looks wrong, run `vp env doctor` and include its output when asking for help.

<!--VITE PLUS END-->
