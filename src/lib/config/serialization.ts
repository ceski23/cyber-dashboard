import { ConfigError } from '#lib/config/configError'
import { createSerializationAdapter } from '@tanstack/react-router'
import { StaleDashboardConfigError } from './staleConfig'

export const staleDashboardConfigErrorAdapter = createSerializationAdapter({
	key: 'StaleDashboardConfigError',
	test: (value): value is StaleDashboardConfigError => value instanceof StaleDashboardConfigError,
	toSerializable: () => null,
	fromSerializable: () => new StaleDashboardConfigError(),
})

export const configErrorAdapter = createSerializationAdapter({
	key: 'ConfigError',
	test: (value): value is ConfigError => value instanceof ConfigError,
	toSerializable: ({ message, formatted }: ConfigError) => ({
		message,
		formatted,
	}),
	fromSerializable: ({ message, formatted }) => {
		const error = Object.create(ConfigError.prototype) as ConfigError
		error.message = message
		error.formatted = formatted
		error.name = 'ConfigError'

		return error
	},
})
