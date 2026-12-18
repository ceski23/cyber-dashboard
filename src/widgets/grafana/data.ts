import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { defaultServiceApiClient } from '#lib/utils/api'
import { createLoggingMiddleware } from '#lib/utils/logger'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { z } from 'zod'

const grafanaResponseSchema = z.object({
	status: z.string(),
	data: z.object({
		resultType: z.string(),
		result: z.array(
			z.object({
				metric: z.record(z.string(), z.string()),
				value: z.tuple([z.number(), z.string()]),
			}),
		),
	}),
})

const fetchGrafanaData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'grafana'])])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { grafanaUrl, datasourceUid, token, queries },
		} = resolveWidget(config.widgets, data, 'grafana')
		const { signal } = getRequest()
		const apiClient = defaultServiceApiClient.extend({
			prefixUrl: grafanaUrl,
			signal,
			headers: token !== undefined ? { Authorization: `Bearer ${token}` } : {},
		})

		const results = await Promise.all(
			queries.map(async ({ query, label, unit }) => {
				const response = await apiClient
					.get(`api/datasources/proxy/uid/${datasourceUid}/api/v1/query`, {
						searchParams: { query },
					})
					.json()
					.then(response => grafanaResponseSchema.parse(response))
				const [firstResult] = response.data.result

				if (firstResult === undefined) {
					return {
						label,
						unit,
						value: null,
					}
				}

				const rawValue = firstResult.value[1]
				const numericValue = Number.parseFloat(rawValue)

				return {
					label,
					unit,
					value: Number.isNaN(numericValue) ? null : numericValue,
				}
			}),
		)

		return results
	})

export const grafanaDataQuery = (widgetRef: WidgetReference, refreshInterval: number) =>
	queryOptions({
		queryKey: ['grafanaData', widgetRef] as const,
		queryFn: ({ signal }) => fetchGrafanaData({ data: widgetRef, signal }),
		refetchInterval: refreshInterval,
	})
