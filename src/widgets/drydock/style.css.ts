import { transparentize } from '#lib/utils/style'
import { vars } from '#theme.css'
import { style } from '@vanilla-extract/css'
import { recipe } from '@vanilla-extract/recipes'
import { styles as cupStyles } from '../cup/style.css'

export const glow = recipe({
	base: {
		position: 'absolute',
		top: 0,
		left: 0,
		width: '100%',
		height: '100%',
		pointerEvents: 'none',
		zIndex: 0,
		transition: 'background 0.6s ease',
	},
	variants: {
		status: {
			danger: {
				background: `radial-gradient(ellipse at 100% 0%, ${transparentize(vars.color.error, 0.12)} 0%, transparent 65%)`,
			},
			warning: {
				background: `radial-gradient(ellipse at 100% 0%, ${transparentize(vars.color.warning, 0.12)} 0%, transparent 65%)`,
			},
			ok: {
				background: `radial-gradient(ellipse at 100% 0%, ${transparentize(vars.color.success, 0.12)} 0%, transparent 65%)`,
			},
			loading: {
				background: 'none',
			},
		},
	},
})

export const containerIcon = style({
	display: 'block',
	width: '18px',
	height: '18px',
	objectFit: 'contain',
	flexShrink: 0,
})

export const containerIconFallback = style({
	display: 'block',
	width: '18px',
	height: '18px',
	flexShrink: 0,
	color: vars.color.foregroundMuted,
})

export const group = style({
	fontSize: vars.text.xs,
	fontWeight: 600,
	color: vars.color.foregroundMuted,
	textTransform: 'uppercase',
	letterSpacing: '0.08em',
	paddingBlock: vars.spacing['0.5'],
	paddingInline: vars.spacing[4],
	marginTop: vars.spacing[3],
})

export const securityDetails = style({
	display: 'flex',
	alignItems: 'center',
	flexWrap: 'wrap',
	gap: vars.spacing[2],
	flex: 1,
	minWidth: 0,
})

export const securityName = style({
	display: 'flex',
	flex: '1 1 auto',
	minWidth: vars.spacing[24],
})

export const securityBadges = style({
	display: 'flex',
	flexWrap: 'wrap',
	gap: vars.spacing[1],
	minWidth: 0,
})

export const updateDetails = style({
	display: 'flex',
	alignItems: 'center',
	gap: vars.spacing[3],
	flex: '0 1 auto',
	minWidth: 0,
	maxWidth: '50%',
})

export const updateValue = style([
	cupStyles.newTag,
	{
		flexShrink: 1,
		minWidth: 0,
		overflow: 'hidden',
		textOverflow: 'ellipsis',
		whiteSpace: 'nowrap',
		textAlign: 'right',
	},
])

export const updateBadge = style({
	boxSizing: 'border-box',
	textAlign: 'center',
	flexShrink: 0,
})
