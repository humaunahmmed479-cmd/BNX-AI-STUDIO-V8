package com.bnx.aistudio

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import androidx.activity.ComponentActivity
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.animation.animateColor
import androidx.compose.animation.core.*
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch

enum class StudioStep { SPLASH, AUTH, MAIN }
enum class MainTab { CHAT, MUSIC, PROJECTS, SETTINGS }

data class ChatTurn(val prompt: String, val reply: String, val model: String)
data class MusicTrack(val title: String, val notes: String, val model: String)

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val cacheManager = CacheBuildManager(this)
        val notifier = BnxNotificationHelper(this)
        val securityReport = BnxSecurityGuard.runRaspAudit(this)

        setContent {
            if (!BuildConfig.DEBUG && !securityReport.isSafe) {
                TamperGuardScreen(report = securityReport)
                return@setContent
            }
            BnxNativeApp(
                cacheManager = cacheManager,
                notifier = notifier,
                securityReport = securityReport,
                hasOverlay = { Settings.canDrawOverlays(this) },
                requestOverlay = {
                    val intent = Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:$packageName")
                    )
                    startActivity(intent)
                },
                startOverlayBubble = {
                    if (Settings.canDrawOverlays(this)) {
                        val svc = Intent(this, FloatingAiOverlayService::class.java)
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) startForegroundService(svc)
                        else startService(svc)
                    }
                }
            )
        }
    }
}

@Composable
fun TamperGuardScreen(report: SecurityAuditReport) {
    Surface(
        modifier = Modifier.fillMaxSize(),
        color = Color(0xFF070B14)
    ) {
        Column(
            modifier = Modifier.fillMaxSize().padding(28.dp),
            verticalArrangement = Arrangement.Center,
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Text(
                "BNX RASP SECURITY SHIELD",
                fontSize = 20.sp,
                fontWeight = FontWeight.Black,
                color = Color(0xFFF43F5E)
            )
            Spacer(Modifier.height(12.dp))
            Text(
                "Runtime integrity check blocked execution in an unsafe or instrumented environment.",
                color = Color(0xFFCBD5E1),
                fontSize = 14.sp
            )
            Spacer(Modifier.height(14.dp))
            report.reasons.forEach { reason ->
                Text("• $reason", color = Color(0xFFFDA4AF), fontSize = 12.sp)
            }
        }
    }
}

@Composable
fun BnxNativeApp(
    cacheManager: CacheBuildManager,
    notifier: BnxNotificationHelper,
    securityReport: SecurityAuditReport,
    hasOverlay: () -> Boolean,
    requestOverlay: () -> Unit,
    startOverlayBubble: () -> Unit
) {
    var step by remember { mutableStateOf(StudioStep.SPLASH) }
    var tab by remember { mutableStateOf(MainTab.CHAT) }
    var speed by remember { mutableStateOf("FAST") }
    var activeModel by remember { mutableStateOf("gemini-4-hydrogen") }
    var userEmail by remember { mutableStateOf("") }
    var selectedThemeIdx by remember { mutableStateOf(0) }

    val themeColors = listOf(
        Pair(Color(0xFF0B1F3A), Color(0xFF28123D)),
        Pair(Color(0xFF062C26), Color(0xFF0A1D37)),
        Pair(Color(0xFF2D1248), Color(0xFF3E1025)),
        Pair(Color(0xFF070B14), Color(0xFF0F172A))
    )

    val infiniteTransition = rememberInfiniteTransition(label = "geminiAura")
    val auraTop by infiniteTransition.animateColor(
        initialValue = themeColors[selectedThemeIdx].first,
        targetValue = themeColors[selectedThemeIdx].second,
        animationSpec = infiniteRepeatable(
            animation = tween(5500, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraTop"
    )
    val auraBottom by infiniteTransition.animateColor(
        initialValue = Color(0xFF070B14),
        targetValue = Color(0xFF0B2228),
        animationSpec = infiniteRepeatable(
            animation = tween(6800, easing = LinearEasing),
            repeatMode = RepeatMode.Reverse
        ),
        label = "auraBottom"
    )

    LaunchedEffect(Unit) {
        delay(1200)
        step = StudioStep.AUTH
    }

    Surface(
        modifier = Modifier
            .fillMaxSize()
            .background(Brush.verticalGradient(listOf(auraTop, Color(0xFF0A0F1E), auraBottom))),
        color = Color.Transparent
    ) {
        when (step) {
            StudioStep.SPLASH -> SplashScreen()
            StudioStep.AUTH -> LoginScreen(onSuccess = { email ->
                userEmail = email.trim().lowercase()
                step = StudioStep.MAIN
            })
            StudioStep.MAIN -> MainStudioScreen(
                tab = tab,
                speed = speed,
                activeModel = activeModel,
                isAdmin = userEmail == "humaunahmmed479@gmail.com",
                selectedThemeIdx = selectedThemeIdx,
                onSelectTab = { tab = it },
                onCycleSpeed = {
                    speed = when (speed) {
                        "NORMAL" -> "FAST"
                        "FAST" -> "TURBO"
                        else -> "NORMAL"
                    }
                },
                onSelectModel = { activeModel = it },
                onSelectTheme = { selectedThemeIdx = it },
                cacheManager = cacheManager,
                notifier = notifier,
                securityReport = securityReport,
                hasOverlay = hasOverlay,
                requestOverlay = requestOverlay,
                startOverlayBubble = startOverlayBubble
            )
        }
    }
}

@Composable
fun SplashScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
        Column(horizontalAlignment = Alignment.CenterHorizontally) {
            ProcessingCoreOrb(sizeDp = 120)
            Spacer(Modifier.height(16.dp))
            Text("BNX", fontSize = 40.sp, fontWeight = FontWeight.Black, color = Color(0xFF67E8F9))
            Text("AI STUDIO PRO", fontSize = 13.sp, letterSpacing = 3.sp, color = Color(0xFF94A3B8))
        }
    }
}

