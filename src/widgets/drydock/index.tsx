import { Badge } from '#components/badge'
import { Card } from '#components/card'
import { DashboardLink } from '#components/dashboardLink'
import { IconButton } from '#components/iconButton'
import { List } from '#components/list'
import { Skeleton } from '#components/skeleton'
import { Stat } from '#components/stat'
import { StyledTooltip } from '#components/tooltip'
import { vars } from '#theme.css'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import {
	ArrowDownIcon,
	ArrowUpIcon,
	CircleAlertIcon,
	CircleHelpIcon,
	ContainerIcon,
	MinusIcon,
	RefreshCwIcon,
} from 'lucide-react'
import { Fragment, useState } from 'react'
import { match } from 'ts-pattern'
import { badge } from '../../components/badge/style.css'
import { styles } from '../cup/style.css'
import { defineWidget } from '../helpers'
import { drydockDataQuery, refreshDrydockData, type DrydockQueryError } from './data'
import { drydockOptions } from './schema'
import * as rowStyles from './style.css'
import { getContainerIconUrl, getSecurityOverview, getUpdateType, groupContainersBySeverity } from './utils'

const DRYDOCK_ICON_URL = 'https://cdn.jsdelivr.net/gh/selfhst/icons/webp/drydock.webp'

const SECURITY_SEVERITIES = [
	{ key: 'critical', variant: 'error', Icon: CircleAlertIcon },
	{ key: 'high', variant: 'warning', Icon: ArrowUpIcon },
	{ key: 'medium', variant: 'warning', Icon: MinusIcon },
	{ key: 'low', variant: 'neutral', Icon: ArrowDownIcon },
	{ key: 'unknown', variant: 'neutral', Icon: CircleHelpIcon },
] as const

const ContainerRowIcon = ({ iconUrl }: { iconUrl: string | null }) => {
	const [failedUrl, setFailedUrl] = useState<string | null>(null)

	if (iconUrl == null || failedUrl === iconUrl) {
		return (
			<ContainerIcon
				size={18}
				className={rowStyles.containerIconFallback}
				aria-hidden="true"
			/>
		)
	}

	return (
		<img
			src={iconUrl}
			alt=""
			loading="lazy"
			className={rowStyles.containerIcon}
			onError={() => setFailedUrl(iconUrl)}
		/>
	)
}

type SecurityIssuesProps = {
	affected: ReturnType<typeof getSecurityOverview>['affected']
}

const SecurityIssues = ({ affected }: SecurityIssuesProps) => {
	if (affected.length === 0) return null

	return (
		<>
			<div className={rowStyles.group}>Security issues</div>
			{affected.map(({ container, summary }) => {
				const label = (container.displayName ?? '').trim() || container.name
				const link = container.result?.link

				return (
					<List.Item key={`${container.agent ?? ''}:${container.watcher ?? ''}:${container.id}`}>
						<ContainerRowIcon iconUrl={getContainerIconUrl(container.displayIcon)} />
						<div className={rowStyles.securityDetails}>
							<div className={rowStyles.securityName}>
								{link != null && /^https?:\/\//i.test(link) ? (
									<DashboardLink
										href={link}
										rel="noopener noreferrer"
										className={styles.imageRef({ withLink: true })}
									>
										{label}
									</DashboardLink>
								) : (
									<span className={styles.imageRef({ withLink: false })}>{label}</span>
								)}
							</div>
							<div className={rowStyles.securityBadges}>
								{SECURITY_SEVERITIES.map(({ key, variant, Icon }) =>
									summary[key] > 0 ? (
										<StyledTooltip
											key={key}
											content={`${summary[key]} ${key}`}
										>
											<span
												className={badge({ variant })}
												tabIndex={0}
												aria-label={`${summary[key]} ${key}`}
											>
												<Icon
													size={12}
													aria-hidden="true"
												/>
												{summary[key]}
											</span>
										</StyledTooltip>
									) : null,
								)}
							</div>
						</div>
					</List.Item>
				)
			})}
		</>
	)
}

