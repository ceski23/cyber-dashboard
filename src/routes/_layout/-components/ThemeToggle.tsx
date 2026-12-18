import { useTheme, type Theme } from '#lib/utils/theme'
import { useRouter } from '@tanstack/react-router'
import { Monitor, Moon, Sun } from 'lucide-react'
import type { FunctionComponent } from 'react'
import * as styles from './ThemeToggle.css'

const NEXT_THEME: Record<Theme, Theme> = {
	dark: 'light',
	light: 'auto',
	auto: 'dark',
}

export const THEME_ICON: Record<Theme, typeof Moon> = {
	dark: Moon,
	light: Sun,
	auto: Monitor,
}

const THEME_LABEL: Record<Theme, string> = {
	dark: 'Switch to light theme',
	light: 'Switch to auto theme',
	auto: 'Switch to dark theme',
}

export const useToggleTheme = () => {
	const { theme, setTheme } = useTheme()
	const router = useRouter()

	const toggleTheme = async () => {
		setTheme(NEXT_THEME[theme])
		await router.invalidate()
	}

	return { theme, toggleTheme }
}

export const ThemeToggle: FunctionComponent = () => {
	const { theme, toggleTheme } = useToggleTheme()
	const ThemeIcon = THEME_ICON[theme]

	return (
		<button
			className={styles.button}
			onClick={toggleTheme}
			aria-label={THEME_LABEL[theme]}
			title={THEME_LABEL[theme]}
		>
			<ThemeIcon size={14} />
		</button>
	)
}
