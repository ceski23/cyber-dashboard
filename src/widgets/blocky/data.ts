import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { defaultServiceApiClient } from '#lib/utils/api'
import { createLoggingMiddleware } from '#lib/utils/logger'
import { queryOptions } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { addSeconds } from 'date-fns'
import { isNotNil } from 'es-toolkit'
import { z } from 'zod'
import { parseQueryTotals } from './utils'

const blockingStatusSchema = z.object({
	enabled: z.boolean(),
	autoEnableInSec: z.number().min(0).optional(),
	disabledGroups: z.array(z.string()).optional(),
})

export const fetchBlockyData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'blocky'])])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { url: baseUrl },
		} = resolveWidget(config.widgets, data, 'blocky')
		const { signal } = getRequest()
		const apiClient = defaultServiceApiClient.extend({
			prefixUrl: baseUrl,
			signal,
		})

		const statusPromise = apiClient
			.get('api/blocking/status')
			.json()
			.then(raw => blockingStatusSchema.parse(raw))

		const metricsPromise = apiClient
			.get('metrics')
			.text()
			.catch(() => null)

		const [status, metricsText] = await Promise.all([statusPromise, metricsPromise])

		return {
			status,
			autoEnableAt: isNotNil(status.autoEnableInSec) ? addSeconds(new Date(), status.autoEnableInSec) : undefined,
			metrics: metricsText != null ? parseQueryTotals(metricsText) : null,
		}
	})

export const toggleBlocking = createServerFn({ method: 'POST' })
	.middleware([configMiddleware, createLoggingMiddleware(['widget', 'blocky', 'toggle'])])
	.inputValidator(z.strictObject({ widgetRef: widgetReferenceSchema, enable: z.boolean() }))
	.handler(async ({ data: { widgetRef, enable }, context: { config } }) => {
		const {
			options: { url: baseUrl },
		} = resolveWidget(config.widgets, widgetRef, 'blocky')
		const { signal } = getRequest()

		await defaultServiceApiClient.get(`api/blocking/${enable ? 'enable' : 'disable'}`, {
			prefixUrl: baseUrl,
			signal,
		})
	})

export const blockyDataQuery = (widgetRef: WidgetReference, refreshInterval: number) =>
	queryOptions({
		queryKey: ['blockyData', widgetRef] as const,
		queryFn: ({ signal }) => fetchBlockyData({ data: widgetRef, signal }),
		refetchInterval: refreshInterval,
	})
