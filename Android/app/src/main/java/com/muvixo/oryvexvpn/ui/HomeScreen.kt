package com.muvixo.oryvexvpn.ui

import android.text.format.Formatter
import com.muvixo.oryvexvpn.WayKind
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateContentSize
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.aspectRatio
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.graphics.BlendMode
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.CompositingStrategy
import androidx.compose.ui.graphics.Path
import androidx.compose.ui.graphics.PathEffect
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.unit.min
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.Health
import com.muvixo.oryvexvpn.PersianDigits
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.Server
import com.muvixo.oryvexvpn.Traffic
import com.muvixo.oryvexvpn.VpnState
import com.muvixo.oryvexvpn.Warp
import com.muvixo.oryvexvpn.Ways
import kotlinx.coroutines.delay
import java.util.Locale

/**
 * The dashboard, one screen that never scrolls: the header, the connect key with equal room above
 * and below it, how the connection is, and the chosen server. The list of servers has a page of
 * its own, opened from that last box.
 */
@Composable
fun HomeScreen(model: AppModel, onConnect: () -> Unit, onOpenServers: () -> Unit, onAdd: () -> Unit) {
    val status = model.status
    // The free ways need no config of the user's own.
    val canConnect = model.waySelected || model.servers.isNotEmpty()
    var pick by remember { androidx.compose.runtime.mutableStateOf<WayPick?>(null) }
    val keyState = when (status) {
        VpnState.Status.Running -> KeyState.On
        VpnState.Status.Stopped -> KeyState.Off
        else -> KeyState.Busy
    }
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        AppHeader(
            title = "OryvexVPN",
            tile = { LogoTile() },
        ) {
            RealConnectivityChip(model)
            HeaderAction(Icons.Plus, stringResource(R.string.add_servers), onAdd)
        }
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxWidth()
                .verticalScroll(rememberScrollState()),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Spacer(Modifier.height(10.dp))
            val adding = status == VpnState.Status.Stopped && !canConnect
            val label = stringResource(
                when {
                    adding -> R.string.add_servers
                    status == VpnState.Status.Stopped -> R.string.connect
                    status == VpnState.Status.Starting -> R.string.cancel
                    else -> R.string.disconnect
                },
            )
            // Hero ConnectKey ALWAYS visible at top (never squeezed or hidden when connecting)
            ConnectKey(
                state = keyState,
                label = label,
                contentDescription = label,
                enabled = status != VpnState.Status.Stopping,
                onClick = if (adding) onAdd else onConnect,
                side = 192.dp,
                icon = if (adding) Icons.Plus else Icons.Power,
                note = if (status == VpnState.Status.Running) ({ elapsed(model.connectedAt) }) else null,
            )
            Spacer(Modifier.height(12.dp))
            ConnectionCard(model, canConnect, 144.dp)
            Spacer(Modifier.height(10.dp))
            ConnectionProcessCard(model)
            if (status == VpnState.Status.Starting || status == VpnState.Status.Running) {
                Spacer(Modifier.height(10.dp))
            }
            ServerBox(model, onOpenServers) { pick = it }
            Spacer(Modifier.height(14.dp))
        }
    }
    WaySheet(model, pick) { pick = it }
}

/** When connected, a blue light comes down from the top of the screen and fades out towards the middle. It stands still once it is there: moving it kept the phone drawing all the time. As on Windows. */
@Composable
fun ConnectedLight(on: Boolean, modifier: Modifier = Modifier) {
    // Flat OryvexVPN matte design
}

@Composable
private fun LogoTile() {
    Box(Modifier.size(36.dp).clip(ControlShape).background(Oryvex.primary), contentAlignment = Alignment.Center) {
        Icon(painterResource(R.drawable.ic_notification), null, Modifier.size(26.dp), tint = Oryvex.primaryForeground)
    }
}

