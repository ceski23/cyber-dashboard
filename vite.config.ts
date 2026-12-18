import { readFileSync } from 'node:fs'
import { devtools } from '@tanstack/devtools-vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import { vanillaExtractPlugin } from '@vanilla-extract/vite-plugin'
import viteReact from '@vitejs/plugin-react'
import favicons from 'favigo/vite'
import { nitro } from 'nitro/vite'
import circleDependency from 'vite-plugin-circular-dependency'
import { defineConfig } from 'vite-plus'

const packageJson = JSON.parse(readFileSync(new URL('./package.json', import.meta.url), 'utf8')) as {
	dependencies?: Record<string, string>
}

// Grouping @tanstack/react-start recursively captures start-client-core and collapses the client entry into vendor.
const excludedVendorPackages = new Set(['react', 'react-dom', '@tanstack/react-start'])
const vendorPackages = Object.keys(packageJson.dependencies ?? {})
	.filter(packageName => !excludedVendorPackages.has(packageName))
	.map(packageName => RegExp.escape(packageName))
	.join('|')

const config = defineConfig({
	staged: {
		'*': 'vp check --no-error-on-unmatched-pattern',
	},
	fmt: {
		arrowParens: 'avoid',
		bracketSameLine: false,
		bracketSpacing: true,
		endOfLine: 'lf',
		jsxSingleQuote: false,
		objectWrap: 'preserve',
		printWidth: 120,
		semi: false,
		quoteProps: 'as-needed',
		singleAttributePerLine: true,
		singleQuote: true,
		tabWidth: 4,
		trailingComma: 'all',
		useTabs: true,
		ignorePatterns: ['src/routeTree.gen.ts', '.output', 'CHANGELOG.md'],
		sortImports: {
			newlinesBetween: false,
			groups: [['side_effect'], ['builtin'], ['internal'], ['external'], ['parent'], ['sibling'], ['index']],
		},
		sortPackageJson: false,
	},
	lint: {
		// extends: ['plugin:react/recommended', 'plugin:react-hooks/recommended'],
		plugins: ['react', 'react-perf', 'typescript'],
		ignorePatterns: ['src/components/ui/*'],
		rules: {
			'typescript/consistent-type-definitions': ['error', 'type'],
			'arrow-body-style': ['error', 'as-needed'],
			'func-style': ['error', 'expression'],
			'typescript/strict-boolean-expressions': ['error'],
		},
		options: {
			typeAware: true,
			typeCheck: true,
		},
	},
	envPrefix: 'PUBLIC_',
	plugins: [
		favicons({
			source: './src/assets/icon.svg',
			configuration: {
				appName: 'Cyber Dashboard',
				appShortName: 'Cyber Dashboard',
				background: '#101117',
				theme_color: '#101117',
			},
		}),
		devtools({
			enhancedLogs: {
				enabled: false,
			},
			consolePiping: {
				enabled: false,
			},
		}),
		vanillaExtractPlugin(),
		tanstackStart(),
		nitro({ preset: 'bun' }),
		viteReact(),
		circleDependency(),
	],
	optimizeDeps: {
		exclude: ['cpu-features', 'ssh2'],
	},
	environments: {
		client: {
			build: {
				rolldownOptions: {
					output: {
						codeSplitting: {
							groups: [
								{
									name: 'react',
									test: /node_modules[\\/](?:react|react-dom)[\\/]/,
								},
								{
									name: 'vendor',
									test: new RegExp(`node_modules[\\\\/](?:${vendorPackages})[\\\\/]`),
								},
							],
						},
					},
				},
			},
		},
	},
})

export default config
