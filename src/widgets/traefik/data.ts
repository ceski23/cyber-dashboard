import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { defaultServiceApiClient } from '#lib/utils/api'
import { createLoggingMiddleware } from '#lib/utils/logger'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'

const traefikStatSchema = z.object({
	total: z.number(),
	warnings: z.number(),
	errors: z.number(),
})

const traefikOverviewSchema = z.object({
	http: z.object({
		routers: traefikStatSchema,
		services: traefikStatSchema,
		middlewares: traefikStatSchema,
	}),
})

export type TraefikStat = z.infer<typeof traefikStatSchema>

const fetchTraefikData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'traefik'])])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { url: baseUrl },
		} = resolveWidget(config.widgets, data, 'traefik')
		const { signal } = getRequest()
		const overview = await defaultServiceApiClient
			.get('api/overview', {
				prefixUrl: baseUrl,
				signal,
			})
			.json()
			.then(raw => traefikOverviewSchema.parse(raw))

		return {
			routers: overview.http.routers,
			services: overview.http.services,
			middlewares: overview.http.middlewares,
		}
	})

export const traefikDataQuery = (widgetRef: WidgetReference, refreshInterval: number) =>
	queryOptions({
		queryKey: ['traefikData', widgetRef] as const,
		queryFn: ({ signal }) => fetchTraefikData({ data: widgetRef, signal }),
		refetchInterval: refreshInterval,
	})
