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
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.unit.sp
import com.muvixo.oryvexvpn.ui.CfScannerSheet
import com.muvixo.oryvexvpn.ui.OryvexToastHost
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext

enum class Screen { Home, Free, Servers, Share, Share, Apps, Logs, Settings }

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
    var endpointScannerSheet by remember { mutableStateOf(false) }
    var appFilter by rememberSaveable { mutableStateOf("") }
    var log by remember { mutableStateOf("") }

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

    // The log follows the connection while it is on screen.
    LaunchedEffect(page) {
        while (page == Screen.Logs) {
            log = withContext(Dispatchers.IO) { model.readLog() }
            delay(2_000)
        }
    }

    Scaffold(
        containerColor = Oryvex.background,
        contentWindowInsets = WindowInsets(0, 0, 0, 0),
        snackbarHost = {
            SnackbarHost(snackbar) { data ->
                Snackbar(data, containerColor = Color(0xFF131B2E), contentColor = Color(0xFFF8FAFC), actionColor = Oryvex.brand, dismissActionContentColor = Oryvex.mutedForeground, shape = CircleShape)
            }
        },
        topBar = {
            OryvexTopBar(
                running = model.running,
                busy = model.busy != null,
                onAutoScan = { endpointScannerSheet = true },
            )
        },
        bottomBar = { OryvexBottomBar(page, onPage) },
    ) { inner ->
        Box(Modifier.fillMaxSize()) {
            ConnectedLight(model.running && page == Screen.Home)
            Column(Modifier.fillMaxSize().padding(inner)) {
                Spacer(Modifier.height(4.dp))
                // Tests and updates show in their own lists; only the long search for public configs has a bar.
                model.busy?.takeIf { it == R.string.public_downloading || it == R.string.public_testing }?.let {
                    BusyBar(stringResource(it), Modifier.padding(horizontal = 16.dp, vertical = 6.dp))
                }
                // Each page lays itself out: the dashboard fits the screen, the others scroll what they need to.
                AnimatedContent(
                    targetState = page,
                    transitionSpec = {
                        (fadeIn(tween(200, easing = FastOutSlowInEasing)) +
                            slideInVertically(tween(210, easing = FastOutSlowInEasing)) { it / 32 }) togetherWith
                            (fadeOut(tween(150, easing = FastOutLinearInEasing)) +
                                slideOutVertically(tween(150, easing = FastOutLinearInEasing)) { -it / 40 })
                    },
                    label = "oryvex_page",
                    modifier = Modifier.weight(1f),
                ) { activePage ->
                    when (activePage) {
                        Screen.Home -> HomeScreen(model, onConnect = onConnect, onOpenServers = { onPage(if (model.waySelected) Screen.Free else Screen.Servers) }, onAdd = { addSheet = true })
                        Screen.Free -> FreePage(model, onPublic = { publicDialog = true }, onPicked = { onPage(Screen.Home) })
                        Screen.Servers -> ServersPage(model, onAdd = { addSheet = true }, onPublic = { publicDialog = true }, onPicked = { onPage(Screen.Home) })
                        Screen.Share -> RemoteSharePage(model)
                        Screen.Apps -> AppsPage(model, appFilter, { appFilter = it }, onBack = { onPage(Screen.Settings) })
                        Screen.Logs -> LogsPage(log)
                        Screen.Settings -> SettingsPage(model, onOpenApps = { onPage(Screen.Apps) })
                    }
                }
            }
            OryvexToastHost(Modifier.align(Alignment.TopCenter))
        }
    }

    if (addSheet) {
        ModalBottomSheet(onDismissRequest = { addSheet = false }, sheetState = rememberModalBottomSheetState(), containerColor = Oryvex.popover) {
            AddServersSheetContent(model, onDone = { addSheet = false }, onEnter = { enterDialog = true }, onPublic = { publicDialog = true }, onScan = onScan)
        }
    }
    if (endpointScannerSheet) {
        ModalBottomSheet(onDismissRequest = { endpointScannerSheet = false }, sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true), containerColor = Color(0xFF0B0F17)) {
            CfScannerSheet(
                onApplyIp = { ip -> OryvexPrefs.setStr(context, "custom_cf_ip", ip) },
                onDismiss = { endpointScannerSheet = false },
                autoStartWarp = true,
            )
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
            // The public list lives on the Free page.
            onPage(Screen.Free)
            model.findPublic()
        }, onDismiss = { publicDialog = false })
    }
}