@Composable
fun LoginScreen(onSuccess: (String) -> Unit) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var isRegister by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier.fillMaxSize().padding(24.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.Center
    ) {
        Text("BNX AI STUDIO", fontSize = 30.sp, fontWeight = FontWeight.Black, color = Color(0xFF67E8F9))
        Text("ENTER THE FUTURE OF AI", fontSize = 11.sp, letterSpacing = 2.sp, color = Color(0xFFA78BFA))
        Spacer(Modifier.height(24.dp))
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(24.dp))
                .background(Color(0xB811192D))
                .border(1.dp, Color(0x3867E8F9), RoundedCornerShape(24.dp))
                .padding(20.dp)
        ) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                FilterChip(selected = !isRegister, onClick = { isRegister = false }, label = { Text("Login") }, modifier = Modifier.weight(1f))
                FilterChip(selected = isRegister, onClick = { isRegister = true }, label = { Text("Register") }, modifier = Modifier.weight(1f))
            }
            Spacer(Modifier.height(12.dp))
            OutlinedTextField(
                value = email,
                onValueChange = { email = it },
                label = { Text("Email Address") },
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
            )
            Spacer(Modifier.height(10.dp))
            OutlinedTextField(
                value = password,
                onValueChange = { password = it },
                label = { Text("Password") },
                modifier = Modifier.fillMaxWidth(),
                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
            )
            Spacer(Modifier.height(16.dp))
            Button(
                onClick = { if (email.contains("@") && password.length >= 6) onSuccess(email) },
                modifier = Modifier.fillMaxWidth().height(50.dp),
                shape = RoundedCornerShape(16.dp),
                colors = ButtonDefaults.buttonColors(containerColor = Color(0xFF7C3AED))
            ) {
                Text(if (isRegister) "CREATE ACCOUNT" else "LOGIN", fontWeight = FontWeight.Bold)
            }
        }
    }
}

