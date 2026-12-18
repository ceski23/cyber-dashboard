export class StaleDashboardConfigError extends Error {
	constructor() {
		super('Dashboard configuration changed.')
	}
}