export const drydockWidget = defineWidget({
	type: 'drydock',
	optionsSchema: drydockOptions,
	publicOptions: ({ name, url, showSecurity, refreshInterval }) => ({
		name,
		url,
		showSecurity,
		refreshInterval,
	}),
	loader: async (queryClient, { refreshInterval }, widgetRef) => {
		await queryClient.prefetchQuery(drydockDataQuery(widgetRef, refreshInterval))
	},
	Component: ({ options: { name, url, refreshInterval, showSecurity }, columns, widgetRef }) => {
		const queryClient = useQueryClient()
		const query = useQuery(drydockDataQuery(widgetRef, refreshInterval))
		const refresh = useMutation<void, DrydockQueryError>({
			mutationFn: () => refreshDrydockData({ data: widgetRef }),
			onSuccess: () => queryClient.invalidateQueries(drydockDataQuery(widgetRef, refreshInterval)),
		})

		if (query.error) {
			throw new Error('error' in query.error ? query.error.error : query.error.message)
		}

		const updates = query.data?.metrics.updates ?? 0
		const unknown = query.data?.metrics.unknown ?? 0
		const security = getSecurityOverview(showSecurity ? (query.data?.containers ?? []) : [])
		const glowStatus = match({
			loading: query.isLoading,
			updates,
			unknown,
			critical: security.critical,
			securityIssues: security.affected.length,
		})
			.with({ loading: true }, () => 'loading' as const)
			.with({ critical: true }, () => 'danger' as const)
			.when(
				({ updates, unknown, securityIssues }) => updates > 0 || unknown > 0 || securityIssues > 0,
				() => 'warning' as const,
			)
			.otherwise(() => 'ok' as const)
		const statusInfo = match({ hasData: query.data != null, updates, unknown })
			.with({ hasData: false }, () => null)
			.when(
				({ updates }) => updates > 0,
				({ updates }) => ({
					variant: 'warning' as const,
					label: `${updates} update${updates !== 1 ? 's' : ''}`,
				}),
			)
			.when(
				({ unknown }) => unknown > 0,
				({ unknown }) => ({
					variant: 'warning' as const,
					label: `${unknown} unknown / error${unknown !== 1 ? 's' : ''}`,
				}),
			)
			.otherwise(() => ({ variant: 'success' as const, label: 'All up to date' }))

		return (
			<Card.Root
				className={styles.root}
				style={{ gridColumn: `span ${columns}` }}
			>
				<div className={rowStyles.glow({ status: glowStatus })} />
				<Card.Header
					className={styles.header}
					label={name}
					labelHref={url}
					icon={
						<img
							src={DRYDOCK_ICON_URL}
							alt="Drydock"
							className={styles.icon}
						/>
					}
				>
					<div className={styles.headerActions}>
						{statusInfo != null && (
							<Badge
								variant={statusInfo.variant}
								text={statusInfo.label}
							/>
						)}
						<StyledTooltip
							delay={500}
							content={
								refresh.error
									? 'error' in refresh.error
										? refresh.error.error
										: refresh.error.message
									: 'Check for updates'
							}
						>
							<IconButton
								className={styles.refreshButton}
								onClick={() => refresh.mutate()}
								disabled={refresh.isPending}
								aria-label="Check for updates"
							>
								<RefreshCwIcon
									size={14}
									className={styles.refreshIcon({ loading: refresh.isPending })}
								/>
							</IconButton>
						</StyledTooltip>
						{refresh.isError && (
							<Badge
								variant="error"
								text="Refresh failed"
							/>
						)}
					</div>
				</Card.Header>
				{match(query)
					.with({ status: 'pending' }, () => (
						<>
							<Stat.Row
								columns={showSecurity ? 3 : 2}
								className={styles.statsRow}
							>
								{Array.from({ length: showSecurity ? 3 : 2 }, (_, skeletonIdx) => (
									<Skeleton
										key={skeletonIdx}
										height={60}
										borderRadius={vars.radius.lg}
									/>
								))}
							</Stat.Row>
							<List.Root>
								{Array.from({ length: 5 }, (_, skeletonIdx) => (
									<List.Item key={skeletonIdx}>
										<Skeleton
											width={18}
											height={18}
											borderRadius={vars.radius.sm}
										/>
										<Skeleton
											height={14}
											style={{ flex: 1 }}
										/>
										<Skeleton
											width={44}
											height={14}
										/>
									</List.Item>
								))}
							</List.Root>
						</>
					))
					.otherwise(({ data }) => {
						const groups = groupContainersBySeverity(data.containers)

						return (
							<>
								<Stat.Row
									columns={showSecurity ? 3 : 2}
									className={styles.statsRow}
								>
									<Stat.Item
										value={`${data.metrics.updates} / ${data.metrics.monitored}`}
										label="Updates"
									/>
									<Stat.Item
										value={String(data.metrics.unknown)}
										label="Unknown"
									/>
									{showSecurity && (
										<Stat.Item
											value={String(security.vulnerabilities)}
											label="Vulnerabilities"
										/>
									)}
								</Stat.Row>
								<List.Root>
									<SecurityIssues affected={security.affected} />
									{groups.length === 0 ? (
										<div className={styles.empty}>No monitored containers</div>
									) : (
										groups.map(group => (
											<Fragment key={group.key}>
												<div className={rowStyles.group}>{group.label}</div>
												{group.containers.map(container => {
													const updateType = getUpdateType(container)
													const label = (container.displayName ?? '').trim() || container.name
													const link = container.result?.link
													const newTag =
														container.updateKind?.remoteValue ?? container.result?.tag
													const updateLabel =
														updateType === 'digest'
															? newTag?.replace(/^sha256:/i, '')
															: newTag

													return (
														<List.Item
															key={`${container.agent ?? ''}:${container.watcher ?? ''}:${container.id}`}
														>
															<ContainerRowIcon
																iconUrl={getContainerIconUrl(container.displayIcon)}
															/>
															{link != null && /^https?:\/\//i.test(link) ? (
																<DashboardLink
																	href={link}
																	rel="noopener noreferrer"
																	className={styles.imageRef({ withLink: true })}
																>
																	{label}
																</DashboardLink>
															) : (
																<span className={styles.imageRef({ withLink: false })}>
																	{label}
																</span>
															)}
															{container.updateAvailable === true && (
																<div className={rowStyles.updateDetails}>
																	{newTag != null && (
																		<span
																			className={rowStyles.updateValue}
																			title={newTag}
																		>
																			{updateLabel}
																		</span>
																	)}
																	{updateType && (
																		<span
																			className={`${styles.updateBadge({ type: updateType })} ${rowStyles.updateBadge}`}
																		>
																			{updateType}
																		</span>
																	)}
																</div>
															)}
														</List.Item>
													)
												})}
											</Fragment>
										))
									)}
								</List.Root>
							</>
						)
					})}
			</Card.Root>
		)
	},
	provideLinks: ({ url, name }) => [{ type: 'Services', label: name, url, icon: DRYDOCK_ICON_URL }],
})
