type ItemTree<TWidget> = TWidget | { widgets: ItemTree<TWidget>[] }

export const flattenDashboardWidgets = <TWidget extends { type: string }>(items: ItemTree<TWidget>[]): TWidget[] =>
	items.flatMap(item => ('widgets' in item ? flattenDashboardWidgets(item.widgets) : [item]))
