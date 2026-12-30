package com.muvixo.oryvexvpn

import android.annotation.SuppressLint
import android.app.PendingIntent
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.drawable.Icon
import android.net.VpnService
import android.os.Build
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import android.util.Log
import androidx.core.content.ContextCompat

/**
 * OryvexVPN Quick Settings tile: one tap connects or disconnects the active profile,
 * displays the monochrome OryvexVPN open-orbit icon, and stays live-synced with VpnState.
 */
class OryvexTileService : TileService() {
    private val listener: () -> Unit = { refresh() }

    override fun onTileAdded() {
        super.onTileAdded()
        refresh()
    }

    override fun onStartListening() {
        super.onStartListening()
        VpnState.addListener(listener)
        refresh()
    }

    override fun onStopListening() {
        VpnState.removeListener(listener)
        super.onStopListening()
    }

    override fun onClick() {
        super.onClick()
        when (VpnState.status) {
            VpnState.Status.Running, VpnState.Status.Starting -> {
                runCatching {
                    startService(Intent(this, OryvexVpnService::class.java).setAction(OryvexVpnService.ACTION_STOP))
                }.onFailure {
                    Log.w(TAG, "Tile stop failed, opening app", it)
                    openApp()
                }
            }
            VpnState.Status.Stopping -> Unit
            VpnState.Status.Stopped -> {
                val store = Store(this)
                val ready = VpnService.prepare(this) == null &&
                    (store.servers.isNotEmpty() || Ways.isWay(store.selected)) &&
                    !(store.perApp && store.apps.isEmpty())
                if (ready) {
                    runCatching {
                        ContextCompat.startForegroundService(this, Intent(this, OryvexVpnService::class.java))
                    }.onFailure {
                        Log.w(TAG, "Tile foreground start restricted, opening app", it)
                        openApp()
                    }
                } else {
                    openApp()
                }
            }
        }
    }

    @SuppressLint("StartActivityAndCollapseDeprecated")
    private fun openApp() {
        val intent = Intent(this, MainActivity::class.java)
            .setAction(MainActivity.ACTION_CONNECT)
            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        runCatching {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
                startActivityAndCollapse(
                    PendingIntent.getActivity(this, 0, intent, PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT),
                )
            } else {
                @Suppress("DEPRECATION")
                startActivityAndCollapse(intent)
            }
        }
    }

    private fun refresh() {
        val tile = qsTile ?: return
        tile.state = when (VpnState.status) {
            VpnState.Status.Running -> Tile.STATE_ACTIVE
            VpnState.Status.Stopped -> Tile.STATE_INACTIVE
            VpnState.Status.Starting, VpnState.Status.Stopping -> Tile.STATE_UNAVAILABLE
        }
        tile.label = getString(R.string.tile_label)
        tile.icon = Icon.createWithResource(this, R.drawable.ic_notification)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            tile.subtitle = getString(
                when (VpnState.status) {
                    VpnState.Status.Running -> R.string.status_on
                    VpnState.Status.Starting -> R.string.status_starting
                    VpnState.Status.Stopping -> R.string.status_stopping
                    VpnState.Status.Stopped -> R.string.status_off
                },
            )
        }
        runCatching { tile.updateTile() }
    }

    companion object {
        private const val TAG = "OryvexTileService"

        /** Ask Android SystemUI to re-query this Quick Settings tile whenever VPN status changes. */
        fun requestSync(context: Context) {
            runCatching {
                requestListeningState(context.applicationContext, ComponentName(context.applicationContext, OryvexTileService::class.java))
            }
        }
    }
}
