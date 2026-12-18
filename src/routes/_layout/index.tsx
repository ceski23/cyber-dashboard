import { Widget } from '#components/widget'
import { flattenDashboardWidgets } from '#lib/config/dashboardItems'
import { configMiddleware } from '#lib/config/middleware'
import type { DashboardGroup, DashboardItem, DashboardStack } from '#lib/config/schema'
import type { WidgetType } from '#widgets'
import { widgets as widgetsDefs } from '#widgets'
import { createFileRoute } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { assignInlineVars } from '@vanilla-extract/dynamic'
import { isNotNil, withTimeout } from 'es-toolkit'
import { ms } from 'ms'
import { match, P } from 'ts-pattern'
import * as styles from './-components/index.css'

type PublicDashboardItem =
	| WidgetType
	| (Omit<DashboardGroup, 'widgets'> & { widgets: PublicDashboardItem[] })
	| (Omit<DashboardStack, 'widgets'> & { widgets: PublicDashboardItem[] })

const fetchData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.handler(async ({ context: { config, configVersion } }) => {
		const prepareItems = (items: DashboardItem[], parentPath = ''): PublicDashboardItem[] =>
			items.map((item, index) => {
				const path = parentPath ? `${parentPath}.widgets.${index}` : `${index}`

				if ('widgets' in item) {
					return { ...item, widgets: prepareItems(item.widgets, path) }
				}

				return {
					...item,
					// @ts-expect-error Registry lookup loses the correlation between widget type and options.
					options: widgetsDefs[item.type].publicOptions(item.options),
					widgetRef: { path, version: configVersion },
				} as WidgetType
			})

		return { version: configVersion, widgets: prepareItems(config.widgets) }
	})

const getDashboardItemKey = (_item: PublicDashboardItem, index: number) => `item-${index}`

const DashboardItemView = ({ definition }: { definition: PublicDashboardItem }) =>
	match(definition)
		.with({ type: 'stack' }, stack => (
			<div
				className={[styles.stack, styles.gridItem]}
				style={assignInlineVars({ [styles.gridItemSpanVar]: String(stack.columns) })}
			>
				{stack.widgets.map((widgetDef, index) => (
					<DashboardItemView
						key={getDashboardItemKey(widgetDef, index)}
						definition={widgetDef}
					/>
				))}
			</div>
		))
		.with({ widgets: P._ }, group => {
			const cols = group.columns ?? 1

			return (
				<div
					className={[styles.group, styles.gridItem]}
					style={assignInlineVars({ [styles.gridItemSpanVar]: String(cols) })}
				>
					{isNotNil(group.name) && (
						<div className={styles.groupHeader}>
							<span className={styles.groupLabel}>{group.name}</span>
							<div className={styles.groupRule} />
						</div>
					)}
					<div
						className={styles.groupWidgets}
						style={assignInlineVars({ [styles.groupColsVar]: String(cols) })}
					>
						{group.widgets.map((widgetDef, index) => (
							<DashboardItemView
								key={getDashboardItemKey(widgetDef, index)}
								definition={widgetDef}
							/>
						))}
					</div>
				</div>
			)
		})
		.otherwise(widget => (
			<div
				className={styles.gridItem}
				style={assignInlineVars({ [styles.gridItemSpanVar]: String(widget.columns) })}
			>
				<Widget definition={widget} />
			</div>
		))

const DashboardPage = () => {
	const dashboard = Route.useLoaderData()

	return (
		<div className={styles.page}>
			<div className={styles.grid}>
				{dashboard.widgets.map((definition, index) => (
					<DashboardItemView
						key={`${dashboard.version}-${getDashboardItemKey(definition, index)}`}
						definition={definition}
					/>
				))}
			</div>
		</div>
	)
}

export const Route = createFileRoute('/_layout/')({
	loader: async ({ context }) => {
		const { widgets, version } = await fetchData()
		const prefetchPromises = flattenDashboardWidgets<WidgetType>(widgets)
			.flatMap(widget => {
				const widgetDef = widgetsDefs[widget.type]
				// @ts-expect-error should be correct based on the loader definition in the widget definitions.
				return widgetDef.loader?.(context.queryClient, widget.options, widget.widgetRef)
			})
			.filter(isNotNil)
			.map(promise => withTimeout(() => promise, ms('1s')))

		await Promise.allSettled(prefetchPromises)

		return {
			widgets,
			version,
		}
	},
	component: DashboardPage,
})
