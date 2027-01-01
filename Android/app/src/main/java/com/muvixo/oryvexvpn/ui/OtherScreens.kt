package com.muvixo.oryvexvpn.ui

import com.muvixo.oryvexvpn.PersianDigits

import android.content.Intent
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.RowScope
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.selection.toggleable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Checkbox
import androidx.compose.material3.Surface
import androidx.compose.material3.TextButton
import androidx.compose.material3.CheckboxDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.FocusRequester
import androidx.compose.ui.focus.focusRequester
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.graphics.drawable.toBitmap
import androidx.core.os.LocaleListCompat
import com.muvixo.oryvexvpn.AppModel
import com.muvixo.oryvexvpn.BuildConfig
import com.muvixo.oryvexvpn.InstalledApp
import com.muvixo.oryvexvpn.KeepUp
import com.muvixo.oryvexvpn.R
import com.muvixo.oryvexvpn.UpdateState
import kotlinx.coroutines.launch
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.togetherWith
import androidx.compose.animation.core.CubicBezierEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.scaleIn
import androidx.compose.animation.scaleOut
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import kotlinx.coroutines.delay

// ---------- Apps ----------

/** Which apps use the VPN; opened from Settings. */
@Composable
fun AppsPage(model: AppModel, filter: String, onFilter: (String) -> Unit, onBack: () -> Unit) {
    val apps = model.installedApps
    val chosen = model.chosenApps
    val needle = filter.trim().lowercase()
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        Row(Modifier.fillMaxWidth().height(48.dp), verticalAlignment = Alignment.CenterVertically) {
            // The arrow's own padding hangs outside, so its drawing lines up with the cards.
            val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
            Box(Modifier.offset(x = if (rtl) 12.dp else (-12).dp)) {
                BackAction(onBack)
            }
            Text(stringResource(R.string.apps_title), style = MaterialTheme.typography.titleLarge.copy(fontSize = 21.sp, lineHeight = 26.sp))
        }
        Spacer(Modifier.height(10.dp))
        LazyColumn(Modifier.weight(1f).fillMaxWidth(), contentPadding = PaddingValues(bottom = 12.dp), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            item {
                OryvexCard(padding = PaddingValues(0.dp)) {
                    ToggleRow(Icons.Split, stringResource(R.string.per_app_title), stringResource(if (model.perApp) R.string.per_app_on_hint else R.string.per_app_off_hint), model.perApp, { model.changePerApp(it) })
                }
            }
            if (!model.perApp) return@LazyColumn
            item {
                Spacer(Modifier.height(10.dp))
                SearchField(filter, onFilter, stringResource(R.string.search_apps))
                Text(com.muvixo.oryvexvpn.PersianDigits.format(stringResource(R.string.apps_chosen, chosen.size)), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(start = 2.dp, top = 10.dp, bottom = 4.dp))
            }
            if (apps == null) {
                item { Text(stringResource(R.string.loading_apps), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(8.dp)) }
            } else {
                val shown = apps
                    .filter { needle.isEmpty() || it.label.lowercase().contains(needle) || it.packageName.contains(needle) }
                    .sortedBy { if (it.packageName in chosen) 0 else 1 }
                items(shown, key = { it.packageName }) { app -> AppRow(app, app.packageName in chosen) { model.toggleApp(app.packageName) } }
            }
        }
    }
}

@Composable
private fun BackAction(onBack: () -> Unit) {
    val rtl = LocalLayoutDirection.current == LayoutDirection.Rtl
    // The chevron points forward, so backward is its mirror in left-to-right text.
    Box(Modifier.size(48.dp).clip(ItemShape).clickable(onClick = onBack), contentAlignment = Alignment.Center) {
        Icon(Icons.ChevronRight, stringResource(R.string.back), Modifier.size(22.dp).then(if (rtl) Modifier else Modifier.mirrored()), tint = Oryvex.foreground)
    }
}

