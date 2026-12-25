-repackageclasses 'o'
-allowaccessmodification
-overloadaggressively
-renamesourcefileattribute SourceFile
-keepattributes Signature,*Annotation*,SourceFile,LineNumberTable

-keepclasseswithmembernames,includedescriptorclasses class * {
    native <methods>;
}

-keep class com.bnx.aistudio.BnxSecurityGuard {
    public *;
    native <methods>;
}

-keep class com.bnx.aistudio.SecurityAuditReport {
    *;
}

-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.bnx.aistudio.AutomationBridge { *; }
-keep class com.bnx.aistudio.ExternalModelManager { *; }
-keep class com.bnx.aistudio.FloatingAiOverlayService { *; }
-keep class com.bnx.aistudio.BnxQuickSettingsTileService { *; }
-keep class com.bnx.aistudio.BnxAccessibilityService { *; }

-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
