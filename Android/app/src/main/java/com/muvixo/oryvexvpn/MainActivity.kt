package com.muvixo.oryvexvpn

import android.Manifest
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import android.os.Bundle
import androidx.activity.compose.BackHandler
import androidx.compose.animation.animateContentSize
import androidx.compose.foundation.border
import androidx.compose.ui.draw.shadow
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.material3.Surface
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.animation.scaleOut
import androidx.compose.animation.scaleIn
import androidx.core.os.LocaleListCompat
import androidx.appcompat.app.AppCompatDelegate
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Snackbar
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.SnackbarResult
import androidx.compose.material3.Text
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.LocalConfiguration
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions
import com.muvixo.oryvexvpn.ui.AddServersSheetContent
import com.muvixo.oryvexvpn.ui.AppsPage
import com.muvixo.oryvexvpn.ui.BackgroundPrompt
import com.muvixo.oryvexvpn.ui.Oryvex
import com.muvixo.oryvexvpn.ui.OryvexPrefs
import com.muvixo.oryvexvpn.ui.OryvexTheme
import com.muvixo.oryvexvpn.ui.Vazirmatn
import com.muvixo.oryvexvpn.ui.BusyBar
import com.muvixo.oryvexvpn.ui.ConnectedLight
import com.muvixo.oryvexvpn.ui.EnterLinkDialog
import com.muvixo.oryvexvpn.ui.FreePage
import com.muvixo.oryvexvpn.ui.HomeScreen
import com.muvixo.oryvexvpn.ui.Icons
import com.muvixo.oryvexvpn.ui.ItemShape
import com.muvixo.oryvexvpn.ui.LogsPage
import com.muvixo.oryvexvpn.ui.PublicConfigsDialog
import com.muvixo.oryvexvpn.ui.ServersPage
import com.muvixo.oryvexvpn.ui.SettingsPage
import com.muvixo.oryvexvpn.ui.SweetAlertDialog
import com.muvixo.oryvexvpn.ui.TelegramInvite
import com.muvixo.oryvexvpn.ui.UpdateSheet
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.expandVertically
import androidx.compose.animation.shrinkVertically
import androidx.compose.animation.AnimatedContent
import androidx.compose.animation.core.FastOutLinearInEasing
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.tween
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.animation.togetherWith
import com.muvixo.oryvexvpn.ui.RemoteSharePage
import androidx.compose.foundation.Image
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.graphicsLayer
import androidx.compose.ui.layout.layout
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.ui.CfScannerSheet
import com.muvixo.oryvexvpn.ui.OryvexToastHost
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

enum class Screen { Home, Free, Servers, Share, Apps, Logs, Settings }

class MainActivity : AppCompatActivity() {
    private val model by lazy { App.model(this) }
    private var page by mutableStateOf(Screen.Home)

    /** The page on screen; the emulator test opens each one. */
    val shown get() = page

    fun show(screen: Screen) {
        page = screen
    }

