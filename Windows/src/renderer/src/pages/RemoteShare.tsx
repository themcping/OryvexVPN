import { PageHeader } from '@/components/common'
import { RemoteShareCard } from '@/components/RemoteShareCard'
import { t } from '@/i18n'
import type { PageProps } from '../App'

export function RemoteSharePage({ state, status }: PageProps) {
  return (
    <div>
      <PageHeader
        title={t('LAN / Hotspot')}
        description={t('Share your active OryvexVPN connection with phones, tablets, PCs, or consoles on the same Wi-Fi or Hotspot via QR code and local proxy links.')}
      />
      <div className="flex flex-col gap-4">
        <RemoteShareCard status={status} mixedPort={state.settings.mixedPort} />
      </div>
    </div>
  )
}