/** "1:05" or "1:02:05", kept left to right in Persian text; ticks every second. */
@Composable
private fun elapsed(since: Long?): String {
    var now by remember { mutableLongStateOf(System.currentTimeMillis()) }
    LaunchedEffect(since) {
        while (true) {
            now = System.currentTimeMillis()
            delay(1_000)
        }
    }
    val seconds = ((now - (since ?: now)) / 1000).coerceAtLeast(0)
    val text = if (seconds >= 3600) {
        String.format(Locale.US, "%d:%02d:%02d", seconds / 3600, seconds / 60 % 60, seconds % 60)
    } else {
        String.format(Locale.US, "%d:%02d", seconds / 60, seconds % 60)
    }
    return PersianDigits.format(text)
}

/** A country's name in the app's language. */
@Composable
fun countryName(code: String): String {
    val locale = LocalConfiguration.current.locales[0]
    return Locale("", code).getDisplayCountry(locale).ifEmpty { code }
}

/** Where traffic leaves, on a map with where the phone is; then the speed. A failed connection is told here too. */
@Composable
private fun ConnectionCard(model: AppModel, canConnect: Boolean, mapHeight: Dp) {
    val health = model.health
    val running = model.running
    val status = model.status
    val error = if (status == VpnState.Status.Stopped) model.vpnError ?: model.localError?.let { stringResource(it) } else null
    OryvexCard(
        modifier = Modifier
            .animateContentSize(animationSpec = tween(240, easing = FastOutSlowInEasing))
            .then(if (error != null) Modifier.border(1.dp, Oryvex.destructive.copy(alpha = 0.55f), CardShape) else Modifier),
        padding = PaddingValues(0.dp),
    ) {
        Row(Modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            when {
                error != null -> {
                    Lead { Icon(Icons.CircleAlert, null, Modifier.size(20.dp), tint = Oryvex.destructive) }
                    // No way through for Free WARP: Bridge runs the SNI finder by itself meanwhile (see findWarpNamesAfterFailure).
                    val line = if (model.findingNames) "$error\n${stringResource(R.string.warp_finding_names)}" else error
                    TitleAndLine(stringResource(R.string.could_not_connect), line, Modifier.weight(1f), lines = if (model.findingNames) 10 else 8)
                    Box(Modifier.padding(start = 4.dp)) { IconAction(Icons.X, stringResource(R.string.close), { model.clearError() }) }
                }
                status == VpnState.Status.Stopped -> {
                    Lead { Icon(Icons.Shield, null, Modifier.size(20.dp), tint = Oryvex.mutedForeground) }
                    TitleAndLine(stringResource(R.string.status_off), stringResource(if (canConnect) R.string.status_off_hint else R.string.status_off_empty), Modifier.weight(1f))
                }
                status != VpnState.Status.Running -> {
                    Lead { Icon(Icons.LoaderCircle, null, Modifier.size(20.dp), tint = Oryvex.brand) }
                    val sub = if (status == VpnState.Status.Starting) {
                        (model.progressDetail ?: stringResource(model.progress ?: R.string.status_starting_hint, *model.progressArgs.toTypedArray()))
                    } else {
                        stringResource(R.string.status_stopping)
                    }
                    TitleAndLine(
                        stringResource(if (status == VpnState.Status.Starting) R.string.status_starting else R.string.status_stopping),
                        sub,
                        Modifier.weight(1f),
                        lines = 2,
                    )
                }
                health.state == Health.State.Failed -> {
                    Lead { Icon(Icons.CircleAlert, null, Modifier.size(20.dp), tint = Oryvex.warning) }
                    Text(stringResource(R.string.not_answering), style = MaterialTheme.typography.bodyMedium, color = Oryvex.warning, modifier = Modifier.weight(1f))
                    IconAction(Icons.RefreshCw, stringResource(R.string.health_check_now), { model.checkNow() })
                }
                health.country != null || health.delay > 0 -> ExitDetails(model, health)
                else -> {
                    Lead { Icon(Icons.Globe, null, Modifier.size(20.dp), tint = Oryvex.mutedForeground) }
                    Text(stringResource(R.string.exit_finding), style = MaterialTheme.typography.bodyMedium, color = Oryvex.mutedForeground, modifier = Modifier.weight(1f))
                }
            }
        }
        if (mapHeight > 0.dp && error == null) {
            val selectedFallbackCountry = model.servers.firstOrNull { it.id == model.selected }?.country
                ?: (if (model.warpSelected) warpShownCode(model) else null)
            HorizontalDivider(color = Oryvex.border)
            OryvexRouteMap(
                connected = running,
                connecting = status == VpnState.Status.Starting,
                exitCountry = health.country ?: (if (running || status == VpnState.Status.Starting) selectedFallbackCountry else null),
                exitCity = health.city,
                delayMs = health.delay.takeIf { it > 0 },
                isWarp = model.throughWarp,
                isMultiHop = model.pro && model.waySelected,
                height = mapHeight,
            )
        }
        HorizontalDivider(color = Oryvex.border)
        Meters(model, running)
    }
}