@Composable
private fun AppRow(app: InstalledApp, on: Boolean, onToggle: () -> Unit) {
    Row(
        Modifier
            .fillMaxWidth()
            .heightIn(min = 60.dp)
            .clip(ItemShape)
            .toggleable(on, role = Role.Checkbox, onValueChange = { onToggle() })
            .padding(horizontal = 8.dp, vertical = 6.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        val icon = remember(app.packageName) { runCatching { app.icon?.toBitmap(96, 96)?.asImageBitmap() }.getOrNull() }
        if (icon != null) Image(icon, null, Modifier.size(38.dp).clip(ControlShape)) else Box(Modifier.size(38.dp).clip(ControlShape).background(Oryvex.muted))
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(app.label, style = MaterialTheme.typography.titleSmall, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(app.packageName, style = MaterialTheme.typography.bodySmall.copy(fontFamily = OryvexMonoFont(), fontSize = 11.sp), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        Checkbox(
            checked = on,
            onCheckedChange = null,
            colors = CheckboxDefaults.colors(checkedColor = Oryvex.primary, uncheckedColor = Oryvex.mutedForeground, checkmarkColor = Oryvex.primaryForeground),
        )
    }
}

@Composable
fun SearchField(value: String, onChange: (String) -> Unit, hint: String, modifier: Modifier = Modifier, focus: Boolean = false) {
    val requester = remember { FocusRequester() }
    if (focus) LaunchedEffect(Unit) { runCatching { requester.requestFocus() } }
    Row(
        modifier
            .fillMaxWidth()
            .height(48.dp)
            .clip(ItemShape)
            .background(Oryvex.card)
            .border(1.dp, Oryvex.input, ItemShape)
            .padding(horizontal = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
    ) {
        Icon(Icons.Search, null, Modifier.size(18.dp), tint = Oryvex.mutedForeground)
        Spacer(Modifier.width(10.dp))
        Box(Modifier.weight(1f)) {
            if (value.isEmpty()) Text(hint, style = MaterialTheme.typography.bodyMedium, color = Oryvex.mutedForeground, maxLines = 1)
            BasicTextField(
                value = value,
                onValueChange = onChange,
                singleLine = true,
                textStyle = MaterialTheme.typography.bodyMedium,
                cursorBrush = SolidColor(Oryvex.brand),
                modifier = Modifier.fillMaxWidth().focusRequester(requester),
            )
        }
    }
}

// ---------- Logs ----------

private val ANSI = Regex("\u001B\\[[0-9;]*m")

private enum class Level { Info, Warning, Error }

private data class LogLine(val text: String, val level: Level)

private fun logLines(log: String): List<LogLine> = log.lines().map { it.replace(ANSI, "") }.filter { it.isNotBlank() }.map { line ->
    LogLine(
        line,
        when {
            line.contains("ERROR") || line.contains("FATAL") || line.contains("[Error]") -> Level.Error
            line.contains("WARN") || line.contains("[Warning]") -> Level.Warning
            else -> Level.Info
        },
    )
}

/** What sing-box, Xray and Free WARP wrote during the last connection, following the end unless you scroll up. */
@Composable
fun LogsPage(log: String) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    var lines by remember { mutableStateOf<List<LogLine>>(emptyList()) }
    var loadingLogs by remember { mutableStateOf(log.isNotEmpty()) }
    LaunchedEffect(log) {
        if (log.isEmpty()) {
            lines = emptyList()
            loadingLogs = false
        } else {
            if (lines.isEmpty()) loadingLogs = true
            val parsed = kotlinx.coroutines.withContext(kotlinx.coroutines.Dispatchers.Default) { logLines(log) }
            lines = parsed
            loadingLogs = false
        }
    }
    var filter by remember { mutableStateOf<Level?>(null) }
    val lang = remember { com.muvixo.oryvexvpn.LogTranslator.currentLang() }
    var autoTranslate by remember { mutableStateOf(lang != "en") }
    val translated = remember { mutableStateMapOf<String, String>() }
    val shown = remember(lines, filter) { if (filter == null) lines else lines.filter { it.level == filter } }
    LaunchedEffect(shown.size, autoTranslate, lang) {
        if (!autoTranslate || lang == "en" || shown.isEmpty()) return@LaunchedEffect
        for (line in shown.takeLast(60)) {
            if (translated.containsKey(line.text)) continue
            val (inst, matched) = com.muvixo.oryvexvpn.LogTranslator.instant(line.text, lang)
            if (matched) {
                translated[line.text] = inst
            } else if (com.muvixo.oryvexvpn.LogTranslator.needsRemote(inst, lang)) {
                val res = com.muvixo.oryvexvpn.LogTranslator.translateRemote(inst, lang)
                if (res != inst) translated[line.text] = res
            }
        }
    }
    val list = rememberLazyListState()
    var following by remember { mutableStateOf(true) }
    LaunchedEffect(list.isScrollInProgress) {
        if (list.isScrollInProgress) return@LaunchedEffect
        val info = list.layoutInfo
        val last = info.visibleItemsInfo.lastOrNull()
        following = last == null || last.index >= info.totalItemsCount - 1
    }
    LaunchedEffect(shown.size, filter) { if (following && shown.isNotEmpty()) list.scrollToItem(shown.lastIndex) }
    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        AppHeader(stringResource(R.string.logs_title), { HeaderTile(Icons.TerminalWindowFill) }) {
            HeaderAction(Icons.Copy, stringResource(R.string.copy), { copy(context, log) }, enabled = log.isNotEmpty())
            HeaderAction(Icons.Share2, stringResource(R.string.share), {
                val send = Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, log)
                context.startActivity(Intent.createChooser(send, null))
            }, enabled = log.isNotEmpty())
        }
        Spacer(Modifier.height(10.dp))
        if (lines.isNotEmpty()) {
            Row(Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()), horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                ChipTab(stringResource(R.string.filter_all), lines.size, filter == null, { filter = null })
                ChipTab(stringResource(R.string.filter_errors), lines.count { it.level == Level.Error }, filter == Level.Error, { filter = Level.Error })
                ChipTab(stringResource(R.string.filter_warnings), lines.count { it.level == Level.Warning }, filter == Level.Warning, { filter = Level.Warning })
                if (lang != "en") {
                    ChipTab(stringResource(R.string.logs_auto_translate), null, autoTranslate, { autoTranslate = !autoTranslate })
                }
            }
        }
        OryvexCard(Modifier.weight(1f), padding = PaddingValues(0.dp)) {
            if (loadingLogs) {
                Column(Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    androidx.compose.material3.CircularProgressIndicator(Modifier.size(28.dp), color = Oryvex.brand, strokeWidth = 2.5.dp)
                    Spacer(Modifier.height(12.dp))
                    Text(stringResource(R.string.logs_loading), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
                }
            } else if (lines.isEmpty()) {
                Column(Modifier.fillMaxSize().padding(24.dp), horizontalAlignment = Alignment.CenterHorizontally, verticalArrangement = Arrangement.Center) {
                    Icon(Icons.ScrollText, null, Modifier.size(28.dp), tint = Oryvex.brand)
                    Spacer(Modifier.height(10.dp))
                    Text(stringResource(R.string.log_empty), style = MaterialTheme.typography.bodySmall)
                }
            } else {
                Box(Modifier.fillMaxSize()) {
                    // Logs read left to right in every language.
                    CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Ltr) {
                        LazyColumn(Modifier.fillMaxSize(), state = list, contentPadding = PaddingValues(horizontal = 14.dp, vertical = 12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            itemsIndexed(shown) { _, line ->
                                val displayLine = if (autoTranslate && lang != "en") {
                                    translated[line.text] ?: com.muvixo.oryvexvpn.LogTranslator.instant(line.text, lang).first
                                } else line.text
                                val tagged = com.muvixo.oryvexvpn.LogTranslator.splitLogTag(displayLine)
                                val isRtlBody = com.muvixo.oryvexvpn.LogTranslator.hasPersian(tagged.body)
                                val textColor = when (line.level) {
                                    Level.Error -> Oryvex.destructive
                                    Level.Warning -> Oryvex.warning
                                    Level.Info -> Oryvex.foreground.copy(alpha = 0.88f)
                                }
                                Row(
                                    Modifier.fillMaxWidth(),
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalAlignment = Alignment.Top,
                                ) {
                                    if (tagged.tag != null) {
                                        Text(
                                            tagged.tag,
                                            style = MaterialTheme.typography.labelSmall.copy(fontFamily = OryvexMonoFont(), fontSize = 10.sp),
                                            color = Oryvex.brand,
                                            maxLines = 1,
                                            modifier = Modifier
                                                .clip(RoundedCornerShape(4.dp))
                                                .background(Oryvex.brand.copy(alpha = 0.12f))
                                                .padding(horizontal = 5.dp, vertical = 1.dp),
                                        )
                                    }
                                    CompositionLocalProvider(LocalLayoutDirection provides if (isRtlBody) LayoutDirection.Rtl else LayoutDirection.Ltr) {
                                        Text(
                                            tagged.body,
                                            modifier = Modifier.weight(1f),
                                            style = MaterialTheme.typography.bodySmall.copy(
                                                fontFamily = if (isRtlBody) MaterialTheme.typography.bodySmall.fontFamily else OryvexMonoFont(),
                                                fontSize = 11.5.sp,
                                                lineHeight = 18.sp,
                                            ),
                                            color = textColor,
                                        )
                                    }
                                }
                            }
                        }
                    }
                    if (!following) {
                        Box(
                            Modifier.align(Alignment.BottomCenter).padding(bottom = 6.dp).height(48.dp).clickable {
                                following = true
                                scope.launch { list.scrollToItem(shown.lastIndex.coerceAtLeast(0)) }
                            },
                            contentAlignment = Alignment.Center,
                        ) {
                            Row(Modifier.height(38.dp).clip(CircleShape).background(Oryvex.sidebarAccent).border(1.dp, Oryvex.input, CircleShape).padding(horizontal = 14.dp), verticalAlignment = Alignment.CenterVertically) {
                                Icon(Icons.ArrowDown, null, Modifier.size(15.dp), tint = Oryvex.foreground)
                                Spacer(Modifier.width(6.dp))
                                Text(stringResource(R.string.latest), style = MaterialTheme.typography.labelMedium)
                            }
                        }
                    }
                }
            }
        }
        Spacer(Modifier.height(10.dp))
    }
}

// ---------- Settings ----------

private enum class MobileSettingsTab { All, Routing, Tunnels, Connection, Warp, System, Appearance, About }

private val AccentEmerald = Color(0xFF34D399)
private val AccentSky = Color(0xFF38BDF8)
private val AccentAmber = Color(0xFFFBBF24)
private val AccentIndigo = Color(0xFF818CF8)
private val AccentBlue = Color(0xFF60A5FA)
private val AccentTeal = Color(0xFF2DD4BF)
private val AccentSlate = Color(0xFF94A3B8)

@Composable
private fun SetGroup(
    title: String,
    icon: ImageVector = Icons.SlidersHorizontal,
    accent: Color = Oryvex.brand,
    content: @Composable () -> Unit,
) {
    Column(
        Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(20.dp))
            .background(Oryvex.card)
            .border(1.dp, Oryvex.border, RoundedCornerShape(20.dp)),
    ) {
        Row(
            Modifier
                .fillMaxWidth()
                .background(accent.copy(alpha = 0.06f))
                .padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            Box(
                Modifier
                    .size(30.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(accent.copy(alpha = 0.16f))
                    .border(1.dp, accent.copy(alpha = 0.35f), RoundedCornerShape(10.dp)),
                contentAlignment = Alignment.Center,
            ) {
                Icon(icon, null, Modifier.size(16.dp), tint = accent)
            }
            Text(
                title,
                style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.Bold),
                color = Oryvex.foreground,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
            )
        }
        HorizontalDivider(color = Oryvex.border)
        content()
    }
}

