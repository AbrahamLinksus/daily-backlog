# R8 is on in release builds (docs/LLD.md section 11.5). Android and Expo create the receivers,
# services, providers and the module by name, so none of them may be renamed or removed.
-keep class app.dailybacklog.nativekit.** { *; }