/** OryvexVPN dedicated top command header (completely distinct from legacy layout). */
@Composable
private fun OryvexTopBar(running: Boolean, busy: Boolean, onAutoScan: () -> Unit) {
    val isFa = PersianDigits.isPersian()
    val dotColor = when {
        running -> Color(0xFF10B981)
        busy -> Color(0xFFF59E0B)
        else -> Color(0xFF64748B)
    }
    val statusText = when {
        running -> if (isFa) "متصل" else "Protected"
        busy -> if (isFa) "در حال اتصال" else "Connecting"
        else -> if (isFa) "آفلاین" else "Offline"
    }
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF0B1120))
            .statusBarsPadding(),
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween,
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                Image(
                    painter = painterResource(R.drawable.ic_launcher_legacy),
                    contentDescription = "OryvexVPN",
                    modifier = Modifier.size(30.dp).clip(RoundedCornerShape(8.dp)),
                )
                Column {
                    Text(
                        text = "OryvexVPN",
                        color = Color(0xFFF8FAFC),
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                    )
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(5.dp)) {
                        Box(Modifier.size(7.dp).clip(CircleShape).background(dotColor))
                        Text(statusText, color = Color(0xFF94A3B8), fontSize = 11.sp)
                    }
                }
            }
            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .background(Color(0xFF162033))
                    .border(1.dp, Oryvex.primary.copy(alpha = 0.45f), RoundedCornerShape(10.dp))
                    .clickable { onAutoScan() }
                    .padding(horizontal = 10.dp, vertical = 7.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp),
            ) {
                Icon(Icons.Zap, contentDescription = null, tint = Oryvex.brand, modifier = Modifier.size(15.dp))
                Text(
                    text = if (isFa) "اسکن اندپوینت" else "Auto Scan",
                    color = Color(0xFFDBEAFE),
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                )
            }
        }
        Box(Modifier.fillMaxWidth().height(1.dp).background(Color(0xFF1E293B)))
    }
}

/** OryvexVPN dedicated full-width bottom dock with top blue indicator bar. */
@Composable
private fun OryvexBottomBar(page: Screen, onPage: (Screen) -> Unit) {
    val items: List<Triple<Screen, Int, Pair<ImageVector, ImageVector>>> = listOf(
        Triple(Screen.Home, R.string.nav_home, Icons.ShieldCheck to Icons.ShieldCheckFill),
        Triple(Screen.Free, R.string.nav_free, Icons.PlugsConnected to Icons.PlugsConnectedFill),
        Triple(Screen.Servers, R.string.nav_servers, Icons.Planet to Icons.PlanetFill),
        Triple(Screen.Share, R.string.nav_share, Icons.Share2 to Icons.Share2),
        Triple(Screen.Logs, R.string.nav_logs, Icons.TerminalWindow to Icons.TerminalWindowFill),
        Triple(Screen.Settings, R.string.nav_settings, Icons.SlidersHorizontal to Icons.SlidersHorizontalFill),
    )
    val current = if (page == Screen.Apps) Screen.Settings else page
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(Color(0xFF0B1120))
            .navigationBarsPadding(),
    ) {
        Box(Modifier.fillMaxWidth().height(1.dp).background(Color(0xFF1E293B)))
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically,
        ) {
            for ((target, label, icons) in items) {
                val on = current == target
                Column(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(12.dp))
                        .background(if (on) Oryvex.primary.copy(alpha = 0.14f) else Color.Transparent)
                        .clickable(interactionSource = remember { MutableInteractionSource() }, indication = null) { onPage(target) }
                        .padding(vertical = 6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(3.dp),
                ) {
                    Box(
                        modifier = Modifier
                            .width(22.dp)
                            .height(3.dp)
                            .clip(RoundedCornerShape(2.dp))
                            .background(if (on) Oryvex.primary else Color.Transparent),
                    )
                    Icon(
                        if (on) icons.second else icons.first,
                        stringResource(label),
                        Modifier.size(21.dp),
                        tint = if (on) Oryvex.brand else Color(0xFF94A3B8),
                    )
                    Text(
                        text = stringResource(label),
                        color = if (on) Color(0xFFF8FAFC) else Color(0xFF94A3B8),
                        fontSize = 10.sp,
                        fontWeight = if (on) FontWeight.SemiBold else FontWeight.Normal,
                        maxLines = 1,
                    )
                }
            }
        }
    }
}
