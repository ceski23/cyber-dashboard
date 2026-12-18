import 'd3-transition'
import { curveMonotoneX } from '@visx/curve'
import { scaleLinear } from '@visx/scale'
import { area, line } from '@visx/shape'
import { easeCubicOut } from 'd3-ease'
import { interpolatePath } from 'd3-interpolate-path'
import { select, type Selection } from 'd3-selection'
import { useId, useLayoutEffect, useRef } from 'react'
import * as styles from './style.css'

type SvgAreaChartProps = {
	color: string
	values: number[]
	chartBottom?: number
	paddingTop?: number
	animationDuration?: number
}

type ChartPoint = {
	index: number
	value: number
}

const DEFAULT_CHART_BOTTOM = 100
const DEFAULT_PADDING_TOP = 8
const DEFAULT_ANIMATION_DURATION = 750

const clampPercentage = (value: number) => Math.min(100, Math.max(0, value))

const morphPath = (
	selection: Selection<SVGPathElement, unknown, null, undefined>,
	from: string,
	to: string,
	duration: number,
	displayedPathRef: { current: string },
) => {
	selection
		.interrupt()
		.attr('d', from)
		.transition()
		.duration(duration)
		.ease(easeCubicOut)
		.attrTween('d', () => {
			const interpolate = interpolatePath(from, to)

			return (progress: number) => {
				const path = interpolate(progress)
				displayedPathRef.current = path
				return path
			}
		})
		.on('end', () => {
			displayedPathRef.current = to
		})

	return selection
}

export const SvgAreaChart = ({
	color,
	values,
	chartBottom = DEFAULT_CHART_BOTTOM,
	paddingTop = DEFAULT_PADDING_TOP,
	animationDuration = DEFAULT_ANIMATION_DURATION,
}: SvgAreaChartProps) => {
	const gradientId = useId().replaceAll(':', '')
	const chartData: ChartPoint[] = values.map((value, index) => ({
		index,
		value: clampPercentage(value),
	}))
	const xScale = scaleLinear({
		domain: [0, Math.max(chartData.length - 1, 1)],
		range: [0, 100],
	})
	const yScale = scaleLinear({
		domain: [0, 100],
		range: [chartBottom, paddingTop],
		clamp: true,
	})
	const linePath =
		line<ChartPoint>({
			x: point => xScale(point.index),
			y: point => yScale(point.value),
			curve: curveMonotoneX,
		})(chartData) ?? ''
	const areaPath =
		area<ChartPoint>({
			x: point => xScale(point.index),
			y0: chartBottom,
			y1: point => yScale(point.value),
			curve: curveMonotoneX,
		})(chartData) ?? ''

	const lineRef = useRef<SVGPathElement>(null)
	const areaRef = useRef<SVGPathElement>(null)
	const displayedLinePathRef = useRef(linePath)
	const displayedAreaPathRef = useRef(areaPath)

	useLayoutEffect(() => {
		const lineElement = lineRef.current
		const areaElement = areaRef.current

		if (lineElement === null || areaElement === null) return

		const lineSelection = select(lineElement)
		const areaSelection = select(areaElement)
		const previousLinePath = displayedLinePathRef.current
		const previousAreaPath = displayedAreaPathRef.current

		lineSelection.interrupt()
		areaSelection.interrupt()

		const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches

		if (reducedMotion) {
			lineSelection.attr('d', linePath)
			areaSelection.attr('d', areaPath)
			displayedLinePathRef.current = linePath
			displayedAreaPathRef.current = areaPath
			return
		}

		if (previousLinePath !== linePath) {
			morphPath(lineSelection, previousLinePath, linePath, animationDuration, displayedLinePathRef)
		}

		if (previousAreaPath !== areaPath) {
			morphPath(areaSelection, previousAreaPath, areaPath, animationDuration, displayedAreaPathRef)
		}

		return () => {
			lineSelection.interrupt()
			areaSelection.interrupt()
		}
	}, [animationDuration, linePath, areaPath])

	return (
		<svg
			className={styles.root}
			viewBox="0 0 100 100"
			preserveAspectRatio="none"
			aria-hidden="true"
		>
			<defs>
				<linearGradient
					id={gradientId}
					x1="0"
					y1="0"
					x2="0"
					y2="1"
				>
					<stop
						offset="5%"
						stopColor={color}
						stopOpacity={0.3}
					/>
					<stop
						offset="95%"
						stopColor={color}
						stopOpacity={0}
					/>
				</linearGradient>
			</defs>
			<path
				ref={areaRef}
				d={areaPath}
				fill={`url(#${gradientId})`}
			/>
			<path
				ref={lineRef}
				d={linePath}
				fill="none"
				stroke={color}
				strokeWidth={2}
				strokeLinecap="round"
				strokeLinejoin="round"
				vectorEffect="non-scaling-stroke"
			/>
		</svg>
	)
}
