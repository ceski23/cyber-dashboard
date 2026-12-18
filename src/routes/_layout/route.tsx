import { OpenLinksInNewTabContext } from '#components/dashboardLink'
import { ErrorCard } from '#components/errorCard'
import { flattenDashboardWidgets } from '#lib/config/dashboardItems'
import { configMiddleware } from '#lib/config/middleware'
import type { DashboardWidget } from '#lib/config/schema'
import { widgets as widgetsDefs } from '#widgets'
import { createFileRoute, Outlet } from '@tanstack/react-router'
import { createServerFn } from '@tanstack/react-start'
import { groupBy } from 'es-toolkit'
import { Header } from './-components/Header'

const getData = createServerFn({ method: 'GET' })
	.middleware([configMiddleware])
	.handler(
		({
			context: {
				config: { title, baseUrl, widgets, openLinksInNewTab },
			},
		}) => {
			const links = groupBy(
				flattenDashboardWidgets<DashboardWidget>(widgets).flatMap(widget => {
					const widgetDef = widgetsDefs[widget.type]
					// @ts-expect-error Registry lookup loses the correlation between widget type and options.
					return widgetDef.provideLinks?.(widget.options) ?? []
				}),
				link => link.type,
			)

			return {
				title,
				baseUrl,
				links,
				openLinksInNewTab,
			}
		},
	)

const Layout = () => {
	const { title, links, openLinksInNewTab } = Route.useLoaderData()

	return (
		<OpenLinksInNewTabContext value={openLinksInNewTab}>
			<Header
				title={title}
				links={links}
			/>
			<Outlet />
		</OpenLinksInNewTabContext>
	)
}

export const Route = createFileRoute('/_layout')({
	component: Layout,
	loader: async () => await getData(),
	head: ({ loaderData }) => ({
		meta: loaderData ? [{ title: loaderData.title }] : [],
	}),
	errorComponent: ErrorCard,
})
