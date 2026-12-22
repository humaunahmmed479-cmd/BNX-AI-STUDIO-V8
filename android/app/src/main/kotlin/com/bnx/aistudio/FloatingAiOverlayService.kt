package com.bnx.aistudio

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Color
import android.graphics.PixelFormat
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.provider.Settings
import android.service.quicksettings.TileService
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.TextView
import androidx.core.app.NotificationCompat

/**
 * Full-app API Floating AI Overlay Orb.
 * Tapping the orb from over any open app (game, browser, messenger) launches
 * MainActivity directly into voice/text command mode using the full app APIs
 * (strictly separate from isolated local Termux Fan Mode).
 */
class FloatingAiOverlayService : Service() {

    companion object {
        const val ACTION_START_OVERLAY = "com.bnx.aistudio.ACTION_START_OVERLAY"
        const val ACTION_STOP_OVERLAY = "com.bnx.aistudio.ACTION_STOP_OVERLAY"
        private const val PREFS_NAME = "bnx_overlay_state"
        private const val KEY_RUNNING = "overlay_running"
        private const val NOTIF_ID = 1042

        @Volatile
        var isRunning: Boolean = false
            private set

        fun isOverlayRunning(context: Context): Boolean {
            return isRunning || context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .getBoolean(KEY_RUNNING, false)
        }

        fun setOverlayRunning(context: Context, running: Boolean) {
            isRunning = running
            context.getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_RUNNING, running)
                .apply()
            requestTileRefresh(context)
        }

        private fun requestTileRefresh(context: Context) {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                try {
                    TileService.requestListeningState(
                        context,
                        ComponentName(context, BnxQuickSettingsTileService::class.java)
                    )
                } catch (_: Exception) {
                    // Safe no-op if tile has not been added yet
                }
            }
        }
    }

    private var windowManager: WindowManager? = null
    private var bubbleView: View? = null

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onCreate() {
        super.onCreate()
        if (!Settings.canDrawOverlays(this)) {
            setOverlayRunning(this, false)
            stopSelf()
            return
        }
        startForegroundNotification()
        attachFloatingBubble()
        setOverlayRunning(this, true)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        if (intent?.action == ACTION_STOP_OVERLAY) {
            setOverlayRunning(this, false)
            stopForeground(STOP_FOREGROUND_REMOVE)
            stopSelf()
            return START_NOT_STICKY
        }
        if (!Settings.canDrawOverlays(this)) {
            setOverlayRunning(this, false)
            stopSelf()
            return START_NOT_STICKY
        }
        if (bubbleView == null) {
            attachFloatingBubble()
        }
        setOverlayRunning(this, true)
        return START_STICKY
    }

    private fun startForegroundNotification() {
        val channelId = "bnx_ai_overlay"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val ch = NotificationChannel(channelId, "BNX AI Overlay", NotificationManager.IMPORTANCE_LOW)
            getSystemService(NotificationManager::class.java).createNotificationChannel(ch)
        }
        val openVoiceIntent = Intent(this, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            putExtra("bnx_action", "voice_command")
        }
        val openPending = PendingIntent.getActivity(
            this,
            1042,
            openVoiceIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val stopIntent = Intent(this, FloatingAiOverlayService::class.java).apply {
            action = ACTION_STOP_OVERLAY
        }
        val stopPending = PendingIntent.getService(
            this,
            1043,
            stopIntent,
            PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
        )
        val notification = NotificationCompat.Builder(this, channelId)
            .setContentTitle("BNX AI STUDIO")
            .setContentText("Floating AI orb active — tap orb for voice & full AI")
            .setSmallIcon(R.drawable.ic_bnx_qs_tile)
            .setContentIntent(openPending)
            .addAction(android.R.drawable.ic_menu_close_clear_cancel, "Turn Off", stopPending)
            .setOngoing(true)
            .build()

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(NOTIF_ID, notification, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE)
        } else {
            startForeground(NOTIF_ID, notification)
        }
    }

    private fun attachFloatingBubble() {
        if (bubbleView != null) return
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        val density = resources.displayMetrics.density
        val sizePx = (58 * density).toInt()

        val badge = TextView(this).apply {
            text = "AI"
            textSize = 15f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            contentDescription = "Open BNX AI Voice Command"
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(0xFF00F5FF.toInt(), 0xFF818CF8.toInt(), 0xFFFF0055.toInt())
            ).apply {
                shape = GradientDrawable.OVAL
                setStroke((2 * density).toInt(), Color.WHITE)
            }
            elevation = 14f
        }

        val layoutType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
        } else {
            @Suppress("DEPRECATION")
            WindowManager.LayoutParams.TYPE_PHONE
        }

        val params = WindowManager.LayoutParams(
            sizePx,
            sizePx,
            layoutType,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (20 * density).toInt()
            y = (180 * density).toInt()
        }

        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f

        badge.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - touchX).toInt()
                    params.y = initialY + (event.rawY - touchY).toInt()
                    windowManager?.updateViewLayout(badge, params)
                    true
                }
                MotionEvent.ACTION_UP -> {
                    val moved = Math.abs(event.rawX - touchX) + Math.abs(event.rawY - touchY)
                    if (moved < 12f) {
                        val launch = Intent(this@FloatingAiOverlayService, MainActivity::class.java).apply {
                            addFlags(
                                Intent.FLAG_ACTIVITY_NEW_TASK or
                                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                                    Intent.FLAG_ACTIVITY_CLEAR_TOP
                            )
                            putExtra("bnx_action", "voice_command")
                        }
                        startActivity(launch)
                    }
                    true
                }
                else -> false
            }
        }

        bubbleView = badge
        windowManager?.addView(badge, params)
    }

    override fun onDestroy() {
        bubbleView?.let {
            try {
                windowManager?.removeView(it)
            } catch (_: Exception) {
                // already detached
            }
        }
        bubbleView = null
        setOverlayRunning(this, false)
        super.onDestroy()
    }
}