    private val vpnPermission = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        model.permissionResult(result.resultCode == RESULT_OK)
    }

    /** The camera, for a config's or subscription's QR code (ZXing's own screen asks for the camera). */
    private val scan = registerForActivityResult(ScanContract()) { result ->
        result.contents?.takeIf { it.isNotBlank() }?.let {
            page = Screen.Servers
            model.addText(it)
        }
    }

    private fun startScan() {
        scan.launch(
            ScanOptions()
                .setDesiredBarcodeFormats(ScanOptions.QR_CODE)
                .setPrompt(getString(R.string.scan_prompt))
                .setBeepEnabled(false),
        )
    }

    // The app works without it; only the "connected" notification stays hidden.
    private val notificationPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) {}

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge()
        super.onCreate(savedInstanceState)
        savedInstanceState?.getString(PAGE)?.let { saved -> Screen.entries.firstOrNull { it.name == saved }?.let { page = it } }
        setContent {
            OryvexTheme {
                OryvexApp(model, page, { page = it }, onConnect = { model.toggle { vpnPermission.launch(it) } }, onScan = { startScan() })
            }
        }
        model.loadApps()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
            ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED
        ) {
            notificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
        }
        if (savedInstanceState == null) {
            handleIncoming(intent)
            model.updateSubscriptions(onlyStale = true)
            model.checkForUpdate()
            model.offerBackground()
            model.offerTelegramSoon()
            DiscordRpcManager.syncMirrorConfig(this)
            if (model.autoConnect && VpnState.status == VpnState.Status.Stopped) {
                runCatching { model.toggle { vpnPermission.launch(it) } }
            }
        }
    }

    override fun onStart() {
        super.onStart()
        model.visible = true
    }

    override fun onResume() {
        super.onResume()
        // Android's question about the background is drawn over OryvexVPN, so this comes after its answer.
        model.readBackground()
    }

    override fun onStop() {
        model.visible = false
        super.onStop()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        handleIncoming(intent)
    }

    override fun onSaveInstanceState(outState: Bundle) {
        super.onSaveInstanceState(outState)
        outState.putString(PAGE, page.name)
    }

    /** Links shared from another app, or opened from a browser. */
    private fun handleIncoming(intent: Intent?) {
        // The quick settings tile, when Android first has to allow the VPN.
        if (intent?.action == ACTION_CONNECT) {
            if (model.status == VpnState.Status.Stopped) model.toggle { vpnPermission.launch(it) }
            return
        }
        val text = when (intent?.action) {
            Intent.ACTION_SEND -> intent.getStringExtra(Intent.EXTRA_TEXT)
            Intent.ACTION_VIEW -> intent.dataString
            else -> null
        } ?: return
        page = Screen.Servers
        model.addText(text)
    }

    companion object {
        private const val PAGE = "page"
        const val ACTION_CONNECT = "com.muvixo.oryvexvpn.CONNECT"
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun OryvexApp(model: AppModel, page: Screen, onPage: (Screen) -> Unit, onConnect: () -> Unit, onScan: () -> Unit) {
    val context = LocalContext.current
    val snackbar = remember { SnackbarHostState() }
    var addSheet by remember { mutableStateOf(false) }
    var enterDialog by remember { mutableStateOf(false) }
    var publicDialog by remember { mutableStateOf(false) }
    var appFilter by rememberSaveable { mutableStateOf("") }
    var visited by remember { mutableStateOf(setOf(Screen.Home)) }
    if (page !in visited) visited = visited + page

    // Apps opens from Settings now, so back goes there.
    BackHandler(enabled = page != Screen.Home) { onPage(if (page == Screen.Apps) Screen.Settings else Screen.Home) }

    val message = model.message
    LaunchedEffect(message?.id) {
        val m = message ?: return@LaunchedEffect
        val text = context.getString(m.res, *m.args.toTypedArray())
        val action = when (m.action) {
            Message.Action.Reconnect -> context.getString(R.string.reconnect)
            Message.Action.AllowBackground -> context.getString(R.string.background_allow)
            null -> null
        }
        model.messageShown(m)
        // With an action it stays until it is answered, so the one about the background needs a way to say no.
        val result = snackbar.showSnackbar(text, actionLabel = action, withDismissAction = m.action != Message.Action.Reconnect)
        if (result == SnackbarResult.ActionPerformed) {
            when (m.action) {
                Message.Action.Reconnect -> model.reconnect()
                Message.Action.AllowBackground -> KeepUp.ask(context)
                null -> Unit
            }
        }
    }



    Scaffold(
        containerColor = Oryvex.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = {
            SnackbarHost(snackbar) { data ->
                Snackbar(data, containerColor = Color(0xFF0E0E13), contentColor = Color(0xFFF8FAFC), actionColor = Oryvex.brand, dismissActionContentColor = Oryvex.mutedForeground, shape = CircleShape)
            }
        },
        bottomBar = { OryvexBottomBar(page, onPage) },
    ) { inner ->
        Box(Modifier.fillMaxSize()) {
            ConnectedLight(model.running && page == Screen.Home)
            Column(Modifier.fillMaxSize().statusBarsPadding().padding(inner)) {
                Spacer(Modifier.height(4.dp))
                // Tests and updates show in their own lists; only the long search for public configs has a bar.
                val topBusyRes = model.busy?.takeIf { it == R.string.public_downloading || it == R.string.public_testing }
                var lastBusyRes by remember { mutableStateOf<Int?>(null) }
                if (topBusyRes != null) lastBusyRes = topBusyRes
                AnimatedVisibility(
                    visible = topBusyRes != null,
                    enter = expandVertically(tween(200, easing = FastOutSlowInEasing)) + fadeIn(tween(180)),
                    exit = shrinkVertically(tween(160, easing = FastOutLinearInEasing)) + fadeOut(tween(140)),
                ) {
                    lastBusyRes?.let { res ->
                        BusyBar(stringResource(res), Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                    }
                }
                // Zero-teardown keep-alive tab host: visited primary screens stay composed while inactive
                // tabs skip measure/layout/draw completely — instant 60FPS switching with preserved scroll state.
                Box(Modifier.weight(1f).fillMaxWidth()) {
                    KeepAliveTab(Screen.Home in visited, page == Screen.Home) {
                        HomeScreen(model, onConnect = onConnect, onOpenServers = { onPage(if (model.waySelected) Screen.Free else Screen.Servers) }, onAdd = { addSheet = true })
                    }
                    KeepAliveTab(Screen.Free in visited, page == Screen.Free) {
                        FreePage(model, onPublic = { publicDialog = true }, onPicked = { onPage(Screen.Home) })
                    }
                    KeepAliveTab(Screen.Servers in visited, page == Screen.Servers) {
                        ServersPage(model, onAdd = { addSheet = true }, onPublic = { publicDialog = true }, onPicked = { onPage(Screen.Home) })
                    }
                    KeepAliveTab(Screen.Share in visited, page == Screen.Share) {
                        RemoteSharePage(model)
                    }
                    KeepAliveTab(Screen.Settings in visited, page == Screen.Settings) {
                        SettingsPage(model, onOpenApps = { onPage(Screen.Apps) })
                    }
                    if (page == Screen.Apps) {
                        AppsPage(model, appFilter, { appFilter = it }, onBack = { onPage(Screen.Settings) })
                    }
                    if (page == Screen.Logs) {
                        LogsTabHost(model)
                    }
                }
            }
            OryvexToastHost(Modifier.align(Alignment.TopCenter))
            LanguageSwitchOverlay()
        }
    }

    if (addSheet) {
        ModalBottomSheet(onDismissRequest = { addSheet = false }, sheetState = rememberModalBottomSheetState(), containerColor = Oryvex.popover) {
            AddServersSheetContent(model, onDone = { addSheet = false }, onEnter = { enterDialog = true }, onPublic = { publicDialog = true }, onScan = onScan)
        }
    }
    if (model.updateSheet) UpdateSheet(model)
    BackgroundPrompt(model)
    TelegramInvite(model)
    SweetAlertDialog(
        alert = model.activeAlert,
        onDismiss = { model.dismissAlert() },
        onAction = { act ->
            when (act) {
                DiagnosticAlertActionId.RetryConnect -> onConnect()
                DiagnosticAlertActionId.OpenFree -> onPage(Screen.Free)
                DiagnosticAlertActionId.OpenWarpTools -> onPage(Screen.Free)
                DiagnosticAlertActionId.OpenServers -> onPage(Screen.Servers)
                DiagnosticAlertActionId.OpenSettings -> onPage(Screen.Settings)
                DiagnosticAlertActionId.OpenLogs -> onPage(Screen.Logs)
                DiagnosticAlertActionId.Dismiss -> Unit
            }
        },
    )
    if (enterDialog) {
        EnterLinkDialog(onAdd = {
            enterDialog = false
            onPage(Screen.Servers)
            model.addText(it)
        }, onDismiss = { enterDialog = false })
    }
    if (publicDialog) {
        PublicConfigsDialog(onConfirm = {
            publicDialog = false
            // Keep the user inside Nodes (Servers) so Public Configs load in their dedicated box here.
            onPage(Screen.Servers)
            model.findPublic()
        }, onDismiss = { publicDialog = false })
    }
}

@Composable
private fun KeepAliveTab(mounted: Boolean, active: Boolean, content: @Composable () -> Unit) {
    if (!mounted) return
    val alpha by animateFloatAsState(
        targetValue = if (active) 1f else 0f,
        animationSpec = tween(durationMillis = if (active) 115 else 0, easing = FastOutSlowInEasing),
        label = "tabFade",
    )
    Box(
        modifier = Modifier
            .fillMaxSize()
            .layout { measurable, constraints ->
                if (!active) {
                    layout(0, 0) {}
                } else {
                    val placeable = measurable.measure(constraints)
                    layout(placeable.width, placeable.height) {
                        placeable.place(0, 0)
                    }
                }
            }
            .graphicsLayer { this.alpha = alpha },
    ) {
        content()
    }
}

@Composable
private fun LogsTabHost(model: AppModel) {
    var log by remember { mutableStateOf("") }
    LaunchedEffect(Unit) {
        while (true) {
            log = withContext(Dispatchers.IO) { model.readLog() }
            delay(2_000)
        }
    }
    LogsPage(log)
}

@Composable
private fun OryvexBottomBar(page: Screen, onPage: (Screen) -> Unit) {
    val items: List<Triple<Screen, Int, Pair<ImageVector, ImageVector>>> = listOf(
        Triple(Screen.Home, R.string.nav_home, Icons.ShieldCheckNav to Icons.ShieldCheckFill),
        Triple(Screen.Free, R.string.nav_free, Icons.PlugsConnected to Icons.PlugsConnectedFill),
        Triple(Screen.Servers, R.string.nav_servers, Icons.Planet to Icons.PlanetFill),
        Triple(Screen.Share, R.string.nav_share, Icons.WifiHigh to Icons.WifiHighFill),
        Triple(Screen.Logs, R.string.nav_logs, Icons.TerminalWindow to Icons.TerminalWindowFill),
        Triple(Screen.Settings, R.string.nav_settings, Icons.SlidersHorizontal to Icons.SlidersHorizontalFill),
    )
    val current = if (page == Screen.Apps) Screen.Settings else page
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF050507))
            .navigationBarsPadding(),
    ) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(Color(0xFF1F1F26)))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            for ((target, label, icons) in items) {
                val on = current == target
                val pillBg by animateColorAsState(
                    targetValue = if (on) Oryvex.primary.copy(alpha = 0.14f) else Color.Transparent,
                    animationSpec = tween(200, easing = FastOutSlowInEasing),
                    label = "tabBg_${target.name}",
                )
                val barW by animateDpAsState(
                    targetValue = if (on) 24.dp else 0.dp,
                    animationSpec = tween(220, easing = FastOutSlowInEasing),
                    label = "tabBar_${target.name}",
                )
                val iconTint by animateColorAsState(
                    targetValue = if (on) Oryvex.brand else Color(0xFF94A3B8),
                    animationSpec = tween(190, easing = FastOutSlowInEasing),
                    label = "tabIcon_${target.name}",
                )
                val labelColor by animateColorAsState(
                    targetValue = if (on) Color(0xFFF8FAFC) else Color(0xFF94A3B8),
                    animationSpec = tween(190, easing = FastOutSlowInEasing),
                    label = "tabText_${target.name}",
                )
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(pillBg)
                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { onPage(target) }
                        .padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .width(barW)
                            .height(3.dp)
                            .clip(RoundedCornerShape(2.dp))
                            .background(Oryvex.primary),
                    )
                    Icon(
                        if (on) icons.second else icons.first,
                        stringResource(label),
                        Modifier.size(21.dp),
                        tint = iconTint,
                    )
                    Text(
                        text = stringResource(label),
                        style = MaterialTheme.typography.labelSmall.copy(
                            fontFamily = Vazirmatn,
                            fontSize = 10.sp,
                            fontWeight = if (on) FontWeight.SemiBold else FontWeight.Medium,
                        ),
                        color = labelColor,
                        maxLines = 1,
                        softWrap = false,
                        overflow = TextOverflow.Ellipsis,
                    )
                }
            }
        }
    }
}

