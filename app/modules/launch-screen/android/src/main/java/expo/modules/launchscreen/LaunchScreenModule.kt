package expo.modules.launchscreen

import android.app.UiModeManager
import android.os.Build
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class LaunchScreenModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("LaunchScreen")

    AsyncFunction("setAppearance") { appearance: String ->
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        appContext.reactContext?.getSystemService(UiModeManager::class.java)?.setApplicationNightMode(
          when (appearance) {
            "light" -> UiModeManager.MODE_NIGHT_NO
            "dark" -> UiModeManager.MODE_NIGHT_YES
            else -> UiModeManager.MODE_NIGHT_AUTO
          }
        )
      }
    }
  }
}
