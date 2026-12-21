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

-dontwarn okhttp3.**
-dontwarn okio.**
-dontwarn javax.annotation.**