@Composable
fun MainStudioScreen(
    tab: MainTab,
    speed: String,
    activeModel: String,
    isAdmin: Boolean,
    selectedThemeIdx: Int,
    onSelectTab: (MainTab) -> Unit,
    onCycleSpeed: () -> Unit,
    onSelectModel: (String) -> Unit,
    onSelectTheme: (Int) -> Unit,
    cacheManager: CacheBuildManager,
    notifier: BnxNotificationHelper,
    securityReport: SecurityAuditReport,
    hasOverlay: () -> Boolean,
    requestOverlay: () -> Unit,
    startOverlayBubble: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val prefs = remember { context.getSharedPreferences("bnx_studio_prefs", Context.MODE_PRIVATE) }
    var backendUrl by remember {
        mutableStateOf(
            prefs.getString("backend_url", BuildConfig.BNX_BACKEND_URL) ?: BuildConfig.BNX_BACKEND_URL
        )
    }
    val client = remember { GeminiStudioClient(backendUrl, securityReport.signingCertSha256) }
    var prompt by remember { mutableStateOf("") }
    var loading by remember { mutableStateOf(false) }
    val turns = remember { mutableStateListOf<ChatTurn>() }
    val musicHistory = remember { mutableStateListOf<MusicTrack>() }
    val cachedFiles = remember { mutableStateListOf(*cacheManager.listCachedBuilds().toTypedArray()) }

    var grantedFolderUri by remember { mutableStateOf<Uri?>(null) }
    var notificationsGranted by remember { mutableStateOf(notifier.hasNotificationPermission()) }
    var storageGranted by remember {
        mutableStateOf(
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                ContextCompat.checkSelfPermission(context, Manifest.permission.READ_MEDIA_IMAGES) == PackageManager.PERMISSION_GRANTED
            } else {
                ContextCompat.checkSelfPermission(context, Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
            }
        )
    }

    val runtimePermLauncher = rememberLauncherForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { results ->
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            notificationsGranted = results[Manifest.permission.POST_NOTIFICATIONS] == true || notifier.hasNotificationPermission()
            storageGranted = results[Manifest.permission.READ_MEDIA_IMAGES] == true
        } else {
            storageGranted = results[Manifest.permission.READ_EXTERNAL_STORAGE] == true
        }
        if (notificationsGranted) {
            notifier.notifyUser("BNX AI Studio", "Notifications enabled for AI completions & builds.")
        }
    }

    val folderPicker = rememberLauncherForActivityResult(
        ActivityResultContracts.OpenDocumentTree()
    ) { uri ->
        if (uri != null) {
            context.contentResolver.takePersistableUriPermission(
                uri,
                Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
            )
            grantedFolderUri = uri
            cacheManager.writeNamedFileToGrantedFolder(
                treeUri = uri,
                exactFileName = "BNX_AI_Studio_Workspace.txt",
                mimeType = "text/plain",
                contentBytes = "BNX AI Studio Workspace Ready\n".toByteArray()
            )
        }
    }

    LaunchedEffect(Unit) {
        val toRequest = mutableListOf<String>()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (!notificationsGranted) toRequest.add(Manifest.permission.POST_NOTIFICATIONS)
            if (!storageGranted) toRequest.add(Manifest.permission.READ_MEDIA_IMAGES)
        } else if (!storageGranted) {
            toRequest.add(Manifest.permission.READ_EXTERNAL_STORAGE)
        }
        if (toRequest.isNotEmpty()) {
            runtimePermLauncher.launch(toRequest.toTypedArray())
        }
    }

    Box(Modifier.fillMaxSize()) {
        Column(Modifier.fillMaxSize().padding(horizontal = 16.dp, vertical = 12.dp)) {
            Row(
                Modifier.fillMaxWidth().padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("BNX AI STUDIO", color = Color(0xFF67E8F9), fontWeight = FontWeight.Black, fontSize = 16.sp)
                TextButton(onClick = onCycleSpeed) {
                    Text(speed, color = Color(0xFFF97316), fontWeight = FontWeight.Bold)
                }
            }

            Row(
                Modifier.fillMaxWidth().padding(bottom = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (!notificationsGranted) {
                    FilledTonalButton(onClick = {
                        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
                            runtimePermLauncher.launch(arrayOf(Manifest.permission.POST_NOTIFICATIONS))
                        }
                    }) { Text("Alerts", fontSize = 11.sp) }
                }
                if (grantedFolderUri == null) {
                    FilledTonalButton(onClick = { folderPicker.launch(null) }) {
                        Text("Folder", fontSize = 11.sp)
                    }
                }
                if (!hasOverlay()) {
                    FilledTonalButton(onClick = requestOverlay) { Text("Bubble", fontSize = 11.sp) }
                } else {
                    FilledTonalButton(onClick = startOverlayBubble) { Text("Orb", fontSize = 11.sp) }
                }
            }

            when (tab) {
                MainTab.CHAT -> {
                    if (turns.isEmpty() && !loading) {
                        Box(Modifier.weight(1f).fillMaxWidth(), contentAlignment = Alignment.Center) {
                            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                ProcessingCoreOrb(sizeDp = 86)
                                Spacer(Modifier.height(14.dp))
                                Text("BNX AI STUDIO", color = Color(0xFF67E8F9), fontSize = 22.sp, fontWeight = FontWeight.Black)
                                Spacer(Modifier.height(6.dp))
                                Text("Just describe what you want to create.", color = Color(0xFF94A3B8), fontSize = 13.sp)
                            }
                        }
                    } else {
                        LazyColumn(
                            Modifier.weight(1f),
                            contentPadding = PaddingValues(bottom = 96.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(turns) { t ->
                                Column(
                                    Modifier.fillMaxWidth().clip(RoundedCornerShape(18.dp)).background(Color(0xFF172036)).padding(14.dp)
                                ) {
                                    Text(t.prompt, color = Color(0xFF67E8F9), fontWeight = FontWeight.Bold)
                                    Spacer(Modifier.height(4.dp))
                                    Text(t.model, color = Color(0xFFA78BFA), fontSize = 11.sp)
                                    Spacer(Modifier.height(6.dp))
                                    Text(t.reply, color = Color.White, fontSize = 14.sp)
                                }
                            }
                            if (loading) {
                                item {
                                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                                        ProcessingCoreOrb(sizeDp = 44)
                                        Text("Processing Core Active…", color = Color(0xFFA78BFA))
                                    }
                                }
                            }
                        }
                    }

                    Row(
                        Modifier.fillMaxWidth().padding(bottom = 78.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = prompt,
                            onValueChange = { prompt = it },
                            placeholder = { Text("Tell BNX AI what to create…") },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(24.dp),
                            colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
                        )
                        Button(
                            enabled = !loading && prompt.isNotBlank(),
                            onClick = {
                                val q = prompt
                                prompt = ""
                                loading = true
                                scope.launch {
                                    val res = client.sendPrompt(
                                        prompt = q,
                                        model = activeModel,
                                        thinkingLevel = when (speed) {
                                            "TURBO" -> "XHIGH"
                                            "NORMAL" -> "MEDIUM"
                                            else -> "LOW"
                                        }
                                    )
                                    val replyText = res.getOrElse { "Error: ${it.message}" }
                                    turns.add(ChatTurn(q, replyText, activeModel))
                                    val lower = q.lowercase()
                                    if (lower.contains("music") || lower.contains("song") || lower.contains("lyrics") || lower.contains("গান")) {
                                        musicHistory.add(0, MusicTrack(q.take(50), replyText, activeModel))
                                    }
                                    loading = false
                                    notifier.notifyUser("BNX AI Ready", replyText.take(120))
                                }
                            }
                        ) { Text("Send") }
                    }
                }
                MainTab.MUSIC -> {
                    Text("Music History (${musicHistory.size})", color = Color(0xFFF472B6), fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Spacer(Modifier.height(10.dp))
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(musicHistory) { track ->
                            Column(Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(Color(0xFF172036)).padding(12.dp)) {
                                Text(track.title, color = Color(0xFFF472B6), fontWeight = FontWeight.Bold)
                                Text(track.notes.take(240), color = Color.White, fontSize = 12.sp)
                            }
                        }
                    }
                }
                MainTab.PROJECTS -> {
                    Text("Cache APK Staging (${cachedFiles.size} cached)", color = Color.White, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Spacer(Modifier.height(8.dp))
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = {
                            val f = cacheManager.stageBuildArtifact("BNX AI STUDIO", "1.0.0", "BNX_APK_STAGE".toByteArray())
                            cachedFiles.add(0, f)
                            notifier.notifyUser("Build Staged in Cache", f.name)
                        }) { Text("Stage in Cache") }
                        OutlinedButton(onClick = {
                            cacheManager.clearAllCacheBuilds()
                            cachedFiles.clear()
                        }) { Text("Clear Cache") }
                    }
                    Spacer(Modifier.height(12.dp))
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        items(cachedFiles) { file ->
                            Text("📦 ${file.name} (cacheDir)", color = Color(0xFF94A3B8), fontSize = 13.sp)
                        }
                    }
                }
                MainTab.SETTINGS -> {
                    val modelList = listOf(
                        "gemini-4-hydrogen",
                        "gemini-4-neon",
                        "gemini-4-carbon",
                        "gemini-3.5-flash-lite",
                        "gemini-3.1-pro-preview",
                        "gemini-3-flash-preview",
                        "gemini-2.5-pro",
                        "gemini-2.5-flash",
                        "gemini-2.5-flash-lite"
                    )
                    LazyColumn(Modifier.weight(1f), contentPadding = PaddingValues(bottom = 96.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        item {
                            Text("API Model", color = Color(0xFF67E8F9), fontWeight = FontWeight.Bold, fontSize = 16.sp)
                        }
                        items(modelList) { modelId ->
                            FilledTonalButton(
                                onClick = { onSelectModel(modelId) },
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(if (activeModel == modelId) "✓ $modelId" else modelId)
                            }
                        }
                        item {
                            Spacer(Modifier.height(6.dp))
                            Text("Background Theme", color = Color(0xFFA78BFA), fontWeight = FontWeight.Bold, fontSize = 16.sp)
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                (0..3).forEach { idx ->
                                    FilterChip(
                                        selected = selectedThemeIdx == idx,
                                        onClick = { onSelectTheme(idx) },
                                        label = { Text("Theme ${idx + 1}") }
                                    )
                                }
                            }
                        }
                        item {
                            OutlinedTextField(
                                value = backendUrl,
                                onValueChange = {
                                    backendUrl = it
                                    prefs.edit().putString("backend_url", it.trim()).apply()
                                    client.updateBackendUrl(it.trim())
                                },
                                label = { Text("BNX Studio Backend Endpoint") },
                                placeholder = { Text("https://your-bnx-backend.example") },
                                modifier = Modifier.fillMaxWidth(),
                                colors = OutlinedTextFieldDefaults.colors(focusedTextColor = Color.White, unfocusedTextColor = Color.White)
                            )
                        }
                        if (isAdmin) {
                            item {
                                Text("Admin Unlocked (Owner Mode Active)", color = Color(0xFF34D399), fontWeight = FontWeight.Bold)
                            }
                        }
                    }
                }
            }
        }

        Surface(
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .padding(horizontal = 16.dp, vertical = 18.dp)
                .fillMaxWidth()
                .height(62.dp),
            shape = RoundedCornerShape(32.dp),
            color = Color(0xE60F172A),
            shadowElevation = 18.dp
        ) {
            Row(
                Modifier.fillMaxSize().padding(horizontal = 6.dp),
                horizontalArrangement = Arrangement.SpaceEvenly,
                verticalAlignment = Alignment.CenterVertically
            ) {
                TextButton(onClick = { onSelectTab(MainTab.CHAT) }) { Text("Chat", color = if (tab == MainTab.CHAT) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.MUSIC) }) { Text("Music", color = if (tab == MainTab.MUSIC) Color(0xFFF472B6) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.PROJECTS) }) { Text("Projects", color = if (tab == MainTab.PROJECTS) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
                TextButton(onClick = { onSelectTab(MainTab.SETTINGS) }) { Text("Settings", color = if (tab == MainTab.SETTINGS) Color(0xFF38BDF8) else Color.Gray, fontSize = 12.sp) }
            }
        }
    }
}

@Composable
fun ProcessingCoreOrb(sizeDp: Int) {
    val inf = rememberInfiniteTransition(label = "orb")
    val angle by inf.animateFloat(
        initialValue = 0f,
        targetValue = 360f,
        animationSpec = infiniteRepeatable(tween(2400, easing = LinearEasing)),
        label = "rot"
    )
    Canvas(modifier = Modifier.size(sizeDp.dp)) {
        drawCircle(
            brush = Brush.sweepGradient(listOf(Color(0xFF22D3EE), Color(0xFFA855F7), Color(0xFFEC4899), Color(0xFF22D3EE))),
            style = Stroke(width = 6f)
        )
        drawCircle(color = Color(0x5522D3EE), radius = size.minDimension * 0.25f)
    }
}
