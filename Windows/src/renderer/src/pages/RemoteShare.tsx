import { PageHeader } from '@/components/common'
import { RemoteShareCard } from '@/components/RemoteShareCard'
import { t } from '@/i18n'
import type { PageProps } from '../App'

export function RemoteSharePage({ state, status }: PageProps) {
  return (
    <div>
      <PageHeader
        title={t('Remote Share')}
        description={t('Share your active OryvexVPN connection with phones or PCs over the internet, Tailscale, or local Wi-Fi with one-click proxy links.')}
      />
      <div className="flex flex-col gap-4">
        <RemoteShareCard status={status} mixedPort={state.settings.mixedPort} />
      </div>
    </div>
  )
}
