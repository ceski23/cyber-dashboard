import { Card } from '#components/card'
import { SvgAreaChart } from '#components/svgAreaChart'
import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { vars } from '#theme.css'
import { experimental_streamedQuery, queryOptions, useQuery } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { assignInlineVars } from '@vanilla-extract/dynamic'
import { MemoryStickIcon } from 'lucide-react'
import { CircularBuffer } from 'mnemonist'
import { OSUtils } from 'node-os-utils'
import prettyBytes from 'pretty-bytes'
import { defineWidget } from '../helpers'
import { memoryUsedOptions } from './schema'
import { memoryVar, styles } from './style.css'

export type MemoryData = {
	used: number
	total: number
	timestamp: number
}

const ITEMS_LIMIT = 10

const readMemoryData = async (osutils: OSUtils): Promise<MemoryData> => {
	const memoryInfo = await osutils.memory.info()

	if (!memoryInfo.success) {
		throw new Error(`Failed to fetch memory data: ${memoryInfo.error.message}`, { cause: memoryInfo.error })
	}

	return {
		used: memoryInfo.data.used.bytes,
		total: memoryInfo.data.total.bytes,
		timestamp: Date.now(),
	}
}

export const fetchMemoryDataSnapshot = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.validator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { refreshInterval: interval },
		} = resolveWidget(config.widgets, data, 'memory-used')
		const osutils = new OSUtils({
			cacheEnabled: true,
			cacheTTL: interval,
		})

		return await readMemoryData(osutils)
	})

export const streamMemoryData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.validator(widgetReferenceSchema)
	.handler(async function* ({ data, context: { config } }) {
		const {
			options: { refreshInterval: interval },
		} = resolveWidget(config.widgets, data, 'memory-used')
		const { signal } = getRequest()
		const cache = new CircularBuffer<MemoryData>(Array, ITEMS_LIMIT)
		const osutils = new OSUtils({
			cacheEnabled: true,
			cacheTTL: interval,
		})

		while (!signal.aborted) {
			cache.push(await readMemoryData(osutils))

			yield Array.from(cache)

			await Bun.sleep(interval)
		}
	})

const initialMemoryData: MemoryData = { used: 0, total: 0, timestamp: Date.now() }

const memoryDataQueryKey = (widgetRef: WidgetReference) => ['memoryData', widgetRef] as const

const streamMemoryDataQuery = (widgetRef: WidgetReference) =>
	queryOptions({
		queryKey: memoryDataQueryKey(widgetRef),
		queryFn: experimental_streamedQuery({
			initialValue: new Array<MemoryData>(),
			refetchMode: 'append',
			reducer: (_, chunk: MemoryData[]) => chunk.filter(Boolean),
			streamFn: ({ signal }) => streamMemoryData({ signal, data: widgetRef }),
		}),
		select: (data: MemoryData[]) => [initialMemoryData, ...data].slice(-ITEMS_LIMIT),
		staleTime: 0,
	})

export const memoryUsed = defineWidget({
	type: 'memory-used',
	optionsSchema: memoryUsedOptions,
	publicOptions: ({ showGraph }) => ({ showGraph }),
	loader: async (queryClient, _options, widgetRef) => {
		const snapshot = await fetchMemoryDataSnapshot({ data: widgetRef })
		queryClient.setQueryData<MemoryData[]>(memoryDataQueryKey(widgetRef), [snapshot])
	},
	Component: ({ options: { showGraph }, columns, widgetRef }) => {
		const { data, error } = useQuery(streamMemoryDataQuery(widgetRef))
		const currentUsed = ((data?.at(-1)?.used ?? 0) / 1024) * 1000
		const currentTotal = ((data?.at(-1)?.total ?? 0) / 1024) * 1000
		const usageFraction = currentTotal === 0 ? 0 : currentUsed / currentTotal
		const usagePercent = String(Math.round(usageFraction * 100))

		const statusConfig = (() => {
			if (usageFraction >= 0.9) return { status: 'danger' as const, color: vars.color.red[500] }
			if (usageFraction >= 0.7) return { status: 'warning' as const, color: vars.color.amber[500] }
			return { status: 'normal' as const, color: vars.color.neutral[500] }
		})()

		if (error) {
			throw new Error(`Failed to fetch memory data: ${error.message}`)
		}

		return (
			<Card.Root
				className={styles.root}
				tone={statusConfig.status === 'normal' ? 'default' : statusConfig.status}
				style={{ gridColumn: `span ${columns ?? 1}` }}
			>
				{showGraph && (
					<div className={styles.chartOverlay}>
						<SvgAreaChart
							color={statusConfig.color}
							values={data?.map(item => (item.total === 0 ? 0 : (item.used / item.total) * 100)) ?? []}
						/>
					</div>
				)}
				<Card.Content
					className={styles.content}
					padding="lg"
				>
					<Card.Header
						icon={<MemoryStickIcon size={16} />}
						label="Memory"
					>
						<span
							className={styles.meta}
							style={{ visibility: currentTotal > 0 ? 'visible' : 'hidden' }}
						>
							{prettyBytes(currentUsed)} / {prettyBytes(currentTotal)}
						</span>
					</Card.Header>
					<span
						className={styles.value}
						style={assignInlineVars({ [memoryVar]: usagePercent })}
					/>
				</Card.Content>
			</Card.Root>
		)
	},
})
