import { get } from 'es-toolkit/compat'
import { z } from 'zod'
import type { DashboardItem, DashboardWidget } from './schema'

export const widgetReferenceSchema = z.strictObject({
	path: z.string().regex(/^\d+(?:\.widgets\.\d+)*$/),
	version: z.string(),
})

export type WidgetReference = z.infer<typeof widgetReferenceSchema>

export const resolveWidget = <TType extends DashboardWidget['type']>(
	items: DashboardItem[],
	reference: WidgetReference,
	type: TType,
): Extract<DashboardWidget, { type: TType }> => {
	const item = get(items, reference.path) as DashboardItem | undefined

	if (item === undefined || 'widgets' in item || item.type !== type) {
		throw new Error('Invalid widget reference')
	}

	return item as Extract<DashboardWidget, { type: TType }>
}
