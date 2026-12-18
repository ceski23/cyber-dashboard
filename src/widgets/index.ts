import type { ComponentProps } from 'react'
import { blockyWidget } from './blocky'
import { cpuLoad } from './cpuLoad'
import { cupWidget } from './cup'
import { drydockWidget } from './drydock'
import { gatusWidget } from './gatus'
import { grafana } from './grafana'
import { memoryUsed } from './memoryUsed'
import { openMeteoAirQuality } from './openMeteoAirQuality'
import { openMeteoWeather } from './openMeteoWeather'
import { proxmoxWidget } from './proxmox'
import { serviceLink } from './serviceLink'
import { storageUsed } from './storageUsed'
import { tailscaleWidget } from './tailscale'
import { traefikWidget } from './traefik'

export const widgets = {
	[cpuLoad.type]: cpuLoad,
	[memoryUsed.type]: memoryUsed,
	[serviceLink.type]: serviceLink,
	[openMeteoWeather.type]: openMeteoWeather,
	[openMeteoAirQuality.type]: openMeteoAirQuality,
	[storageUsed.type]: storageUsed,
	[gatusWidget.type]: gatusWidget,
	[tailscaleWidget.type]: tailscaleWidget,
	[traefikWidget.type]: traefikWidget,
	[cupWidget.type]: cupWidget,
	[drydockWidget.type]: drydockWidget,
	[proxmoxWidget.type]: proxmoxWidget,
	[blockyWidget.type]: blockyWidget,
	[grafana.type]: grafana,
}

export type WidgetType = {
	[K in keyof typeof widgets]: ComponentProps<(typeof widgets)[K]['Component']>
}[keyof typeof widgets]
