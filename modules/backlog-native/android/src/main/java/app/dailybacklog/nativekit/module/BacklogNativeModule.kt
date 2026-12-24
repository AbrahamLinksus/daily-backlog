package app.dailybacklog.nativekit.module

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class BacklogNativeModule : Module() {
    override fun definition() =
        ModuleDefinition {
            Name("BacklogNative")
        }
}