@Composable
private fun SetRow(
    icon: ImageVector,
    title: String,
    line: String?,
    modifier: Modifier = Modifier,
    accent: Color = Oryvex.brand,
    trailing: @Composable RowScope.() -> Unit,
) {
    Row(modifier.fillMaxWidth().heightIn(min = 64.dp).padding(horizontal = 14.dp, vertical = 10.dp), verticalAlignment = Alignment.CenterVertically) {
        Box(
            Modifier
                .size(34.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(accent.copy(alpha = 0.12f))
                .border(1.dp, accent.copy(alpha = 0.22f), RoundedCornerShape(10.dp)),
            contentAlignment = Alignment.Center,
        ) {
            Icon(icon, null, Modifier.size(18.dp), tint = accent)
        }
        Spacer(Modifier.width(12.dp))
        Column(Modifier.weight(1f)) {
            Text(title, style = MaterialTheme.typography.titleSmall)
            if (line != null) Text(line, style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
        }
        Spacer(Modifier.width(10.dp))
        trailing()
    }
}

@Composable
private fun ToggleRow(icon: ImageVector, title: String, line: String, on: Boolean, onChange: (Boolean) -> Unit, accent: Color = Oryvex.brand) {
    SetRow(icon, title, line, Modifier.toggleable(on, role = Role.Switch, onValueChange = onChange), accent = accent) { OryvexSwitch(on, null) }
}

@Composable
private fun LinkRow(icon: ImageVector, title: String, line: String?, value: String? = null, accent: Color = Oryvex.brand, onClick: () -> Unit) {
    SetRow(icon, title, line, Modifier.clickable(onClick = onClick), accent = accent) {
        if (value != null) {
            Text(value, style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Spacer(Modifier.width(4.dp))
        }
        DirectionalIcon(Icons.ChevronRight, null, Modifier.size(19.dp))
    }
}

@Composable
private fun ModeTileGrid(perApp: Boolean, onSelect: (Boolean) -> Unit) {
    val options = listOf(
        Triple(false, stringResource(R.string.mode_full), Icons.Globe),
        Triple(true, stringResource(R.string.mode_per_app), Icons.Split),
    )
    Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
        for ((value, label, icon) in options) {
            val active = perApp == value
            val shape = RoundedCornerShape(15.dp)
            Row(
                Modifier
                    .weight(1f)
                    .clip(shape)
                    .background(if (active) Oryvex.primary.copy(alpha = 0.16f) else Color.White.copy(alpha = 0.03f))
                    .border(
                        width = if (active) 1.5.dp else 1.dp,
                        color = if (active) Oryvex.brand else Oryvex.border,
                        shape = shape,
                    )
                    .clickable { onSelect(value) }
                    .padding(horizontal = 12.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(9.dp),
            ) {
                Box(
                    Modifier
                        .size(32.dp)
                        .clip(RoundedCornerShape(9.dp))
                        .background(if (active) Oryvex.primary else Color.White.copy(alpha = 0.06f)),
                    contentAlignment = Alignment.Center,
                ) {
                    Icon(icon, null, Modifier.size(17.dp), tint = if (active) Oryvex.primaryForeground else Oryvex.mutedForeground)
                }
                Text(
                    label,
                    style = MaterialTheme.typography.titleSmall.copy(fontWeight = FontWeight.SemiBold),
                    color = if (active) Oryvex.foreground else Oryvex.mutedForeground,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f),
                )
                Box(
                    Modifier
                        .size(18.dp)
                        .clip(CircleShape)
                        .background(if (active) Oryvex.brand else Color.Transparent)
                        .border(1.dp, if (active) Oryvex.brand else Oryvex.border, CircleShape),
                    contentAlignment = Alignment.Center,
                ) {
                    if (active) Icon(Icons.Check, null, Modifier.size(11.dp), tint = Color.White)
                }
            }
        }
    }
}

private enum class SettingsSheet { Language, Credits, Privacy, RemoteShare, Themes, Advanced, WarpScanner, CfCdnScanner, Mirror, DiscordRpc, HealthTimeout }

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SettingsPage(model: AppModel, onOpenApps: () -> Unit) {
    val ctx = LocalContext.current
    LaunchedEffect(Unit) { OryvexPrefs.load(ctx) }
    var sheet by remember { mutableStateOf<SettingsSheet?>(null) }
    var confirmReset by remember { mutableStateOf(false) }
    var selectedTab by remember { mutableStateOf(MobileSettingsTab.All) }
    val tags = listOf("", "fa", "en", "ru", "zh-CN")
    val current = AppCompatDelegate.getApplicationLocales().toLanguageTags()
    val chosenLanguage = tags.firstOrNull { it.isNotEmpty() && current.startsWith(it) } ?: ""
    val languages = mapOf("" to stringResource(R.string.language_system), "fa" to stringResource(R.string.language_fa), "en" to stringResource(R.string.language_en), "ru" to stringResource(R.string.language_ru), "zh-CN" to stringResource(R.string.language_zh))
    val discordStatus = com.muvixo.oryvexvpn.DiscordRpcManager.liveStatus
    val discordSummary = when (discordStatus) {
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Connected -> stringResource(R.string.discord_status_connected, discordStatus.username)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Connecting -> stringResource(R.string.discord_status_connecting)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Reconnecting -> stringResource(R.string.discord_status_reconnecting)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Disconnected -> stringResource(R.string.discord_status_disconnected)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Error -> stringResource(R.string.discord_status_error, discordStatus.message)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.NotConfigured -> stringResource(R.string.discord_status_no_token)
        is com.muvixo.oryvexvpn.DiscordRpcManager.RpcStatus.Disabled -> stringResource(R.string.discord_status_disabled)
    }

    val categoryTabs = listOf(
        Triple(MobileSettingsTab.All, stringResource(R.string.filter_all), Icons.SquaresFour),
        Triple(MobileSettingsTab.Routing, stringResource(R.string.settings_group_routing), Icons.Split),
        Triple(MobileSettingsTab.Tunnels, stringResource(R.string.settings_group_tunnels), Icons.ShieldCheck),
        Triple(MobileSettingsTab.Connection, stringResource(R.string.connection), Icons.Activity),
        Triple(MobileSettingsTab.Warp, stringResource(R.string.settings_group_warp), Icons.Zap),
        Triple(MobileSettingsTab.System, stringResource(R.string.settings_group_system), Icons.Power),
        Triple(MobileSettingsTab.Appearance, stringResource(R.string.appearance), Icons.Sparkles),
        Triple(MobileSettingsTab.About, stringResource(R.string.about), Icons.Info),
    )

    Column(Modifier.fillMaxSize().padding(horizontal = 16.dp)) {
        AppHeader(stringResource(R.string.settings_title), { HeaderTile(Icons.SlidersHorizontalFill) })
        Spacer(Modifier.height(8.dp))

        // Responsive category filter chips
        Row(
            Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState())
                .padding(bottom = 10.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
        ) {
            for ((tab, label, icon) in categoryTabs) {
                val active = selectedTab == tab
                val chipShape = RoundedCornerShape(12.dp)
                Row(
                    Modifier
                        .clip(chipShape)
                        .background(if (active) Oryvex.primary.copy(alpha = 0.18f) else Oryvex.card)
                        .border(1.dp, if (active) Oryvex.brand else Oryvex.border, chipShape)
                        .clickable { selectedTab = tab }
                        .padding(horizontal = 12.dp, vertical = 8.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                ) {
                    Icon(icon, null, Modifier.size(14.dp), tint = if (active) Oryvex.brand else Oryvex.mutedForeground)
                    Text(
                        label,
                        style = MaterialTheme.typography.labelMedium.copy(fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium),
                        color = if (active) Oryvex.foreground else Oryvex.mutedForeground,
                        maxLines = 1,
                    )
                }
            }
        }

        AnimatedContent(
            targetState = selectedTab,
            modifier = Modifier.weight(1f).fillMaxWidth(),
            transitionSpec = {
                (fadeIn(tween(200, easing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f))) + scaleIn(initialScale = 0.985f, animationSpec = tween(200)))
                    .togetherWith(fadeOut(tween(140)))
            },
            label = "settings_tab_transition",
        ) { activeTab ->
        Column(Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(bottom = 18.dp), verticalArrangement = Arrangement.spacedBy(14.dp)) {
            // 1. Routing & Split Tunneling
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.Routing) {
                SetGroup(stringResource(R.string.settings_group_routing), Icons.Split, AccentEmerald) {
                    Column(Modifier.padding(14.dp)) {
                        ModeTileGrid(perApp = model.perApp, onSelect = { model.changePerApp(it) })
                        Row(
                            Modifier
                                .fillMaxWidth()
                                .padding(top = 10.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(Color.White.copy(alpha = 0.03f))
                                .border(1.dp, Oryvex.border, RoundedCornerShape(12.dp))
                                .padding(horizontal = 11.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.Top,
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Icon(Icons.Info, null, Modifier.padding(top = 2.dp).size(14.dp), tint = AccentEmerald)
                            Text(
                                stringResource(if (model.perApp) R.string.mode_per_app_hint else R.string.mode_full_hint),
                                style = MaterialTheme.typography.bodySmall,
                                color = Oryvex.mutedForeground,
                                modifier = Modifier.weight(1f),
                            )
                        }
                    }
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(Icons.SquaresFour, stringResource(R.string.apps_on_vpn), if (model.perApp) com.muvixo.oryvexvpn.PersianDigits.format(stringResource(R.string.apps_count, model.chosenApps.size)) else stringResource(R.string.apps_every), accent = AccentEmerald, onClick = onOpenApps)
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.MapPin, stringResource(R.string.bypass_iran), stringResource(R.string.bypass_iran_hint), model.bypassIran, { model.changeBypassIran(it) }, accent = AccentEmerald)
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.MapPin, stringResource(R.string.bypass_russia), stringResource(R.string.bypass_russia_hint), model.bypassRussia, { model.changeBypassRussia(it) }, accent = AccentEmerald)
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.MapPin, stringResource(R.string.bypass_china), stringResource(R.string.bypass_china_hint), model.bypassChina, { model.changeBypassChina(it) }, accent = AccentEmerald)
                }
            }

            // 1b. OryDrive & Nimbex Tunnels
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.Tunnels) {
                SetGroup(stringResource(R.string.orydrive_title), Icons.ShieldCheck, AccentEmerald) {
                    OryDriveSetupCard(model)
                }
                SetGroup(stringResource(R.string.nimbex_title), Icons.Globe, AccentSky) {
                    NimbexSetupCard(model)
                }
            }

            // 2. Connection, Network & DNS
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.Connection) {
                SetGroup(stringResource(R.string.connection), Icons.Activity, AccentTeal) {
                    ToggleRow(Icons.Power, stringResource(R.string.auto_connect_title), stringResource(R.string.auto_connect_hint), model.autoConnect, { model.changeAutoConnect(it) }, accent = AccentTeal)
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.ShieldCheck, stringResource(R.string.real_connectivity_title), stringResource(R.string.real_connectivity_hint), model.realConnectivity, { model.changeRealConnectivity(it) }, accent = AccentTeal)
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(
                        Icons.Activity,
                        stringResource(R.string.health_timeout_title),
                        stringResource(R.string.health_timeout_hint),
                        if (model.healthTimeoutSec <= 0) stringResource(R.string.health_timeout_unlimited) else com.muvixo.oryvexvpn.PersianDigits.format(stringResource(R.string.health_timeout_sec_value, model.healthTimeoutSec)),
                        accent = AccentTeal,
                    ) { sheet = SettingsSheet.HealthTimeout }
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.Globe, stringResource(R.string.enable_ipv6_title), stringResource(R.string.enable_ipv6_hint), model.enableIpv6, { model.changeEnableIpv6(it) }, accent = AccentTeal)
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.Zap, stringResource(R.string.fake_ip), stringResource(R.string.fake_ip_hint), model.fakeIp, { model.changeFakeIp(it) }, accent = AccentTeal)
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(
                        Icons.WifiHigh,
                        stringResource(R.string.remote_share_title),
                        stringResource(if (model.remoteShare.enabled) R.string.remote_share_on_summary else R.string.remote_share_off_summary, model.remoteShare.port),
                        accent = AccentTeal,
                    ) { sheet = SettingsSheet.RemoteShare }
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.ScrollText, stringResource(R.string.detailed_log), stringResource(R.string.detailed_log_hint), model.detailedLog, { model.changeDetailedLog(it) }, accent = AccentTeal)
                }
            }

            // 3. WARP Engine & Scanners
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.Warp) {
                SetGroup(stringResource(R.string.settings_group_warp), Icons.Zap, AccentAmber) {
                    LinkRow(Icons.SlidersHorizontal, stringResource(R.string.adv_settings_title), stringResource(R.string.settings_advanced_hint), accent = AccentAmber) { sheet = SettingsSheet.Advanced }
                    HorizontalDivider(color = Oryvex.border)
                    val activeWarpEp = OryvexPrefs.getStr(ctx, "warp_custom_endpoint", "").ifEmpty { null }
                    val activeCfIp = OryvexPrefs.getStr(ctx, "custom_cf_ip", "").ifEmpty { null }
                    LinkRow(Icons.Zap, stringResource(R.string.warp_scanner_title), stringResource(R.string.warp_scanner_hint), activeWarpEp, accent = AccentAmber) { sheet = SettingsSheet.WarpScanner }
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(Icons.Wrench, stringResource(R.string.cf_cdn_scanner_title), stringResource(R.string.cf_cdn_scanner_hint), activeCfIp, accent = AccentAmber) { sheet = SettingsSheet.CfCdnScanner }
                }
            }

            // 4. System & Notifications (Android) + Discord RPC
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.System) {
                SetGroup(stringResource(R.string.settings_group_system), Icons.Power, AccentSky) {
                    val phone = androidx.compose.ui.platform.LocalContext.current
                    LinkRow(
                        Icons.Power,
                        stringResource(R.string.background_title),
                        stringResource(if (model.backgroundAllowed) R.string.background_on else R.string.background_off),
                        accent = AccentSky,
                    ) { KeepUp.ask(phone) }
                    HorizontalDivider(color = Oryvex.border)
                    ToggleRow(Icons.Activity, stringResource(R.string.speed_notif_title), stringResource(R.string.speed_notif_hint), model.showSpeedNotif, { model.changeShowSpeedNotif(it) }, accent = AccentSky)
                }

                SetGroup(stringResource(R.string.discord_rpc_title), Icons.Sparkles, AccentIndigo) {
                    LinkRow(Icons.Sparkles, stringResource(R.string.discord_rpc_title), discordSummary, accent = AccentIndigo) { sheet = SettingsSheet.DiscordRpc }
                }
            }

            // 5. Appearance & Language
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.Appearance) {
                SetGroup(stringResource(R.string.appearance), Icons.Sparkles, AccentBlue) {
                    LinkRow(Icons.Languages, stringResource(R.string.language), null, languages.getValue(chosenLanguage), accent = AccentBlue) { sheet = SettingsSheet.Language }
                    HorizontalDivider(color = Oryvex.border)
                    val themeTitle = OryvexThemes.byId(OryvexPrefs.currentThemeId).let { if (com.muvixo.oryvexvpn.PersianDigits.isPersian()) it.nameFa else it.name }
                    LinkRow(Icons.Sparkles, stringResource(R.string.settings_color_theme), null, themeTitle, accent = AccentBlue) { sheet = SettingsSheet.Themes }
                }
            }

            // 6. Updates, Mirror & About
            if (activeTab == MobileSettingsTab.All || activeTab == MobileSettingsTab.About) {
                SetGroup(stringResource(R.string.about), Icons.Info, AccentSlate) {
                    LinkRow(Icons.RefreshCw, stringResource(R.string.mirror_settings_title), stringResource(R.string.mirror_settings_hint), accent = AccentSky) { sheet = SettingsSheet.Mirror }
                    HorizontalDivider(color = Oryvex.border)
                    val update = model.update
                    LinkRow(
                        Icons.Download,
                        update.info?.let { stringResource(R.string.update_to, it.version) } ?: stringResource(R.string.update_check),
                        when {
                            model.checkingUpdate -> stringResource(R.string.update_checking)
                            update is UpdateState.Downloading -> stringResource(R.string.update_downloading, (update.done * 100).toInt())
                            else -> null
                        },
                        accent = AccentSky,
                    ) { model.openUpdate() }
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(Icons.Info, stringResource(R.string.version, PersianDigits.format(BuildConfig.VERSION_NAME)), stringResource(R.string.licenses), accent = AccentSlate) { sheet = SettingsSheet.Credits }
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(Icons.ShieldCheck, stringResource(R.string.privacy_title), null, accent = AccentSlate) { sheet = SettingsSheet.Privacy }
                    HorizontalDivider(color = Oryvex.border)
                    val context = androidx.compose.ui.platform.LocalContext.current
                    LinkRow(Icons.Send, stringResource(R.string.telegram_channel), stringResource(R.string.telegram_text), accent = Color(0xFF2AABEE)) { openTelegram(context) }
                    HorizontalDivider(color = Oryvex.border)
                    LinkRow(Icons.Trash2, stringResource(R.string.reset_defaults_title), stringResource(R.string.reset_defaults_hint), accent = Oryvex.destructive) { confirmReset = true }
                }
            }
        }
        }
    }
    if (confirmReset) {
        OryvexConfirmModal(
            title = stringResource(R.string.reset_defaults_title),
            message = stringResource(R.string.reset_defaults_confirm),
            confirmLabel = stringResource(R.string.reset_defaults_action),
            cancelLabel = stringResource(R.string.cancel),
            destructive = true,
            onDismiss = { confirmReset = false },
            onConfirm = {
                confirmReset = false
                model.resetAllSettings()
                OryvexPrefs.resetToDefaults(ctx)
                OryvexToast.show(ctx.getString(R.string.reset_defaults_done), OryvexToastKind.Success)
            },
        )
    }
    val open = sheet ?: return
    if (open == SettingsSheet.RemoteShare) {
        RemoteShareSheet(model, onDismiss = { sheet = null })
        return
    }
    ModalBottomSheet(onDismissRequest = { sheet = null }, containerColor = Oryvex.popover) {
        Column(Modifier.padding(horizontal = 16.dp).padding(bottom = 24.dp)) {
            when (open) {
                SettingsSheet.Language -> {
                    Text(stringResource(R.string.language), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(bottom = 8.dp))
                    for (tag in tags) {
                        Row(
                            Modifier.fillMaxWidth().heightIn(min = 56.dp).clip(ItemShape).clickable {
                                sheet = null
                                if (tag != chosenLanguage) {
                                    OryvexPrefs.targetLanguageTag = tag
                                    OryvexPrefs.switchingLanguage = true
                                }
                            },
                            verticalAlignment = Alignment.CenterVertically,
                        ) {
                            val langFont = when (tag) {
                                "fa" -> Vazirmatn
                                "en" -> Geist
                                "ru", "zh-CN" -> Vazirmatn
                                else -> OryvexUiFont()
                            }
                            RadioMark(tag == chosenLanguage)
                            Spacer(Modifier.width(12.dp))
                            Text(languages.getValue(tag), style = MaterialTheme.typography.titleSmall.copy(fontFamily = langFont))
                        }
                    }
                    Text(stringResource(R.string.language_hint), style = MaterialTheme.typography.bodySmall, modifier = Modifier.padding(top = 4.dp))
                }
                SettingsSheet.Credits -> {
                    Text(stringResource(R.string.version, PersianDigits.format(BuildConfig.VERSION_NAME)), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(bottom = 8.dp))
                    Text(stringResource(R.string.credits), style = MaterialTheme.typography.bodySmall)
                }
                SettingsSheet.Privacy -> {
                    Text(stringResource(R.string.privacy_title), style = MaterialTheme.typography.titleLarge, modifier = Modifier.padding(bottom = 8.dp))
                    Text(stringResource(R.string.privacy_hint), style = MaterialTheme.typography.bodySmall)
                }
                SettingsSheet.Themes -> OryvexThemePickerSheet(onDismiss = { sheet = null })
            SettingsSheet.Advanced -> AdvancedSettingsSheet(onDismiss = { sheet = null })
            SettingsSheet.WarpScanner -> CfScannerSheet(onApplyIp = { ep -> OryvexPrefs.setStr(ctx, "warp_custom_endpoint", ep) }, onDismiss = { sheet = null }, fixedMode = "warp")
            SettingsSheet.CfCdnScanner -> CfScannerSheet(onApplyIp = { ip -> OryvexPrefs.setStr(ctx, "custom_cf_ip", ip) }, onDismiss = { sheet = null }, fixedMode = "cdn")
            SettingsSheet.Mirror -> MirrorSettingsSheet(onSynced = { model.refreshOfferedFromMirror() }, onDismiss = { sheet = null })
            SettingsSheet.DiscordRpc -> DiscordRpcSheet(onDismiss = { sheet = null })
            SettingsSheet.HealthTimeout -> HealthTimeoutSheet(
                currentSec = model.healthTimeoutSec,
                onSave = { sec ->
                    model.changeHealthTimeoutSec(sec)
                    sheet = null
                },
            )
            SettingsSheet.RemoteShare -> Unit
            }
        }
    }
}