@Composable
private fun LanguageSwitchOverlay() {
    val active = OryvexPrefs.switchingLanguage
    val targetTag = OryvexPrefs.targetLanguageTag

    LaunchedEffect(active, targetTag) {
        if (!active) return@LaunchedEffect
        delay(360)
        val locales = if (targetTag.isEmpty()) LocaleListCompat.getEmptyLocaleList() else LocaleListCompat.forLanguageTags(targetTag)
        AppCompatDelegate.setApplicationLocales(locales)
        delay(220)
        OryvexPrefs.switchingLanguage = false
    }

    val (title, subtitle) = when {
        targetTag.startsWith("fa") -> "در حال تغییر زبان برنامه…" to "لطفاً چند لحظه صبر کنید…"
        targetTag.startsWith("ru") -> "Смена языка приложения…" to "Пожалуйста, подождите…"
        targetTag.startsWith("zh") -> "正在切换应用语言…" to "请稍候…"
        targetTag.startsWith("en") -> "Changing app language…" to "Please wait a moment…"
        else -> stringResource(R.string.changing_language) to stringResource(R.string.changing_language_hint)
    }

    AnimatedVisibility(
        visible = active,
        enter = fadeIn(tween(200, easing = FastOutSlowInEasing)) + scaleIn(tween(220, easing = FastOutSlowInEasing), initialScale = 0.94f),
        exit = fadeOut(tween(180, easing = FastOutLinearInEasing)) + scaleOut(tween(180, easing = FastOutLinearInEasing), targetScale = 0.95f),
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color.Black.copy(alpha = 0.84f))
                .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) {},
            contentAlignment = Alignment.Center,
        ) {
            Surface(
                shape = RoundedCornerShape(22.dp),
                color = Oryvex.card,
                border = androidx.compose.foundation.BorderStroke(1.dp, Oryvex.border),
                modifier = Modifier.padding(horizontal = 32.dp),
            ) {
                Column(
                    modifier = Modifier.padding(horizontal = 28.dp, vertical = 24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .size(56.dp)
                            .clip(RoundedCornerShape(16.dp))
                            .background(Oryvex.primary.copy(alpha = 0.14f))
                            .border(1.dp, Oryvex.primary.copy(alpha = 0.4f), RoundedCornerShape(16.dp)),
                        contentAlignment = Alignment.Center,
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(34.dp),
                            strokeWidth = 2.6.dp,
                            color = Oryvex.brand,
                            trackColor = Oryvex.border,
                        )
                    }
                    Text(
                        text = title,
                        style = MaterialTheme.typography.titleMedium.copy(fontFamily = Vazirmatn, fontWeight = FontWeight.SemiBold),
                        color = Oryvex.foreground,
                        textAlign = TextAlign.Center,
                    )
                    Text(
                        text = subtitle,
                        style = MaterialTheme.typography.bodySmall.copy(fontFamily = Vazirmatn),
                        color = Oryvex.mutedForeground,
                        textAlign = TextAlign.Center,
                    )
                }
            }
        }
    }
}
