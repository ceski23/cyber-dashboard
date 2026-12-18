import { StaleDashboardConfigError } from '#lib/config/staleConfig'
import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { createRouter } from '@tanstack/react-router'
import { setupRouterSsrQueryIntegration } from '@tanstack/react-router-ssr-query'
import { routeTree } from './routeTree.gen'

export const getRouter = () => {
	let refreshing = false
	const onStaleConfig = (error: Error) => {
		if (!(error instanceof StaleDashboardConfigError) || refreshing) return

		refreshing = true
		void router
			.invalidate({ sync: true })
			.then(() => {
				if (router.state.matches.some(match => match.status === 'error')) window.location.reload()
			})
			.catch(() => window.location.reload())
			.finally(() => {
				refreshing = false
			})
	}

	const queryClient = new QueryClient({
		queryCache: new QueryCache({ onError: onStaleConfig }),
		mutationCache: new MutationCache({ onError: onStaleConfig }),
		defaultOptions: {
			queries: {
				staleTime: 60 * 1000,
				retry: (failureCount, error) =>
					!import.meta.env.SSR && !(error instanceof StaleDashboardConfigError) && failureCount < 3,
			},
		},
	})

	const router = createRouter({
		routeTree,
		context: {
			queryClient,
		},
		defaultPreload: 'intent',
	})

	setupRouterSsrQueryIntegration({ router, queryClient })

	return router
}