@Composable
private fun Lead(content: @Composable () -> Unit) {
    Box(Modifier.width(30.dp), contentAlignment = Alignment.Center) { content() }
    Spacer(Modifier.width(10.dp))
}

@Composable
private fun TitleAndLine(title: String, line: String, modifier: Modifier = Modifier, lines: Int = 1) {
    Column(modifier) {
        Text(title, style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
        Text(line, style = MaterialTheme.typography.bodySmall, maxLines = lines, overflow = TextOverflow.Ellipsis)
    }
}

@Composable
private fun androidx.compose.foundation.layout.RowScope.ExitDetails(model: AppModel, health: Health) {
    val rawCountry = health.country
    val isTorNetwork = rawCountry.equals("TOR", ignoreCase = true) || rawCountry.equals("T1", ignoreCase = true)
    val country = rawCountry?.takeUnless { isTorNetwork }
    // WARP by the connection itself: a server picked since, or one Auto moved to, isn't WARP.
    val warp = model.throughWarp
    Lead {
        when {
            isTorNetwork -> WayMark(WayKind.Tor, 24.dp)
            warp && country != null -> WarpMark(country, Oryvex.card)
            country != null -> FlagIcon(country, width = 24.dp)
            else -> Icon(Icons.Globe, null, Modifier.size(20.dp), tint = Oryvex.brand)
        }
    }
    if (warp) {
        val psiphon = Warp.usesPsiphon(model.warpLocation)
        Column(Modifier.weight(1f)) {
            Text("Cloudflare WARP", style = MaterialTheme.typography.titleMedium, maxLines = 1, overflow = TextOverflow.Ellipsis)
            when {
                country == null -> Text(stringResource(R.string.exit_finding), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground, maxLines = 1, overflow = TextOverflow.Ellipsis)
                psiphon && country == "IR" -> Text(stringResource(R.string.warp_fell_back), style = MaterialTheme.typography.bodySmall, color = Oryvex.warning, maxLines = 2, overflow = TextOverflow.Ellipsis)
                else -> {
                    val exit = stringResource(R.string.exit_in, countryName(country))
                    Text(if (psiphon) "$exit · ${stringResource(R.string.warp_through_psiphon)}" else exit, style = MaterialTheme.typography.bodySmall, maxLines = 2, overflow = TextOverflow.Ellipsis)
                }
            }
        }
    } else if (isTorNetwork) {
        TitleAndLine(stringResource(R.string.tor_network), stringResource(R.string.exit_location), Modifier.weight(1f))
    } else if (country != null) {
        TitleAndLine(countryName(country), health.city ?: stringResource(R.string.exit_location), Modifier.weight(1f))
    } else {
        TitleAndLine(stringResource(R.string.status_on), stringResource(R.string.exit_finding), Modifier.weight(1f))
    }
    Spacer(Modifier.width(8.dp))
    Column(horizontalAlignment = Alignment.End) {
        health.ip?.let { Text(it, style = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont()), maxLines = 1) }
        if (health.delay > 0) {
            Row(verticalAlignment = Alignment.CenterVertically) {
                // Checked every second: live while the answers keep coming.
                if (health.checkedAt > 0) {
                    StatusDot(Oryvex.success, Modifier.size(6.dp))
                    Spacer(Modifier.width(4.dp))
                    Text(stringResource(R.string.health_live), style = MaterialTheme.typography.labelSmall, color = Oryvex.mutedForeground, maxLines = 1)
                    Spacer(Modifier.width(6.dp))
                }
                RollingNumberText(text = PersianDigits.format(stringResource(R.string.delay_ms, health.delay)), style = MaterialTheme.typography.labelMedium.copy(fontFamily = OryvexUiFont(), fontWeight = FontWeight.SemiBold), color = delayColor(health.delay))
            }
        }
    }
}

