import { groupBy, orderBy, sumBy } from 'es-toolkit'
import { match, P } from 'ts-pattern'
import { z } from 'zod'

export const drydockContainerSchema = z.object({
	id: z.string(),
	name: z.string(),
	displayName: z.string().optional(),
	displayIcon: z.string().optional(),
	watcher: z.string().optional(),
	agent: z.string().nullish(),
	updateAvailable: z.boolean().nullish(),
	updateKind: z
		.object({
			kind: z.string(),
			semverDiff: z.string().optional(),
			remoteValue: z.string().nullish(),
		})
		.nullish(),
	result: z.object({ tag: z.string().optional(), link: z.string().optional() }).nullish(),
	error: z.object({ message: z.string() }).nullish(),
	security: z
		.object({
			scan: z
				.object({
					status: z.enum(['passed', 'blocked', 'error']),
					summary: z.object({
						critical: z.number(),
						high: z.number(),
						medium: z.number(),
						low: z.number(),
						unknown: z.number(),
					}),
				})
				.nullish()
				.catch(null),
		})
		.nullish(),
})

// Older Drydock releases return a bare array; current releases wrap it in data.
export const drydockResponseSchema = z.union([
	z.array(drydockContainerSchema),
	z.object({ data: z.array(drydockContainerSchema) }).transform(response => response.data),
])

export type DrydockContainer = z.infer<typeof drydockContainerSchema>

const SELFHST_ICONS_URL = 'https://cdn.jsdelivr.net/gh/selfhst/icons/webp'
const HOMARR_ICONS_URL = 'https://cdn.jsdelivr.net/gh/homarr-labs/dashboard-icons/svg'
const SIMPLE_ICONS_URL = 'https://cdn.jsdelivr.net/npm/simple-icons@16.21.0/icons'

export const getContainerIconUrl = (displayIcon: string | undefined): string | null => {
	const icon = displayIcon?.trim()
	if (icon == null || icon.length === 0) return null
	if (/^https?:\/\//i.test(icon)) return icon

	const providerMatch = icon.match(/^(sh|hl|si)[:-](.+)$/i)
	if (!providerMatch) return null

	const provider = providerMatch[1].toLowerCase()
	const slug = encodeURIComponent(providerMatch[2].trim())

	return match(provider)
		.with('sh', () => `${SELFHST_ICONS_URL}/${slug}.webp`)
		.with('hl', () => `${HOMARR_ICONS_URL}/${slug}.svg`)
		.with('si', () => `${SIMPLE_ICONS_URL}/${slug}.svg`)
		.otherwise(() => null)
}

export const getRowStatus = (container: DrydockContainer): 'upToDate' | 'update' | 'unknown' | 'error' => {
	if (container.error != null) return 'error'
	if (container.updateAvailable === true) return 'update'
	if (container.updateAvailable === false) return 'upToDate'
	return 'unknown'
}

export const getUpdateType = (container: DrydockContainer) => {
	if (container.updateAvailable !== true) return null

	return match(container.updateKind)
		.with({ kind: 'digest' }, () => 'digest' as const)
		.with({ kind: 'tag', semverDiff: P.union('major', 'minor', 'patch') }, ({ semverDiff }) => semverDiff)
		.otherwise(() => 'other' as const)
}

const getSeverity = (container: DrydockContainer) => {
	if (container.error != null) return 0

	return match(getUpdateType(container))
		.with('major', () => 1)
		.with('minor', () => 2)
		.with('patch', () => 3)
		.with('digest', () => 4)
		.with('other', () => 5)
		.with(null, () => (getRowStatus(container) === 'unknown' ? 6 : 7))
		.exhaustive()
}

export const sortBySeverity = (containers: DrydockContainer[]) =>
	[...containers].sort((left, right) => {
		const severity = getSeverity(left) - getSeverity(right)
		if (severity !== 0) return severity

		const leftName = (left.displayName ?? '').trim() || left.name
		const rightName = (right.displayName ?? '').trim() || right.name
		return leftName.localeCompare(rightName)
	})

const GROUP_LABELS = {
	major: 'Major',
	minor: 'Minor',
	patch: 'Patch',
	digest: 'Digest',
	other: 'Other',
	unresolved: 'Unknown',
	upToDate: 'Up to date',
} as const

type ContainerGroupKey = keyof typeof GROUP_LABELS

const GROUP_ORDER: ContainerGroupKey[] = ['major', 'minor', 'patch', 'digest', 'other', 'unresolved', 'upToDate']

const getContainerGroup = (container: DrydockContainer): ContainerGroupKey => {
	if (container.error != null) return 'unresolved'

	const updateType = getUpdateType(container)
	if (updateType != null) return updateType

	return getRowStatus(container) === 'unknown' ? 'unresolved' : 'upToDate'
}

export const getSecuritySummary = (container: DrydockContainer) => {
	const scan = container.security?.scan
	return scan != null && scan.status !== 'error' ? scan.summary : null
}

type SecurityFinding = {
	container: DrydockContainer
	summary: NonNullable<ReturnType<typeof getSecuritySummary>>
}

export const getSecurityOverview = (containers: DrydockContainer[]) => {
	const scanned = containers.flatMap(container => {
		const summary = getSecuritySummary(container)
		return summary == null ? [] : [{ container, summary }]
	})
	const affected = scanned.filter(({ summary }) => sumBy(Object.values(summary), count => count) > 0)

	return {
		affected: orderBy(
			affected,
			[(finding: SecurityFinding) => finding.summary.critical, finding => finding.summary.high],
			['desc', 'desc'],
		),
		vulnerabilities: sumBy(scanned, ({ summary }) => sumBy(Object.values(summary), count => count)),
		critical: affected.some(({ summary }) => summary.critical > 0),
	}
}

export const groupContainersBySeverity = (containers: DrydockContainer[]) => {
	const groups = groupBy(containers, getContainerGroup)
	return GROUP_ORDER.flatMap(key => {
		const group = groups[key]
		return group != null ? [{ key, label: GROUP_LABELS[key], containers: group }] : []
	})
}

export const getMetrics = (containers: DrydockContainer[]) => ({
	monitored: containers.length,
	upToDate: containers.filter(container => getRowStatus(container) === 'upToDate').length,
	updates: containers.filter(container => container.updateAvailable === true).length,
	unknown: containers.filter(container => ['unknown', 'error'].includes(getRowStatus(container))).length,
})