@Composable
private fun HealthTimeoutSheet(currentSec: Int, onSave: (Int) -> Unit) {
    var input by remember(currentSec) { mutableStateOf(currentSec.toString()) }
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.health_timeout_title), style = MaterialTheme.typography.titleLarge)
        Text(stringResource(R.string.health_timeout_desc), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
        OutlinedTextField(
            value = input,
            onValueChange = { raw -> input = raw.filter { it.isDigit() } },
            label = { Text(stringResource(R.string.health_timeout_input_label)) },
            placeholder = { Text(stringResource(R.string.health_timeout_unlimited_hint)) },
            singleLine = true,
            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
            modifier = Modifier.fillMaxWidth(),
        )
        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlineButton(
                stringResource(R.string.health_timeout_unlimited_hint),
                { onSave(0) },
                Modifier.weight(1f),
            )
            PrimaryButton(
                stringResource(R.string.mirror_save),
                {
                    val parsed = input.trim().toIntOrNull()?.coerceAtLeast(0) ?: 0
                    onSave(parsed)
                },
                Modifier.weight(1f),
            )
        }
    }
}

@Composable
private fun MirrorSettingsSheet(onSynced: () -> Unit = {}, onDismiss: () -> Unit) {
    val ctx = androidx.compose.ui.platform.LocalContext.current
    var customUrl by remember { mutableStateOf(com.muvixo.oryvexvpn.MirrorClient.getCustomBaseUrl(ctx)) }
    var autoSync by remember { mutableStateOf(com.muvixo.oryvexvpn.MirrorClient.isAutoSync(ctx)) }
    var syncing by remember { mutableStateOf(false) }
    var statusText by remember {
        mutableStateOf(
            com.muvixo.oryvexvpn.MirrorClient.getLastSyncAt(ctx).let { ts ->
                if (ts > 0L) {
                    val count = com.muvixo.oryvexvpn.MirrorClient.getSyncedCount(ctx)
                    val ago = android.text.format.DateUtils.getRelativeTimeSpanString(ts, System.currentTimeMillis(), android.text.format.DateUtils.MINUTE_IN_MILLIS)
                    "$count · $ago"
                } else ""
            },
        )
    }
    var syncError by remember { mutableStateOf<String?>(null) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text(stringResource(R.string.mirror_settings_title), style = MaterialTheme.typography.titleLarge)
        Text(stringResource(R.string.mirror_settings_desc), style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)

        ToggleRow(
            Icons.RefreshCw,
            stringResource(R.string.mirror_auto_sync),
            stringResource(R.string.mirror_auto_sync_hint),
            autoSync,
            {
                autoSync = it
                com.muvixo.oryvexvpn.MirrorClient.setAutoSync(ctx, it)
            },
        )

        OutlinedTextField(
            value = customUrl,
            onValueChange = { customUrl = it },
            label = { Text(stringResource(R.string.mirror_custom_url)) },
            placeholder = { Text(com.muvixo.oryvexvpn.MirrorClient.MIRROR_BASE, maxLines = 1, overflow = TextOverflow.Ellipsis) },
            singleLine = true,
            modifier = Modifier.fillMaxWidth(),
        )

        Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            OutlineButton(
                stringResource(R.string.mirror_reset_default),
                {
                    customUrl = ""
                    com.muvixo.oryvexvpn.MirrorClient.setCustomBaseUrl(ctx, "")
                },
                Modifier.weight(1f),
            )
            PrimaryButton(
                stringResource(R.string.mirror_save),
                {
                    com.muvixo.oryvexvpn.MirrorClient.setCustomBaseUrl(ctx, customUrl)
                },
                Modifier.weight(1f),
            )
        }

        if (statusText.isNotEmpty()) {
            Text(
                stringResource(R.string.mirror_last_sync, statusText),
                style = MaterialTheme.typography.bodySmall,
                color = Oryvex.success,
            )
        }
        syncError?.let { err ->
            Text(
                stringResource(R.string.mirror_sync_failed, err),
                style = MaterialTheme.typography.bodySmall,
                color = Oryvex.destructive,
            )
        }

        PrimaryButton(
            if (syncing) stringResource(R.string.mirror_syncing) else stringResource(R.string.mirror_sync_now),
            {
                if (syncing) return@PrimaryButton
                com.muvixo.oryvexvpn.MirrorClient.setCustomBaseUrl(ctx, customUrl)
                syncing = true
                syncError = null
                Thread {
                    val res = com.muvixo.oryvexvpn.MirrorClient.syncAll(ctx)
                    android.os.Handler(android.os.Looper.getMainLooper()).post {
                        syncing = false
                        if (res.ok) {
                            statusText = "${res.syncedFiles}/${res.totalFiles}" + (if (res.manifestUpdatedAt.isNotEmpty()) " · ${res.manifestUpdatedAt.take(16).replace('T', ' ')}" else "")
                            onSynced()
                        } else {
                            syncError = res.error ?: "Failed"
                        }
                    }
                }.start()
            },
            Modifier.fillMaxWidth(),
            icon = Icons.RefreshCw,
            enabled = !syncing,
        )
    }
}