@Composable
private fun Meters(model: AppModel, running: Boolean) {
    // Read here and not by the card: it changes every second, and the map needn't be composed again for it.
    val t = model.traffic
    val context = LocalContext.current
    Row(
        Modifier.fillMaxWidth().padding(horizontal = 10.dp, vertical = 10.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Meter(Icons.ArrowDown, stringResource(R.string.speed_down), if (running) PersianDigits.format(rate(t.down)) else "-", running, Color(0xFF34D399), Modifier.weight(1f))
        Meter(Icons.ArrowUp, stringResource(R.string.speed_up), if (running) PersianDigits.format(rate(t.up)) else "-", running, Color(0xFF38BDF8), Modifier.weight(1f))
        Meter(Icons.Activity, stringResource(R.string.used), if (running) PersianDigits.format(Formatter.formatShortFileSize(context, t.totalDown + t.totalUp)) else "-", running, Oryvex.brand, Modifier.weight(1f))
    }
}

@Composable
private fun Meter(icon: ImageVector, label: String, value: String, live: Boolean, accent: Color, modifier: Modifier) {
    val shape = RoundedCornerShape(12.dp)
    Column(
        modifier
            .clip(shape)
            .background(Color.White.copy(alpha = 0.025f))
            .border(1.dp, if (live) accent.copy(alpha = 0.22f) else Oryvex.border, shape)
            .padding(horizontal = 9.dp, vertical = 8.dp),
    ) {
        Row(verticalAlignment = Alignment.CenterVertically) {
            Box(
                Modifier
                    .size(18.dp)
                    .clip(RoundedCornerShape(6.dp))
                    .background(if (live) accent.copy(alpha = 0.16f) else Color.White.copy(alpha = 0.05f)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, null, Modifier.size(11.dp), tint = if (live) accent else Oryvex.mutedForeground)
            }
            Spacer(Modifier.width(5.dp))
            Text(
                label,
                style = MaterialTheme.typography.labelSmall.copy(lineHeight = 15.sp),
                color = Oryvex.mutedForeground,
                maxLines = 1,
                softWrap = false,
                overflow = TextOverflow.Ellipsis,
            )
        }
        Spacer(Modifier.height(5.dp))
        RollingNumberText(
            text = value,
            style = MaterialTheme.typography.labelLarge.copy(
                fontFamily = OryvexUiFont(),
                fontSize = 12.sp,
                lineHeight = 18.sp,
                fontWeight = if (live) FontWeight.Bold else FontWeight.Medium,
            ),
            color = if (live) Oryvex.foreground else Oryvex.mutedForeground,
        )
    }
}

/** The chosen server, and the way to change it. */
@Composable
private fun ServerBox(model: AppModel, onOpen: () -> Unit, onPick: (WayPick) -> Unit) {
    val server = model.servers.firstOrNull { it.id == model.selected }
    val auto = model.autoSelected
    val warp = model.warpSelected
    val fox = model.foxSelected
    val way = model.waySelected && !warp && !fox
    val shown = server ?: if (!model.waySelected && !auto) model.servers.firstOrNull() else null
    OryvexCard(padding = PaddingValues(0.dp), onClick = onOpen) {
        Row(Modifier.fillMaxWidth().heightIn(min = 72.dp).padding(start = 14.dp, end = 10.dp, top = 10.dp, bottom = 10.dp), verticalAlignment = Alignment.CenterVertically) {
            Lead {
                when {
                    warp -> WarpMark(warpShownCode(model), Oryvex.card)
                    fox -> FoxMark()
                    way -> Ways.kindOf(model.selected)?.let { WayMark(it, 24.dp) } ?: Icon(if (model.selected == Ways.AUTO_FREE) Icons.Sparkles else Icons.Waypoints, null, Modifier.size(22.dp), tint = Oryvex.brand)
                    auto -> Icon(Icons.Zap, null, Modifier.size(20.dp), tint = Oryvex.brand)
                    shown != null -> ServerFlag(shown)
                    else -> Icon(Icons.Globe, null, Modifier.size(20.dp), tint = Oryvex.mutedForeground)
                }
            }
            when {
                fox -> TitleAndLine(stringResource(R.string.fox_name), foxLine(model), Modifier.weight(1f))
                way -> TitleAndLine(wayTitle(model), wayLine(model), Modifier.weight(1f))
                warp -> TitleAndLine(
                    stringResource(R.string.warp_name),
                    warpLocationName(model.warpLocation).let {
                        when {
                            Warp.usesPsiphon(model.warpLocation) -> "$it · ${stringResource(R.string.warp_through_psiphon)}"
                            Warp.fullSpeedRegion(model.warpLocation) != null -> "$it · ${stringResource(R.string.warp_full_speed_note)}"
                            else -> it
                        }
                    },
                    Modifier.weight(1f),
                )
                auto -> TitleAndLine(
                    stringResource(R.string.auto_name),
                    model.activeServer()?.takeIf { model.running }?.let { stringResource(R.string.auto_now, displayName(it)) } ?: stringResource(R.string.auto_hint_short, model.servers.size),
                    Modifier.weight(1f),
                )
                shown != null -> {
                    TitleAndLine(displayName(shown), sourceLine(model, shown), Modifier.weight(1f))
                    Spacer(Modifier.width(8.dp))
                    Ping(shown, model)
                }
                else -> TitleAndLine(stringResource(R.string.empty_title), stringResource(R.string.tap_to_add), Modifier.weight(1f))
            }
            Spacer(Modifier.width(6.dp))
            if (model.waySelected) ProSwitch(model)
            DirectionalIcon(Icons.ChevronRight, null, Modifier.size(22.dp))
        }
        if (model.waySelected) {
            HorizontalDivider(color = Oryvex.border)
            ConnectionPath(model, onPick)
        }
    }
}

/** Compact toggle chip in the Home header for Real Connectivity verification (5x retry + Red Modal). */
@Composable
private fun RealConnectivityChip(model: AppModel) {
    val on = model.realConnectivity
    val tint = if (on) Oryvex.success else Oryvex.mutedForeground
    val bg = if (on) Oryvex.success.copy(alpha = 0.14f) else Oryvex.card
    val stroke = if (on) Oryvex.success.copy(alpha = 0.45f) else Oryvex.border
    Row(
        modifier = Modifier
            .height(34.dp)
            .clip(CircleShape)
            .background(bg)
            .border(1.dp, stroke, CircleShape)
            .toggleable(on, role = androidx.compose.ui.semantics.Role.Switch, onValueChange = { model.changeRealConnectivity(it) })
            .padding(horizontal = 10.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(5.dp),
    ) {
        Icon(Icons.ShieldCheck, null, Modifier.size(14.dp), tint = tint)
        Text(
            stringResource(R.string.real_connectivity_short),
            style = MaterialTheme.typography.labelSmall.copy(fontFamily = OryvexUiFont(), fontWeight = FontWeight.SemiBold),
            color = tint,
            maxLines = 1,
        )
    }
}

/** Pro: the path shows its relay too, and each part can be chosen. */
@Composable
private fun ProSwitch(model: AppModel) {
    Box(
        Modifier.heightIn(min = 48.dp).clip(CircleShape).toggleable(model.pro, role = androidx.compose.ui.semantics.Role.Switch, onValueChange = { model.changePro(it) }),
        contentAlignment = Alignment.Center,
    ) {
        Text(
            stringResource(R.string.way_pro),
            style = MaterialTheme.typography.labelMedium,
            color = if (model.pro) Oryvex.brand else Oryvex.mutedForeground,
            maxLines = 1,
            modifier = Modifier.clip(CircleShape).background(if (model.pro) TileOn else Color.Transparent).border(1.dp, if (model.pro) Oryvex.brand.copy(alpha = 0.5f) else Oryvex.input, CircleShape).padding(horizontal = 10.dp, vertical = 5.dp),
        )
    }
}

@Composable
private fun sourceLine(model: AppModel, server: Server): String {
    val subscription = model.subscriptions.firstOrNull { it.id == server.subscription } ?: return stringResource(R.string.manual_configs)
    val name = if (subscription.public) stringResource(R.string.public_sub_name) else subscription.name
    val summary = subscription.usage?.let { usageSummary(it) } ?: return name
    return "$name: $summary"
}

/** A server's name without the flag that is already shown beside it; Iran's is never shown. */
private const val IRAN_FLAG = "🇮🇷"

fun displayName(server: Server): String {
    val cleaned = server.name
        .replace(Regex("[\uD83C][\uDDE6-\uDDFF][\uD83C][\uDDE6-\uDDFF]"), "")
        .replace(IRAN_FLAG, "")
        .replace(Regex("""\s*\|\s*\|\s*"""), " | ")
        .replace(Regex("""^\s*\|\s*|\s*\|\s*$"""), "")
        .replace(Regex("""\s{2,}"""), " ")
        .trim()
    return cleaned.ifEmpty { server.name }
}

@Composable
fun ServerFlag(server: Server) {
    val country = server.country
    if (country != null) FlagIcon(country, width = 24.dp) else Icon(Icons.Globe, null, Modifier.size(20.dp), tint = Oryvex.mutedForeground)
}

/** How a delay reads: green when quick, yellow when slow, red when very slow. */
fun delayColor(delay: Int): Color = when {
    delay >= 800 -> Oryvex.destructive
    delay >= 300 -> Oryvex.warning
    else -> Oryvex.success
}

/** A server's delay as a plain colored number; a moving placeholder while it is being measured. */
@Composable
fun Ping(server: Server, model: AppModel) {
    val delay = server.delay
    when {
        server.id in model.measuring -> Box(Modifier.size(width = 44.dp, height = 14.dp).clip(CircleShape).background(shimmer()))
        delay == null -> Unit
        delay <= 0 -> Text(stringResource(R.string.delay_failed), style = MaterialTheme.typography.labelMedium, color = Oryvex.destructive, maxLines = 1)
        else -> Row(verticalAlignment = Alignment.Bottom, horizontalArrangement = Arrangement.spacedBy(2.dp)) {
            Text(PersianDigits.format(delay), style = MaterialTheme.typography.titleSmall.copy(fontFamily = OryvexUiFont(), fontWeight = FontWeight.SemiBold), color = delayColor(delay), maxLines = 1)
            Text(stringResource(R.string.unit_ms), style = MaterialTheme.typography.labelSmall, color = Oryvex.mutedForeground, maxLines = 1)
        }
    }
}

/** The small round mark: the logo on its blue. */
@Composable
fun LogoMark(modifier: Modifier = Modifier) {
    Box(modifier.size(32.dp).clip(ItemShape).background(Oryvex.primary), contentAlignment = Alignment.Center) {
        Icon(painterResource(R.drawable.ic_notification), null, Modifier.size(20.dp), tint = Oryvex.primaryForeground)
    }
}
