// The advanced connection: the whole way from this computer to the sites, drawn, with each part a choice.
// A tile on the Free page, its settings in the panel beside the grid; on the Dashboard, the connection panel itself while it is the one chosen.
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Check, ChevronDown, ChevronRight, Globe, Monitor, Search, Shuffle, SlidersHorizontal, Unplug } from 'lucide-react'
import type { AppState, CoreStatus, ServerProfile } from '../../../shared/types'
import { canNest, fitOther, FREE_KINDS, INNER_KINDS, isOwnKind, OUTER_KINDS, WAY_PRESETS, type FreeKind, type Hop, type Relay, type WayKind } from '../../../shared/ways'
import { api, type PageProps } from '../App'
import { cn } from '@/lib/utils'
import { t } from '@/i18n'
import { countryName, LatencyPill, RoundFlag } from '@/components/common'
import { directLabel, ExitNote, hasPlaces, HopPlace, hopName, HopsLabel, InPanel, Path, WayIcon, WayPanel, WayTile, type OpenWay, type PathState, type PathStop } from '@/components/Ways'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/misc'
import { cleanDisplayServers } from '@/lib/serverFilter'
import { cleanServerDisplayName, resolveServerCountry } from '../../../shared/countries'

/** A choice under a picture: a soft button, as wide as its neighbours. */
export const quiet = 'h-9 w-full min-w-0 gap-1.5 rounded-lg border-transparent bg-muted/60 ps-3 pe-2.5 font-medium hover:bg-muted @max-[34rem]:gap-0.5 @max-[34rem]:ps-2 @max-[34rem]:pe-1 @max-[34rem]:text-xs'

/** A choice in the advanced connection's window: an ordinary select box, full width. */
const plain = 'h-9 w-full min-w-0'

/** Where the relay leaves from: small, beside the word "Relay". */
const small = 'h-6 w-auto min-w-0 max-w-32 gap-0.5 rounded-md border-transparent bg-muted/50 ps-2 pe-1.5 text-xs font-normal hover:bg-muted @max-[34rem]:ps-1.5 @max-[34rem]:pe-1'

/** What carries the tunnel: chosen by OryvexVPN, nothing, or a tunnel of its own. */
type Carrier = Relay | Hop

const valueOf = (c: Carrier) => (typeof c === 'string' ? c : c.kind === 'server' ? `server:${c.serverId}` : c.kind)
const hopOf = (value: string): Hop => (value.startsWith('server:') ? { kind: 'server', serverId: value.slice(7) } : { kind: value as WayKind })

function Choice({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <span className="flex min-w-0 items-center gap-2">
      <span className="grid w-5 shrink-0 place-items-center">{icon}</span>
      <span className="truncate">{children}</span>
    </span>
  )
}

interface QuickOption {
  value: string
  label: string
  icon: ReactNode
}