@Composable
private fun OryvexConfirmModal(
    title: String,
    message: String,
    confirmLabel: String,
    cancelLabel: String,
    destructive: Boolean = false,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit,
) {
    var shown by remember { mutableStateOf(false) }
    var closing by remember { mutableStateOf(false) }
    val scope = rememberCoroutineScope()

    LaunchedEffect(Unit) { shown = true }

    fun dismissAnimated(after: () -> Unit) {
        if (closing) return
        closing = true
        shown = false
        scope.launch {
            delay(180L)
            after()
        }
    }

    Dialog(
        onDismissRequest = { dismissAnimated(onDismiss) },
        properties = DialogProperties(usePlatformDefaultWidth = false),
    ) {
        AnimatedVisibility(
            visible = shown,
            enter = fadeIn(tween(210, easing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f))) +
                scaleIn(initialScale = 0.94f, animationSpec = tween(210, easing = CubicBezierEasing(0.16f, 1f, 0.3f, 1f))),
            exit = fadeOut(tween(170, easing = CubicBezierEasing(0.4f, 0f, 1f, 1f))) +
                scaleOut(targetScale = 0.94f, animationSpec = tween(170, easing = CubicBezierEasing(0.4f, 0f, 1f, 1f))),
        ) {
            Surface(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 24.dp),
                shape = androidx.compose.foundation.shape.RoundedCornerShape(20.dp),
                color = Oryvex.popover,
                border = androidx.compose.foundation.BorderStroke(1.dp, Oryvex.border),
            ) {
                Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Text(title, style = MaterialTheme.typography.titleLarge, color = Oryvex.foreground)
                    Text(message, style = MaterialTheme.typography.bodySmall, color = Oryvex.mutedForeground)
                    Row(
                        Modifier.fillMaxWidth().padding(top = 4.dp),
                        horizontalArrangement = Arrangement.End,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        TextButton(onClick = { dismissAnimated(onDismiss) }) {
                            Text(cancelLabel, color = Oryvex.brand)
                        }
                        Spacer(Modifier.width(8.dp))
                        TextButton(onClick = { dismissAnimated(onConfirm) }) {
                            Text(confirmLabel, color = if (destructive) Oryvex.destructive else Oryvex.brand)
                        }
                    }
                }
            }
        }
    }
}
