import { createHash } from 'node:crypto'
import { getLogger } from '#lib/utils/logger'
import { createServerFn, createServerOnlyFn } from '@tanstack/react-start'
import { EnvProvider, ConfigLoader, JsoncProvider, JsonProvider, YamlProvider } from './configLoader'
import { configSchema, type DashboardConfig } from './schema'

const logger = getLogger(['config'])

const configKey = Symbol.for('dashboardConfig')

// oxlint-disable-next-line no-shadow-restricted-names
declare const globalThis: {
	[configKey]?: { config: DashboardConfig; version: string }
}

const configLoader = new ConfigLoader()
	.merge(new JsonProvider('config.json'))
	.merge(new JsoncProvider('config.jsonc'))
	.merge(new YamlProvider('config.yaml'))
	.merge(new YamlProvider('config.yml'))
	.merge(new EnvProvider('CONFIG_'))

export const getConfigSnapshot = createServerOnlyFn(async (force: boolean = false) => {
	if (force || !globalThis[configKey]) {
		const config = await configLoader.extract(configSchema)
		globalThis[configKey] = {
			config,
			version: createHash('sha256').update(JSON.stringify(config)).digest('hex'),
		}
		logger.info('Config loaded')
	}

	return globalThis[configKey]
})

export const getConfig = createServerOnlyFn(async (force: boolean = false) => {
	const { config } = await getConfigSnapshot(force)
	return config
})

export const reloadConfigFn = createServerFn({ method: 'POST' }).handler(async () => {
	logger.info('Reloading config')
	await getConfig(true)
})

export { type DashboardConfig } from './schema'