function PartSelect(props: {
  className?: string
  value: string
  /** Its name in the picture. */
  shown: string
  label: string
  quick?: QuickOption[]
  kinds: WayKind[]
  own: ServerProfile[]
  publicServers?: ServerProfile[]
  allowed: (h: Hop) => boolean
  disabled?: boolean
  onChange: (value: string) => void
}) {
  const { className, value, shown, label, quick, kinds, own, publicServers = [], allowed, disabled, onChange } = props
  const [open, setOpen] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [closing, setClosing] = useState(false)
  const [query, setQuery] = useState('')
  const triggerRef = useRef<HTMLButtonElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const closeTimerRef = useRef<number | null>(null)
  const [pos, setPos] = useState<{ top: number; left: number; width: number; maxHeight: number; openUp: boolean }>({ top: 0, left: 0, width: 280, maxHeight: 340, openUp: false })

  const openMenu = () => {
    if (closeTimerRef.current) {
      window.clearTimeout(closeTimerRef.current)
      closeTimerRef.current = null
    }
    setClosing(false)
    setMounted(true)
    setOpen(true)
  }

  const closeMenu = () => {
    setOpen(false)
    setClosing(true)
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
    closeTimerRef.current = window.setTimeout(() => {
      setMounted(false)
      setClosing(false)
      setQuery('')
      closeTimerRef.current = null
    }, 145)
  }

  useEffect(() => () => {
    if (closeTimerRef.current) window.clearTimeout(closeTimerRef.current)
  }, [])

  const updatePos = () => {
    const el = triggerRef.current
    if (!el) return
    const rect = el.getBoundingClientRect()
    const menuW = Math.max(270, Math.min(340, rect.width + 80))
    const margin = 12
    const spaceBelow = window.innerHeight - rect.bottom - margin
    const spaceAbove = rect.top - margin
    const openUp = spaceBelow < 240 && spaceAbove > spaceBelow
    const maxHeight = Math.max(180, Math.min(360, (openUp ? spaceAbove : spaceBelow) - 8))
    const top = openUp ? Math.max(margin, rect.top - maxHeight - 6) : Math.min(window.innerHeight - margin - 180, rect.bottom + 6)
    const left = Math.max(margin, Math.min(window.innerWidth - menuW - margin, rect.left + rect.width / 2 - menuW / 2))
    setPos({ top, left, width: menuW, maxHeight, openUp })
  }

  useEffect(() => {
    if (!open) return
    updatePos()
    const tId = window.setTimeout(() => inputRef.current?.focus(), 20)
    const onDown = (e: MouseEvent) => {
      if (triggerRef.current?.contains(e.target as Node) || menuRef.current?.contains(e.target as Node)) return
      closeMenu()
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeMenu()
    }
    window.addEventListener('mousedown', onDown)
    window.addEventListener('keydown', onKey)
    window.addEventListener('resize', updatePos)
    window.addEventListener('scroll', updatePos, true)
    return () => {
      window.clearTimeout(tId)
      window.removeEventListener('mousedown', onDown)
      window.removeEventListener('keydown', onKey)
      window.removeEventListener('resize', updatePos)
      window.removeEventListener('scroll', updatePos, true)
    }
  }, [open])

  const cleanedOwn = useMemo(() => cleanDisplayServers(own), [own])
  const cleanedPublic = useMemo(() => cleanDisplayServers(publicServers), [publicServers])
  const needle = query.trim().toLowerCase()

  const filteredQuick = useMemo(
    () => (quick ?? []).filter((q) => !needle || q.label.toLowerCase().includes(needle)),
    [quick, needle]
  )
  const filteredKinds = useMemo(
    () => kinds.filter((k) => k !== 'server' && (!needle || hopName({ kind: k }).toLowerCase().includes(needle) || k.toLowerCase().includes(needle))),
    [kinds, needle]
  )
  const filteredOwn = useMemo(
    () => cleanedOwn.filter((s) => !needle || `${s.name} ${s.protocol} ${s.server}`.toLowerCase().includes(needle)),
    [cleanedOwn, needle]
  )
  const filteredPublic = useMemo(
    () => cleanedPublic.filter((s) => !needle || `${s.name} ${s.protocol} ${s.publicConfig?.exit ?? ''}`.toLowerCase().includes(needle)),
    [cleanedPublic, needle]
  )

  const hasAny = filteredQuick.length > 0 || filteredKinds.length > 0 || filteredOwn.length > 0 || filteredPublic.length > 0

  const pick = (v: string) => {
    onChange(v)
    closeMenu()
  }

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        disabled={disabled}
        aria-label={label}
        aria-expanded={open}
        onClick={() => !disabled && (open ? closeMenu() : openMenu())}
        className={cn(
          'inline-flex items-center justify-between border text-sm transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50',
          className ?? quiet
        )}
      >
        <span className="truncate">{shown}</span>
        <ChevronDown className={cn('text-muted-foreground size-3.5 shrink-0 transition-transform duration-200', open && 'rotate-180')} />
      </button>
      {mounted &&
        createPortal(
          <div
            ref={menuRef}
            style={{ top: pos.top, left: pos.left, width: pos.width, maxHeight: pos.maxHeight, transformOrigin: pos.openUp ? 'bottom center' : 'top center' }}
            className={cn(
              closing ? 'oryvex-popover-exit' : 'oryvex-popover-enter',
              'fixed z-[80] flex flex-col overflow-hidden rounded-xl border border-border/90 bg-[#0D0D12]/98 text-foreground'
            )}
          >
            <div className="flex items-center gap-2 border-b border-border/60 bg-[#08080B]/95 px-2.5 py-2">
              <Search className="text-muted-foreground size-3.5 shrink-0" />
              <input
                ref={inputRef}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('Search servers…')}
                className="w-full min-w-0 bg-transparent text-xs outline-none placeholder:text-muted-foreground/70"
              />
            </div>
            <div className="min-h-0 flex-1 overflow-y-auto p-1.5 pb-3 scroll-pb-3">
              {filteredQuick.length > 0 && (
                <div className="mb-1 flex flex-col gap-0.5">
                  {filteredQuick.map((q) => {
                    const active = value === q.value
                    return (
                      <button
                        key={q.value}
                        type="button"
                        onClick={() => pick(q.value)}
                        className={cn(
                          'flex w-full cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-start text-xs transition-colors',
                          active ? 'bg-primary/15 text-primary font-medium' : 'hover:bg-muted/60'
                        )}
                      >
                        <Choice icon={q.icon}>{q.label}</Choice>
                        {active && <Check className="size-3.5 shrink-0" />}
                      </button>
                    )
                  })}
                </div>
              )}

              {filteredKinds.length > 0 && (
                <div className={cn(filteredQuick.length > 0 && 'mt-1 border-t border-border/50 pt-1.5')}>
                  <div className="text-muted-foreground px-2 pb-1 text-[10px] font-semibold tracking-wide uppercase">{t('Built-in ways')}</div>
                  <div className="grid grid-cols-2 gap-0.5">
                    {filteredKinds.map((k) => {
                      const active = value === k
                      const ok = allowed({ kind: k })
                      return (
                        <button
                          key={k}
                          type="button"
                          disabled={!ok}
                          onClick={() => ok && pick(k)}
                          className={cn(
                            'flex w-full items-center justify-between gap-1.5 rounded-lg px-2 py-1.5 text-start text-xs transition-colors',
                            active ? 'bg-primary/15 text-primary font-medium' : ok ? 'cursor-pointer hover:bg-muted/60' : 'cursor-not-allowed opacity-40'
                          )}
                        >
                          <Choice icon={<WayIcon kind={k} small />}>{hopName({ kind: k })}</Choice>
                          {active && <Check className="size-3 shrink-0" />}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {filteredOwn.length > 0 && (
                <div className="mt-1.5 border-t border-border/50 pt-1.5">
                  <div className="text-muted-foreground px-2 pb-1 text-[10px] font-semibold tracking-wide uppercase">{t('All servers')}</div>
                  <div className="flex flex-col gap-0.5">
                    {filteredOwn.map((s) => {
                      const val = `server:${s.id}`
                      const active = value === val
                      const ok = allowed({ kind: 'server', serverId: s.id })
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={!ok}
                          onClick={() => ok && pick(val)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-xs transition-colors',
                            active ? 'bg-primary/15 text-primary font-medium' : ok ? 'cursor-pointer hover:bg-muted/60' : 'cursor-not-allowed opacity-40'
                          )}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="grid w-4 shrink-0 place-items-center">
                              {(() => {
                                const cc = s.country || resolveServerCountry(s.name, s.server, s.link, s.publicConfig?.exit)
                                return cc ? <RoundFlag code={cc} className="size-4" /> : <WayIcon kind="server" small />
                              })()}
                            </span>
                            <span className="truncate">{cleanServerDisplayName(s.name)}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            <span className="rounded bg-muted/70 px-1.5 py-0.5 font-mono text-[9.5px] text-muted-foreground uppercase">{s.protocol}</span>
                            {typeof s.latency === 'number' && s.latency > 0 && <LatencyPill ms={s.latency} className="text-[10px]" />}
                            {active && <Check className="size-3 shrink-0" />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {filteredPublic.length > 0 && (
                <div className="mt-1.5 border-t border-border/50 pt-1.5">
                  <div className="text-muted-foreground px-2 pb-1 text-[10px] font-semibold tracking-wide uppercase">{t('Public')}</div>
                  <div className="flex flex-col gap-0.5">
                    {filteredPublic.map((s) => {
                      const val = `server:${s.id}`
                      const active = value === val
                      const ok = allowed({ kind: 'server', serverId: s.id })
                      return (
                        <button
                          key={s.id}
                          type="button"
                          disabled={!ok}
                          onClick={() => ok && pick(val)}
                          className={cn(
                            'flex w-full items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-start text-xs transition-colors',
                            active ? 'bg-primary/15 text-primary font-medium' : ok ? 'cursor-pointer hover:bg-muted/60' : 'cursor-not-allowed opacity-40'
                          )}
                        >
                          <span className="flex min-w-0 flex-1 items-center gap-2">
                            <span className="grid w-4 shrink-0 place-items-center">
                              {(() => {
                                const cc = s.publicConfig?.exit || s.country || resolveServerCountry(s.name, s.server, s.link)
                                return cc ? <RoundFlag code={cc} className="size-4" /> : <WayIcon kind="server" small />
                              })()}
                            </span>
                            <span className="truncate">{cleanServerDisplayName(s.name)}</span>
                          </span>
                          <span className="flex shrink-0 items-center gap-1.5">
                            {typeof s.latency === 'number' && s.latency > 0 && <LatencyPill ms={s.latency} className="text-[10px]" />}
                            {active && <Check className="size-3 shrink-0" />}
                          </span>
                        </button>
                      )
                    })}
                  </div>
                </div>
              )}

              {!hasAny && <div className="text-muted-foreground py-6 text-center text-xs">{t('No matching servers')}</div>}
            </div>
          </div>,
          document.body
        )}
    </>
  )
}

interface Props {
  state: AppState
  status: CoreStatus
  run: PageProps['run']
}

interface Parts {
  carrier: Carrier
  tunnel: Hop
}

/** The server OryvexVPN uses, as the two parts of a way. */
function partsOf(s: ServerProfile, status: CoreStatus): Parts {
  if (s.way) return { carrier: s.way.relay ?? 'auto', tunnel: s.way.hops[0] ?? { kind: 'warp' } }
  if (s.engine === 'aether' && !s.warp?.peer) return { carrier: status.serverId === s.id && status.warpFirefox === 'all' ? { kind: 'firefox' } : 'none', tunnel: { kind: 'warp' } }
  if (s.firefox) return { carrier: 'none', tunnel: { kind: 'firefox' } }
  return { carrier: 'none', tunnel: { kind: 'server', serverId: s.id } }
}

/** Only sing-box can run a server inside another tunnel; Hysteria2 and TUIC need UDP, which most outer ones don't carry. */
const canBeInside = (s: ServerProfile) => s.engine !== 'xray' && s.engine !== 'aether' && s.protocol !== 'hysteria2' && s.protocol !== 'tuic'

/**
 * What is chosen, saved or not yet, and what of it is really in use. `live`: on the Dashboard, where it
 * starts from the server OryvexVPN uses, whichever it is, and a change is applied as it is made.
 */
function useAdvanced({ state, status, run, live }: Props & { live?: boolean }) {
  const [draft, setDraft] = useState<Parts>()
  const { servers, settings } = state
  const chain = servers.find((s) => s.protocol === 'chain')
  const current = servers.find((s) => s.id === (settings.autoServer ? (status.serverId ?? state.selectedServerId) : state.selectedServerId))
  const server = live ? (current ?? chain) : chain
  const way = server?.protocol === 'chain' ? server.way : undefined
  const saved: Parts | undefined = server && !way ? partsOf(server, status) : way && { carrier: way.hops.length > 1 ? way.hops[0] : (way.relay ?? 'auto'), tunnel: way.hops[way.hops.length - 1] }
  const { carrier, tunnel } = draft ?? saved ?? { carrier: 'auto' as const, tunnel: { kind: 'veepn' } as Hop }
  const inUse = !!server && server.id === current?.id && (live || !settings.autoServer) && (!draft || JSON.stringify(draft) === JSON.stringify(saved))
  const path: PathState = inUse && status.serverId === server.id ? (status.state === 'running' ? 'on' : status.state === 'starting' ? 'connecting' : 'idle') : 'idle'
  const on = path === 'on'

  // The relay really in use, or being tried while connecting, whatever was asked for.
  const outer: Hop | undefined = typeof carrier === 'object' ? carrier : path !== 'idle' && status.hops && status.hops.length > 1 ? status.hops[0] : undefined
  const exit = on ? status.exit?.countryCode : undefined

  const own = servers.filter((s) => !s.way && !s.firefox && s.engine !== 'aether' && !s.publicConfig)
  const ownInside = own.filter(canBeInside)
  const pubServers = servers.filter((s) => !!s.publicConfig)
  const pubInside = pubServers.filter(canBeInside)
  // Firefox VPN needs a Mozilla account, added on its own card.
  const usable = (h: Hop) => h.kind !== 'firefox' || servers.some((s) => s.firefox)
  // Picking a Tunnel keeps it intact and adjusts only the Relay if incompatible (e.g. Proton VPN -> WARP).
  // Picking a Relay NEVER silently replaces the user's chosen Tunnel with a different VPN.
  const setTunnel = (h: Hop) => {
    const nextTunnel = h.kind === tunnel.kind && h.serverId === tunnel.serverId ? tunnel : h
    const nextCarrier = typeof carrier === 'object' ? (fitOther(nextTunnel, 'inner', carrier, tunnel) ?? carrier) : carrier
    choose({ carrier: nextCarrier, tunnel: nextTunnel })
  }
  const setCarrier = (v: string) => {
    if (v === 'auto' || v === 'none') return choose({ carrier: v, tunnel })
    const h = hopOf(v)
    if (!canNest(h, tunnel)) return
    choose({ carrier: h, tunnel })
  }

  const apply = (p: Parts) => {
    // On the Dashboard, changing only the relay or location of a single free way (e.g. Proton VPN via WARP)
    // updates that way directly so the selected connection never morphs into a separate chain entry.
    if (
      live &&
      server &&
      server.protocol !== 'chain' &&
      FREE_KINDS.includes(p.tunnel.kind as FreeKind) &&
      server.way?.hops.length === 1 &&
      server.way.hops[0].kind === p.tunnel.kind &&
      (typeof p.carrier === 'string' || !p.carrier.location)
    ) {
      return api.useFreeWay(p.tunnel.kind as FreeKind, p.tunnel.location, valueOf(p.carrier) as Relay)
    }
    return typeof p.carrier === 'object' ? api.useAdvanced([p.carrier, p.tunnel]) : api.useAdvanced([p.tunnel], p.carrier)
  }
  const choose = (p: Parts) => {
    setDraft(p)
    if (live) void run(() => apply(p).finally(() => setDraft((d) => (d === p ? undefined : d))))
  }
  const use = () =>
    run(
      () => apply({ carrier, tunnel }),
      () => {
        setDraft(undefined)
        return t('Advanced connection selected')
      }
    )
  const why = typeof carrier === 'object' ? WAY_PRESETS.find((p) => p.outer === carrier.kind && p.inner === tunnel.kind)?.why : undefined
  // A server of the user's own that can't run inside another tunnel: only the tunnel can be changed.
  const alone = servers.find((s) => tunnel.kind === 'server' && s.id === tunnel.serverId && !canBeInside(s))
  return { servers, settings, carrier, tunnel, choose, setTunnel, setCarrier, alone: !!alone, inUse, path, on, outer, exit, ping: on ? status.health?.server : undefined, own, ownInside, pubServers, pubInside, usable, use, why }
}

/** The way itself, drawn; pressing a name changes that part of it. */
function Drawing({ a, run }: { a: ReturnType<typeof useAdvanced>; run: PageProps['run'] }) {
  const { servers, settings, carrier, tunnel, choose, setTunnel, setCarrier, alone, path, on, outer, exit, ping, own, ownInside, pubServers, pubInside, usable } = a
  const auto = carrier === 'auto'
  const connecting = path === 'connecting'
  // Automatic: the relay in use or being tried stands here by its own name.
  const relayName = outer ? hopName(outer, servers) : auto ? t('Automatic') : t('No relay')
  const relayNote = alone ? t("Can't go inside another") : !auto ? t('Relay') : outer ? (connecting ? t('Trying this relay') : t('Automatic relay')) : on ? t('No relay needed') : connecting ? t('Trying without a relay') : t('Relay')
  const stops: PathStop[] = [
    { icon: <Monitor className="size-5" />, name: t('You'), note: t('This computer') },
    {
      icon: outer ? <WayIcon kind={outer.kind} /> : auto && !on ? <Shuffle className="text-brand size-4.5" /> : <Unplug className="text-muted-foreground size-4.5" />,
      name: (
        <PartSelect
          value={valueOf(carrier)}
          shown={relayName}
          label={t('Relay')}
          quick={[
            { value: 'auto', label: t('Automatic'), icon: <Shuffle className="text-brand size-4" /> },
            { value: 'none', label: t('No relay'), icon: <Unplug className="size-4" /> }
          ]}
          kinds={OUTER_KINDS}
          own={own}
          publicServers={pubServers}
          disabled={alone}
          allowed={(h) => usable(h) && canNest(h, tunnel)}
          onChange={setCarrier}
        />
      ),
      // A relay with places of its own: where it leaves from. With WARP inside that is WARP's exit too,
      // as Cloudflare answers from near where the connection comes from; otherwise it is about speed.
      note:
        typeof carrier === 'object' && hasPlaces(carrier.kind) ? (
          <span className="flex w-full min-w-0 items-center justify-center gap-1.5">
            {relayNote}
            <HopPlace key={carrier.kind} className={small} hop={carrier} onChange={(location) => choose({ carrier: { ...carrier, location: location || undefined }, tunnel })} />
          </span>
        ) : (
          relayNote
        ),
      depth: outer || (auto && path === 'idle') ? 2 : 1,
      tunnel: !!outer,
      dashed: !outer
    },
    {
      icon: <WayIcon kind={tunnel.kind} />,
      name: <PartSelect value={valueOf(tunnel)} shown={hopName(tunnel, servers)} label={t('Tunnel')} kinds={INNER_KINDS} own={ownInside} publicServers={pubInside} allowed={usable} onChange={(v) => setTunnel(hopOf(v))} />,
      note: t('Tunnel'),
      depth: 1,
      tunnel: true
    },
    {
      icon: exit ? <RoundFlag code={exit} className="size-5" /> : <Globe className="size-5" />,
      name: hasPlaces(tunnel.kind) ? (
        <HopPlace key={tunnel.kind} className={quiet} shown={exit ? countryName(exit) : undefined} hop={tunnel} onChange={(location) => choose({ carrier, tunnel: { ...tunnel, location: location || undefined } })} />
      ) : exit ? (
        countryName(exit)
      ) : (
        t('Sites')
      ),
      note: <ExitNote ping={ping} />
    }
  ]
  return (
    <>
      <Path
        stops={stops}
        state={path}
        direct={{
          on: settings.bypassIran || !!settings.bypassRussia || !!settings.bypassChina,
          label: (
            <span className="flex gap-2">
              <button
                type="button"
                role="switch"
                aria-checked={settings.bypassIran}
                onClick={() => void run(() => api.updateSettings({ bypassIran: !settings.bypassIran }))}
                className={cn(directLabel, 'hover:border-muted-foreground/50 cursor-pointer transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50', !settings.bypassIran && 'text-muted-foreground')}
              >
                <RoundFlag code="IR" className={cn('size-4', !settings.bypassIran && 'opacity-40 grayscale')} />
                {settings.bypassIran ? t('Iranian sites go directly') : t('Iranian sites go through the tunnel too')}
              </button>
              {/* The other countries' switches live in Settings → Routing; here they're only shown. */}
              {settings.bypassRussia && (
                <span className={directLabel}>
                  <RoundFlag code="RU" className="size-4" />
                  {t('Russian sites go directly')}
                </span>
              )}
              {settings.bypassChina && (
                <span className={directLabel}>
                  <RoundFlag code="CN" className="size-4" />
                  {t('Chinese sites go directly')}
                </span>
              )}
            </span>
          )
        }}
      />

    </>
  )
}

/** Combinations worth trying first, each with its reason. */
function Presets({ a }: { a: ReturnType<typeof useAdvanced> }) {
  const { carrier, tunnel, choose, usable, why } = a
  return (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-muted-foreground me-1 text-xs">{t('Good combinations')}</span>
          {WAY_PRESETS.filter((p) => usable({ kind: p.outer })).map((p) => {
            const chosen = typeof carrier === 'object' && carrier.kind === p.outer && tunnel.kind === p.inner
            return (
              <button
                key={`${p.outer}-${p.inner}`}
                type="button"
                aria-pressed={chosen}
                title={t(p.why)}
                onClick={() => choose({ carrier: { kind: p.outer }, tunnel: { kind: p.inner } })}
                className={cn(
                  'cursor-pointer rounded-full border px-3 py-1 text-xs transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring/50',
                  chosen ? 'border-brand/50 bg-primary/10' : 'hover:bg-muted/50'
                )}
              >
                <HopsLabel hops={[{ kind: p.outer }, { kind: p.inner }]} />
              </button>
            )
          })}
          {why && <span className="text-muted-foreground text-xs">{t(why)}</span>}
        </div>
  )
}

/** On the Dashboard, in its professional mode: every change is applied at once. */
export function AdvancedPath(props: Props) {
  return <Drawing a={useAdvanced({ ...props, live: true })} run={props.run} />
}

/** Out of the advanced connection: its tunnel by itself, as any other server, with OryvexVPN choosing the relay. */
export function leaveAdvanced(state: AppState): Promise<void> {
  const hops = state.servers.find((s) => s.protocol === 'chain')?.way?.hops
  const tunnel = hops?.[hops.length - 1]
  if (!tunnel) return api.addWarpServer()
  if (tunnel.kind === 'warp') return api.addWarpServer()
  if (tunnel.kind === 'server' || tunnel.kind === 'firefox') {
    const s = state.servers.find((x) => (tunnel.kind === 'server' ? x.id === tunnel.serverId : x.firefox))
    return s ? api.selectServer(s.id) : Promise.resolve()
  }
  return isOwnKind(tunnel.kind) ? api.useOwnWay(tunnel.kind) : api.useFreeWay(tunnel.kind, tunnel.location)
}

/**
 * On the Free page: a tile across the grid; chosen, its settings show in the panel beside it. There the relay, the tunnel and where it
 * leaves are chosen as plain choices, the path is drawn under "Show the path", and the good combinations
 * are a click away. Nothing changes until Use.
 */
export function AdvancedTile(props: Props & { open: OpenWay }) {
  const shown = props.open.id === 'chain'
  const a = useAdvanced(props)
  const { servers, carrier, tunnel, choose, setTunnel, setCarrier, alone, inUse, outer, own, ownInside, pubServers, pubInside, usable, exit, use } = a
  const hops = outer ? [outer, tunnel] : [tunnel]
  const relayShown = outer ? hopName(outer, servers) : carrier === 'auto' ? t('Automatic') : t('No relay')
  const icon = <SlidersHorizontal className="text-brand size-5" />
  return (
    <>
      <WayTile icon={icon} color="var(--brand)" title={t('Advanced connection')} line={inUse || outer ? <HopsLabel hops={hops} servers={servers} /> : <span className="truncate">{t('One tunnel inside another, as you like')}</span>} selected={inUse} shown={shown} onOpen={() => props.open.toggle('chain')} onUse={use} />
      <InPanel show={shown}>
      <WayPanel icon={icon} color="var(--brand)" title={t('Advanced connection')} description={t('Choose each part of the way. Your provider sees only the relay; sites see only where the tunnel leaves.')} selected={inUse} onUse={use}>
        <div className="grid gap-3 @min-[30rem]:grid-cols-3">
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="text-muted-foreground text-xs font-medium">{t('Relay')}</div>
            <PartSelect
              className={plain}
              value={valueOf(carrier)}
              shown={relayShown}
              label={t('Relay')}
              quick={[
                { value: 'auto', label: t('Automatic'), icon: <Shuffle className="text-brand size-4" /> },
                { value: 'none', label: t('No relay'), icon: <Unplug className="size-4" /> }
              ]}
              kinds={OUTER_KINDS}
              own={own}
              publicServers={pubServers}
              disabled={alone}
              allowed={usable}
              onChange={setCarrier}
            />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="text-muted-foreground text-xs font-medium">{t('Tunnel')}</div>
            <PartSelect className={plain} value={valueOf(tunnel)} shown={hopName(tunnel, servers)} label={t('Tunnel')} kinds={INNER_KINDS} own={ownInside} publicServers={pubInside} allowed={usable} onChange={(v) => setTunnel(hopOf(v))} />
          </div>
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="text-muted-foreground text-xs font-medium">{t('Leaves from')}</div>
            {hasPlaces(tunnel.kind) ? (
              <HopPlace key={tunnel.kind} className={plain} shown={exit ? countryName(exit) : undefined} hop={tunnel} onChange={(location) => choose({ carrier, tunnel: { ...tunnel, location: location || undefined } })} />
            ) : (
              <div className="bg-muted/30 text-muted-foreground flex h-9 items-center rounded-md px-3 text-sm">{exit ? countryName(exit) : t('Where the tunnel leaves')}</div>
            )}
          </div>
        </div>
        <Presets a={a} />
        <Collapsible className="border-t pt-3">
          <CollapsibleTrigger className="group text-muted-foreground hover:text-foreground flex cursor-pointer items-center gap-1.5 text-sm font-medium">
            <ChevronRight className="size-4 transition-transform group-data-[state=open]:rotate-90" />
            {t('Show the path')}
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-3">
            <Drawing a={a} run={props.run} />
          </CollapsibleContent>
        </Collapsible>
      </WayPanel>
      </InPanel>
    </>
  )
}
