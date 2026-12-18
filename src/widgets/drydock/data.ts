import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { defaultServiceApiClient } from '#lib/utils/api'
import { createLoggingMiddleware } from '#lib/utils/logger'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'
import type { drydockOptions } from './schema'
import { drydockResponseSchema, getMetrics, sortBySeverity } from './utils'

export type DrydockApiError = { error: string }
export type DrydockQueryError = DrydockApiError | Error

const getHeaders = (auth: z.infer<typeof drydockOptions>['options']['auth']) => {
	if (auth == null) return undefined

	const authorization =
		'apiKey' in auth
			? `Bearer ${auth.apiKey}`
			: `Basic ${Buffer.from(`${auth.username}:${auth.password}`).toString('base64')}`

	return { Authorization: authorization }
}

const fetchDrydockData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'drydock'])])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { url: baseUrl, auth },
		} = resolveWidget(config.widgets, data, 'drydock')
		const { signal } = getRequest()
		const response = await defaultServiceApiClient.get('api/v1/containers', {
			prefixUrl: baseUrl,
			headers: getHeaders(auth),
			searchParams: { limit: 0 },
			signal,
			throwHttpErrors: false,
		})
		if (!response.ok) throw await response.json<DrydockApiError>()
		const containers = sortBySeverity(drydockResponseSchema.parse(await response.json()))

		return {
			containers,
			metrics: getMetrics(containers),
		}
	})

export const refreshDrydockData = createServerFn({ method: 'POST' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'drydock', 'refresh'])])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { url: baseUrl, auth },
		} = resolveWidget(config.widgets, data, 'drydock')
		const { signal } = getRequest()
		const response = await defaultServiceApiClient.post('api/v1/containers/watch', {
			prefixUrl: baseUrl,
			headers: getHeaders(auth),
			timeout: false,
			signal,
			throwHttpErrors: false,
		})
		if (!response.ok) throw await response.json<DrydockApiError>()
	})

export const drydockDataQuery = (widgetRef: WidgetReference, refreshInterval: number) =>
	queryOptions<Awaited<ReturnType<typeof fetchDrydockData>>, DrydockQueryError>({
		queryKey: ['drydockData', widgetRef] as const,
		queryFn: ({ signal }) => fetchDrydockData({ data: widgetRef, signal }),
		refetchInterval: refreshInterval,
	})
