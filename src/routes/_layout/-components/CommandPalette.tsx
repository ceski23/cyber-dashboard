import { Kbd } from '#components/kbd'
import { reloadConfigFn } from '#lib/config'
import { Dialog } from '@base-ui/react/dialog'
import { formatForDisplay, useHotkey } from '@tanstack/react-hotkeys'
import { useRouter } from '@tanstack/react-router'
import { useServerFn } from '@tanstack/react-start'
import { Command } from 'cmdk'
import { isNotNil } from 'es-toolkit'
import { RotateCcwIcon, SearchIcon } from 'lucide-react'
import { FunctionComponent, useState } from 'react'
import { AdaptiveIcon } from '../../../components/AdaptiveIcon'
import { styles } from './style.css'
import { THEME_ICON, useToggleTheme } from './ThemeToggle'

type CommandPaletteProps = {
	links: Record<
		string,
		{
			type: string
			label: string
			url: string
			icon?: string | { light: string; dark: string }
		}[]
	>
}

export const CommandPalette: FunctionComponent<CommandPaletteProps> = ({ links }) => {
	const router = useRouter()
	const [open, setOpen] = useState(false)
	const reloadConfig = useServerFn(reloadConfigFn)
	const { theme, toggleTheme } = useToggleTheme()
	const ThemeIcon = THEME_ICON[theme]

	const handleReloadConfig = async () => {
		try {
			await reloadConfig()
			await router.invalidate({ sync: true })
			if (router.state.matches.some(match => match.status === 'error')) {
				window.location.reload()
				return
			}
			setOpen(false)
		} catch {
			window.location.reload()
		}
	}

	useHotkey('Mod+K', () => setOpen(open => !open))

	useHotkey('Mod+R', async event => {
		event.preventDefault()
		await handleReloadConfig()
	})

	return (
		<Dialog.Root
			open={open}
			onOpenChange={setOpen}
		>
			<Dialog.Trigger className={styles.commandPalette.trigger.root}>
				<SearchIcon size={14} />
				Search...
				<Kbd
					variant="dark"
					className={styles.commandPalette.trigger.hotkey}
				>
					{formatForDisplay('Mod+K')}
				</Kbd>
			</Dialog.Trigger>
			<Dialog.Portal>
				<Dialog.Backdrop className={styles.commandPalette.overlay} />
				<Dialog.Popup className={styles.commandPalette.dialog}>
					<Command loop>
						<div className={styles.commandPalette.inputWrapper}>
							<SearchIcon size={20} />
							<Command.Input
								className={styles.commandPalette.input}
								placeholder="Type a command or search..."
							/>
							<Kbd variant="light">{formatForDisplay('Escape')}</Kbd>
						</div>
						<Command.List className={styles.commandPalette.list}>
							<Command.Empty className={styles.commandPalette.empty}>No results found</Command.Empty>
							<Command.Group
								className={styles.commandPalette.group}
								heading="General"
							>
								<Command.Item
									className={styles.commandPalette.item.root}
									onSelect={handleReloadConfig}
								>
									<RotateCcwIcon className={styles.commandPalette.item.icon} />
									Reload config
									<Kbd
										variant="light"
										className={styles.commandPalette.item.hotkey}
									>
										{formatForDisplay('Mod+R')}
									</Kbd>
								</Command.Item>
								<Command.Item
									className={styles.commandPalette.item.root}
									onSelect={async () => {
										await toggleTheme()
										setOpen(false)
									}}
								>
									<ThemeIcon className={styles.commandPalette.item.icon} />
									Toggle theme
								</Command.Item>
							</Command.Group>
							<Command.Separator />
							{Object.entries(links).map(([type, links]) => (
								<Command.Group
									key={type}
									className={styles.commandPalette.group}
									heading={type}
								>
									{links.map(link => (
										<Command.Item
											className={styles.commandPalette.item.root}
											asChild
											key={link.url}
											onSelect={() => {
												window.location.href = link.url
											}}
										>
											<a
												href={link.url}
												rel="noopener noreferrer"
											>
												{isNotNil(link.icon) ? (
													typeof link.icon === 'string' ? (
														<img
															src={link.icon}
															alt={link.label}
															className={styles.commandPalette.item.icon}
														/>
													) : (
														<AdaptiveIcon
															src={link.icon}
															alt={link.label}
															className={styles.commandPalette.item.icon}
														/>
													)
												) : (
													<span className={styles.commandPalette.item.icon} />
												)}
												{link.label}
											</a>
										</Command.Item>
									))}
								</Command.Group>
							))}
						</Command.List>
					</Command>
				</Dialog.Popup>
			</Dialog.Portal>
		</Dialog.Root>
	)
}
