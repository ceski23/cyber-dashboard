import { ms } from 'ms'
import { z } from 'zod'
import { defineWidgetOptions } from '../helpers'

export const drydockOptions = defineWidgetOptions(
	'drydock',
	z.strictObject({
		name: z.string().default('Drydock').describe('Display name for the widget.'),
		url: z.url().describe('Base URL of the Drydock server (e.g. http://drydock:3000).'),
		auth: z
			.union([
				z
					.strictObject({ username: z.string(), password: z.string() })
					.describe('Legacy HTTP Basic authentication credentials.'),
				z
					.strictObject({ apiKey: z.string() })
					.describe('Preferred Drydock API key (ddk_...), sent as a Bearer token.'),
			])
			.optional()
			.describe(
				'Optional authentication: HTTP Basic credentials ({ username, password }), kept for backward compatibility, or a Drydock API key ({ apiKey }, ddk_..., sent as Bearer). Keys require the read and containers:watch scopes.',
			),
		showSecurity: z.boolean().default(false).describe('Show running-image security scan results.'),
		refreshInterval: z
			.number()
			.min(ms('1s'))
			.default(ms('5m'))
			.describe('Polling interval in milliseconds. Defaults to 5 minutes.'),
	}),
)
