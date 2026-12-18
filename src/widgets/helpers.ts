import type { WidgetReference } from '#lib/config/widgetReference'
import type { QueryClient } from '@tanstack/react-query'
import z from 'zod'

export type WidgetDefinition<TType extends string, TSchema extends z.ZodObject, TPublic = object> = {
	type: TType
	optionsSchema: TSchema
	Component: React.ComponentType<Omit<z.infer<TSchema>, 'options'> & { options: TPublic; widgetRef: WidgetReference }>
	publicOptions?: (options: z.infer<TSchema['shape']['options']>) => TPublic
	provideLinks?: (options: z.infer<TSchema['shape']['options']>) => Array<{
		type: string
		label: string
		url: string
		icon?: string | { light: string; dark: string }
	}>
	loader?: (queryClient: QueryClient, options: TPublic, widgetRef: WidgetReference) => Promise<void>
}

export const defineWidget = <
	const TType extends string,
	TSchema extends z.ZodObject<{ type: z.ZodLiteral<TType>; options: z.ZodType }>,
	TPublic = object,
>({
	Component,
	optionsSchema,
	type,
	provideLinks,
	loader,
	publicOptions,
}: WidgetDefinition<TType, TSchema, TPublic>) => ({
	type,
	Component,
	schema: optionsSchema,
	provideLinks,
	loader,
	publicOptions: publicOptions ?? (() => ({})),
})

export const defineWidgetOptions = <const TType extends string, TSchema extends z.ZodObject>(
	type: TType,
	optionsSchema: TSchema,
) =>
	z.strictObject({
		type: z.literal(type).describe('The type of the widget.'),
		columns: z.number().min(1).default(3).describe('The number of columns the widget spans.'),
		options: optionsSchema.describe('The configuration options for the widget.'),
	})
