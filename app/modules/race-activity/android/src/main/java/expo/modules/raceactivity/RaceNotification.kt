package expo.modules.raceactivity

import android.app.Notification
import android.app.PendingIntent
import android.content.Context
import androidx.core.app.NotificationChannelCompat
import androidx.core.app.NotificationCompat
import androidx.core.app.NotificationManagerCompat
import androidx.core.graphics.toColorInt

/** The live update and, at the chequered flag, the result. */
internal object RaceNotification {
  private const val CHANNEL_ID = "race_live_update"

  fun createChannel(context: Context) {
    NotificationManagerCompat.from(context).createNotificationChannel(
      NotificationChannelCompat.Builder(CHANNEL_ID, NotificationManagerCompat.IMPORTANCE_DEFAULT)
        .setName("Live race")
        .build(),
    )
  }

  /**
   * Ongoing, and promoted to a Live Update (status bar chip, top of the shade, Lock Screen) where the system
   * allows it; an ordinary ongoing notification otherwise.
   */
  fun live(context: Context, theme: RaceActivityTheme, race: RaceSummary): Notification {
    val lapBar = NotificationCompat.ProgressStyle.Segment(maxOf(race.totalLaps, 1))
      .setColor(theme.flags.getValue(race.flag).toColorInt())
    val chipText = listOfNotNull(race.driver.position, race.flagShort).joinToString(" ")
    val userStopIntent = RaceUpdateService.userStopIntent(context)
    return baseBuilder(context, race)
      .setOngoing(true)
      .setRequestPromotedOngoing(true)
      .setShortCriticalText(chipText)
      .setStyle(NotificationCompat.ProgressStyle().setProgressSegments(listOf(lapBar)).setProgress(race.lap))
      .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
      .setDeleteIntent(userStopIntent)
      .addAction(0, "Stop updates", userStopIntent)
      .build()
  }

  /** The result: stays in the shade until the user dismisses or taps it. */
  fun finished(context: Context, race: RaceSummary): Notification =
    baseBuilder(context, race).setAutoCancel(true).build()

  // No URL: the launch intent brings the app back where the user left it, without a second live screen.
  private fun baseBuilder(context: Context, race: RaceSummary): NotificationCompat.Builder {
    val open = PendingIntent.getActivity(
      context, 0, context.packageManager.getLaunchIntentForPackage(context.packageName), PendingIntent.FLAG_IMMUTABLE,
    )
    return NotificationCompat.Builder(context, CHANNEL_ID)
      .setSmallIcon(R.drawable.race_activity_icon)
      .setSubText(race.meeting)
      .setContentTitle(listOfNotNull("Lap ${race.lap}/${race.totalLaps}", race.flagLabel).joinToString(" · "))
      .setContentText(race.rows.joinToString(" · ") { "${it.position} ${it.code} ${it.interval}" })
      .setContentIntent(open)
      .setVisibility(NotificationCompat.VISIBILITY_PUBLIC)
      .setSilent(true)
  }
}
