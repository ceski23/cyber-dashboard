import { configErrorAdapter, staleDashboardConfigErrorAdapter } from '#lib/config/serialization'
import { createCsrfMiddleware, createStart } from '@tanstack/react-start'

const csrfMiddleware = createCsrfMiddleware({
	filter: ctx => ctx.handlerType === 'serverFn',
})

export const startInstance = createStart(() => ({
	defaultSsr: true,
	requestMiddleware: [csrfMiddleware],
	serializationAdapters: [configErrorAdapter, staleDashboardConfigErrorAdapter],
}))
