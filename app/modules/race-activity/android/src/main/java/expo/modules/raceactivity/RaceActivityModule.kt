package expo.modules.raceactivity

import androidx.core.app.NotificationManagerCompat
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.OptimizedRecord

/**
 * Starts, updates and ends the race live update for useRaceActivity (src/liveActivity): a promoted ongoing
 * notification held by RaceUpdateService. There is only ever one, so the id just fills the shared API.
 */
class RaceActivityModule : Module() {
  private val context get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  /** From start, for the updates that follow. */
  private var theme = RaceActivityTheme()

  override fun definition() = ModuleDefinition {
    Name("RaceActivity")

    // Throws when the app can't post notifications (not allowed, or turned off) or isn't in the foreground.
    Function("start") { theme: RaceActivityTheme, summary: RaceSummary ->
      if (!NotificationManagerCompat.from(context).areNotificationsEnabled()) throw NotificationsOffException()
      this@RaceActivityModule.theme = theme
      RaceNotification.createChannel(context)
      RaceUpdateService.start(context, RaceNotification.live(context, theme, summary))
      ID
    }

    // false once the user stopped the updates or swiped them away.
    Function("update") { _: String, summary: RaceSummary ->
      RaceUpdateService.update(context, RaceNotification.live(context, theme, summary))
    }

    // With the final summary it stays in the notification shade; with null it goes at once.
    Function("end") { _: String, summary: RaceSummary? ->
      if (summary == null) RaceUpdateService.end(context)
      else RaceUpdateService.finish(context, RaceNotification.finished(context, summary))
    }

    Function("endAll") { RaceUpdateService.endAll(context) }
  }

  private companion object {
    const val ID = "race"
  }
}

private class NotificationsOffException : CodedException("Notifications are off for the app")

/** RaceActivityTheme (index.ts). Android only colours the lap bar, by the flag. */
@OptimizedRecord
class RaceActivityTheme : Record {
  @Field val flags: Map<String, String> = emptyMap()
}

/** The parts of RaceSummary (src/api/raceSummary.ts) the notification shows. */
@OptimizedRecord
class RaceSummary : Record {
  @Field val meeting: String = ""
  @Field val lap: Int = 0
  @Field val totalLaps: Int = 0
  @Field val flag: String = ""
  @Field val flagLabel: String? = null
  @Field val flagShort: String? = null
  @Field val driver: Driver = Driver()
  @Field val rows: List<Row> = emptyList()

  @OptimizedRecord
  class Driver : Record {
    @Field val position: String = ""
  }

  @OptimizedRecord
  class Row : Record {
    @Field val position: Int = 0
    @Field val code: String = ""
    @Field val interval: String = ""
  }
}
