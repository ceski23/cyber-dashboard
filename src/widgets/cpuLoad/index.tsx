import { Card } from '#components/card'
import { SvgAreaChart } from '#components/svgAreaChart'
import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { vars } from '#theme.css'
import { experimental_streamedQuery, queryOptions, useQuery } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { getRequest } from '@tanstack/react-start/server'
import { assignInlineVars } from '@vanilla-extract/dynamic'
import { CpuIcon } from 'lucide-react'
import { CircularBuffer } from 'mnemonist'
import { OSUtils } from 'node-os-utils'
import { defineWidget } from '../helpers'
import { cpuLoadOptions } from './schema'
import { loadVar, styles } from './style.css'

export type CpuData = {
	usage: number
	cores: number
	timestamp: number
}

const ITEMS_LIMIT = 10

const readCpuData = async (osutils: OSUtils): Promise<CpuData> => {
	const cpuUsage = await osutils.cpu.usage()

	if (!cpuUsage.success) {
		throw new Error(`Failed to fetch CPU usage data: ${cpuUsage.error.message}`, { cause: cpuUsage.error })
	}

	const cores = osutils.cpu.count()

	return {
		usage: cpuUsage.data / 100,
		cores: typeof cores === 'number' ? cores : 0,
		timestamp: Date.now(),
	}
}

export const fetchCpuDataSnapshot = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.validator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { refreshInterval: interval },
		} = resolveWidget(config.widgets, data, 'cpu-load')
		const osutils = new OSUtils({
			cacheEnabled: true,
			cacheTTL: interval,
		})

		return await readCpuData(osutils)
	})

export const streamCpuData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.validator(widgetReferenceSchema)
	.handler(async function* ({ data, context: { config } }) {
		const {
			options: { refreshInterval: interval },
		} = resolveWidget(config.widgets, data, 'cpu-load')
		const { signal } = getRequest()
		const cache = new CircularBuffer<CpuData>(Array, ITEMS_LIMIT)
		const osutils = new OSUtils({
			cacheEnabled: true,
			cacheTTL: interval,
		})

		while (!signal.aborted) {
			cache.push(await readCpuData(osutils))

			yield Array.from(cache)

			await Bun.sleep(interval)
		}
	})

const initialCpuData: CpuData = {
	usage: 0,
	cores: 0,
	timestamp: Date.now(),
}

const cpuDataQueryKey = (widgetRef: WidgetReference) => ['cpuData', widgetRef] as const

const streamCpuDataQuery = (widgetRef: WidgetReference) =>
	queryOptions({
		queryKey: cpuDataQueryKey(widgetRef),
		queryFn: experimental_streamedQuery({
			initialValue: [initialCpuData],
			refetchMode: 'append',
			reducer: (_, chunk: CpuData[]) => chunk.filter(Boolean),
			streamFn: ({ signal }) => streamCpuData({ signal, data: widgetRef }),
		}),
		select: (data: CpuData[]) => [initialCpuData, ...data].slice(-ITEMS_LIMIT),
		staleTime: 0,
	})

export const cpuLoad = defineWidget({
	type: 'cpu-load',
	optionsSchema: cpuLoadOptions,
	publicOptions: ({ showGraph }) => ({ showGraph }),
	loader: async (queryClient, _options, widgetRef) => {
		const snapshot = await fetchCpuDataSnapshot({ data: widgetRef })
		queryClient.setQueryData<CpuData[]>(cpuDataQueryKey(widgetRef), [snapshot])
	},
	Component: ({ options: { showGraph }, columns, widgetRef }) => {
		const { data, error } = useQuery(streamCpuDataQuery(widgetRef))
		const currentLoad = data?.at(-1)?.usage ?? 0
		const currentLoadPercent = currentLoad
			.toLocaleString(undefined, { maximumFractionDigits: 0, style: 'percent' })
			.slice(0, -1)
		const currentCores = data?.at(-1)?.cores ?? 0
		const statusConfig = (() => {
			if (currentLoad >= 0.9) return { status: 'danger' as const, color: vars.color.red[500] }
			if (currentLoad >= 0.7) return { status: 'warning' as const, color: vars.color.amber[500] }
			return { status: 'normal' as const, color: vars.color.neutral[500] }
		})()

		if (error) {
			throw new Error(`Failed to fetch CPU data: ${error.message}`)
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
							values={data?.map(item => item.usage * 100) ?? []}
						/>
					</div>
				)}
				<Card.Content
					className={styles.content}
					padding="lg"
				>
					<Card.Header
						icon={<CpuIcon size={16} />}
						label="CPU Load"
					>
						<span
							className={styles.meta}
							style={{ visibility: currentCores > 0 ? 'visible' : 'hidden' }}
						>
							{currentCores} Cores
						</span>
					</Card.Header>
					<span
						className={styles.value}
						style={assignInlineVars({ [loadVar]: currentLoadPercent })}
					/>
				</Card.Content>
			</Card.Root>
		)
	},
})
