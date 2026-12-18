import { configMiddleware } from '#lib/config/middleware'
import { createLoggingMiddleware } from '#lib/utils/logger'
import { experimental_streamedQuery, queryOptions, skipToken } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { isNil } from 'es-toolkit'
import { z } from 'zod'
import { streamDockerStatus } from './docker'
import { streamGatusStatus } from './gatus'
import { streamPingStatus } from './ping'

export type ServiceStatus = {
	service: string
	status: 'available' | 'unavailable' | 'pending' | 'unknown'
	label: string
}

export const streamStatus = createServerFn({ method: 'GET' })
	.middleware([configMiddleware, createLoggingMiddleware(['status'])])
	.validator(
		z.object({
			provider: z.string(),
		}),
	)
	.handler(async function* ({ data: { provider }, context: { config } }) {
		const providerOptions = config.statusProviders?.[provider]

		if (!providerOptions) {
			throw new Error(`No status provider configuration found with name: ${provider}`)
		}

		switch (providerOptions.type) {
			case 'docker':
				yield* streamDockerStatus(providerOptions)
				break
			case 'gatus':
				yield* streamGatusStatus(providerOptions)
				break
			case 'ping':
				yield* streamPingStatus(providerOptions)
				break
			default:
				providerOptions satisfies never
				throw new Error(`Unsupported status provider type`)
		}
	})

export const serviceStatusQuery = (provider?: string, serviceId?: string) =>
	queryOptions({
		queryKey: ['servicesStatus', provider],
		queryFn:
			isNil(provider) || isNil(serviceId)
				? skipToken
				: experimental_streamedQuery({
						initialValue: [] as ServiceStatus[],
						reducer: (_prev, next: ServiceStatus[]) => next,
						streamFn: ({ signal }) => streamStatus({ data: { provider }, signal }),
					}),
		select: (services: ServiceStatus[]) => {
			const service = services.find(({ service }) => service === serviceId)

			if (!service) {
				throw new Error(`Service with id "${serviceId}" not found in provider "${provider}"`)
			}

			return service
		},
	})
