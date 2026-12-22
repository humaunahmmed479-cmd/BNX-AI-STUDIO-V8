package com.bnx.aistudio

import android.app.PendingIntent
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.provider.Settings
import android.service.quicksettings.Tile
import android.service.quicksettings.TileService
import androidx.core.content.ContextCompat

/**
 * Android Quick Settings Tile ("BNX AI") for one-tap toggling of the
 * full-API floating overlay orb over any app (games, browsers, messengers).
 */
class BnxQuickSettingsTileService : TileService() {

    override fun onTileAdded() {
        super.onTileAdded()
        syncTileState()
    }

    override fun onStartListening() {
        super.onStartListening()
        syncTileState()
    }

    override fun onClick() {
        super.onClick()

        // If already running, turn off immediately in one tap
        if (FloatingAiOverlayService.isOverlayRunning(this)) {
            val stopIntent = Intent(this, FloatingAiOverlayService::class.java).apply {
                action = FloatingAiOverlayService.ACTION_STOP_OVERLAY
            }
            stopService(stopIntent)
            FloatingAiOverlayService.setOverlayRunning(this, false)
            updateTileUi(active = false)
            return
        }

        // Check Display Over Other Apps permission before starting the overlay
        if (!Settings.canDrawOverlays(this)) {
            val permIntent = Intent(
                Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                Uri.parse("package:$packageName")
            ).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            openSettingsAndCollapse(permIntent)
            updateTileUi(active = false)
            return
        }

        val startIntent = Intent(this, FloatingAiOverlayService::class.java).apply {
            action = FloatingAiOverlayService.ACTION_START_OVERLAY
        }
        try {
            ContextCompat.startForegroundService(this, startIntent)
            FloatingAiOverlayService.setOverlayRunning(this, true)
            updateTileUi(active = true)
        } catch (_: Exception) {
            FloatingAiOverlayService.setOverlayRunning(this, false)
            updateTileUi(active = false)
        }
    }

    private fun openSettingsAndCollapse(intent: Intent) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            val pending = PendingIntent.getActivity(
                this,
                4042,
                intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
            )
            startActivityAndCollapse(pending)
        } else {
            @Suppress("DEPRECATION")
            startActivityAndCollapse(intent)
        }
    }

    private fun syncTileState() {
        val active = Settings.canDrawOverlays(this) && FloatingAiOverlayService.isOverlayRunning(this)
        updateTileUi(active)
    }

    private fun updateTileUi(active: Boolean) {
        val tile = qsTile ?: return
        tile.label = "BNX AI"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            tile.subtitle = if (active) "Overlay ON" else "Tap to Start"
        }
        tile.state = if (active) Tile.STATE_ACTIVE else Tile.STATE_INACTIVE
        tile.updateTile()
    }
}
