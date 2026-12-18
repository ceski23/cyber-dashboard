import { Card } from '#components/card'
import { configMiddleware } from '#lib/config/middleware'
import { resolveWidget, widgetReferenceSchema, type WidgetReference } from '#lib/config/widgetReference'
import { queryOptions, useQuery } from '@tanstack/react-query'
import { createServerFn } from '@tanstack/react-start'
import { assignInlineVars } from '@vanilla-extract/dynamic'
import { HardDriveIcon } from 'lucide-react'
import { OSUtils } from 'node-os-utils'
import prettyBytes from 'pretty-bytes'
import { match } from 'ts-pattern'
import { defineWidget } from '../helpers'
import { storageUsedOptions } from './schema'
import { storageVar, styles } from './style.css'

export type StorageData = {
	usage: number
	size: number
}

export const fetchStorageData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.inputValidator(widgetReferenceSchema)
	.handler(async ({ data, context: { config } }) => {
		const {
			options: { drive },
		} = resolveWidget(config.widgets, data, 'storage-used')
		const osutils = new OSUtils()
		const diskUsage = await osutils.disk.usageByMountPoint(drive)

		if (!diskUsage.success) {
			throw new Error(`Failed to fetch storage data for drive ${drive}: ${diskUsage.error.message}`, {
				cause: diskUsage.error,
			})
		}

		if (diskUsage.data === null) {
			throw new Error(`No storage data available for drive ${drive}`)
		}

		return {
			usage: diskUsage.data.used.bytes,
			size: diskUsage.data.total.bytes,
		}
	})

export const storageDataQuery = (widgetRef: WidgetReference) =>
	queryOptions({
		queryKey: ['storageData', widgetRef] as const,
		queryFn: () => fetchStorageData({ data: widgetRef }),
	})

export const storageUsed = defineWidget({
	type: 'storage-used',
	optionsSchema: storageUsedOptions,
	publicOptions: ({ drive }) => ({ drive }),
	loader: async (queryClient, _options, widgetRef) => {
		await queryClient.prefetchQuery(storageDataQuery(widgetRef))
	},
	Component: ({ options: { drive }, columns, widgetRef }) => {
		const storageQuery = useQuery(storageDataQuery(widgetRef))
		const usage = storageQuery.data?.usage ?? 0
		const totalSize = storageQuery.data?.size ?? 0
		const usageFraction = totalSize === 0 ? 0 : usage / totalSize
		const usagePercentValue = Math.round(usageFraction * 100)
		const usagePercent = String(usagePercentValue)

		const statusConfig = (() => {
			if (storageQuery.isPending) return { status: 'pending' as const }
			if (usageFraction >= 0.9) return { status: 'danger' as const }
			if (usageFraction >= 0.7) return { status: 'warning' as const }
			return { status: 'normal' as const }
		})()

		if (storageQuery.isError) {
			throw new Error(`Failed to fetch storage data: ${storageQuery.error.message}`)
		}

		return (
			<Card.Root
				className={styles.root}
				tone={match(statusConfig.status)
					.with('normal', () => 'default' as const)
					.with('pending', () => 'default' as const)
					.otherwise(status => status)}
				style={{ gridColumn: `span ${columns ?? 1}` }}
			>
				<div className={styles.glow({ status: statusConfig.status })} />
				<Card.Content
					className={styles.content}
					padding="lg"
				>
					<Card.Header
						icon={<HardDriveIcon size={16} />}
						label={drive}
					>
						<span
							className={styles.meta}
							style={{ visibility: totalSize > 0 ? 'visible' : 'hidden' }}
						>
							{prettyBytes(usage, { binary: true })} / {prettyBytes(totalSize, { binary: true })}
						</span>
					</Card.Header>
					<div className={styles.bottom}>
						<span
							className={styles.value}
							style={assignInlineVars({ [storageVar]: usagePercent })}
						/>
						<div className={styles.progressTrack}>
							<div
								className={styles.progressBar({ status: statusConfig.status })}
								style={{ width: `${usagePercentValue}%` }}
							/>
						</div>
					</div>
				</Card.Content>
			</Card.Root>
		)
	},
})
