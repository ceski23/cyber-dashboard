import { createMiddleware } from '@tanstack/react-start'
import { z } from 'zod'
import { StaleDashboardConfigError } from './staleConfig'
import { widgetReferenceSchema } from './widgetReference'
import { getConfigSnapshot } from './index'

export const configMiddleware = createMiddleware({ type: 'function' })
	.inputValidator(
		z
			.looseObject({
				version: z.string().optional(),
				widgetRef: widgetReferenceSchema.optional(),
			})
			.optional(),
	)
	.server(async ({ data, next }) => {
		const { config, version: configVersion } = await getConfigSnapshot()
		const reference = data?.widgetRef ?? data

		if (reference?.version !== undefined && reference.version !== configVersion) {
			throw new StaleDashboardConfigError()
		}

		return next({ context: { config, configVersion } })
	})
