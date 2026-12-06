package expo.modules.raceactivity

import android.app.Notification
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.IBinder
import androidx.core.app.NotificationManagerCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import androidx.core.content.IntentCompat

/**
 * Holds the race live update as its foreground notification, which also keeps the app, and with it the live
 * socket, running in the background. Android only lets an app start one while it is in the foreground.
 */
class RaceUpdateService : Service() {
  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    val notification = intent?.let { IntentCompat.getParcelableExtra(it, EXTRA_NOTIFICATION, Notification::class.java) }
    when (intent?.action) {
      ACTION_START -> ServiceCompat.startForeground(
        this, NOTIFICATION_ID, requireNotNull(notification), ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE,
      )
      ACTION_FINISH -> {
        // The result gets a notification of its own: Android rate-limits updates to one notification, so as
        // the live update's last update it can be dropped. Stopping the service removes the live update.
        NotificationManagerCompat.from(this).notify(RESULT_ID, requireNotNull(notification))
        stopSelf()
      }
      // Queued after its START, so it never stops the service before that made it foreground (which crashes).
      // stopSelfResult(startId) leaves the service running when a newer START is queued.
      ACTION_END -> stopSelfResult(startId)
      // ACTION_USER_STOP: "Stop updates", or the notification swiped away. Android asks apps not to repost it.
      else -> {
        running = false
        stopSelf()
        NotificationManagerCompat.from(this).cancel(NOTIFICATION_ID)
      }
    }
    return START_NOT_STICKY
  }

  // Swiped away in Recents. Not stopWithTask: that stops the service without the app knowing, so its next
  // update would repost a notification nothing removes.
  override fun onTaskRemoved(rootIntent: Intent?) {
    running = false
    stopSelf()
  }

  companion object {
    private const val NOTIFICATION_ID = 1
    private const val RESULT_ID = 2
    private const val ACTION_START = "expo.modules.raceactivity.START"
    private const val ACTION_FINISH = "expo.modules.raceactivity.FINISH"
    private const val ACTION_END = "expo.modules.raceactivity.END"
    private const val ACTION_USER_STOP = "expo.modules.raceactivity.STOP"
    private const val EXTRA_NOTIFICATION = "notification"

    /** From start until it ends or the user stops it. */
    @Volatile private var running = false

    /** Also clears the result of an earlier run. */
    fun start(context: Context, notification: Notification) {
      NotificationManagerCompat.from(context).cancel(RESULT_ID)
      ContextCompat.startForegroundService(context, intent(context, ACTION_START).putExtra(EXTRA_NOTIFICATION, notification))
      running = true
    }

    fun update(context: Context, notification: Notification): Boolean {
      if (!running) return false
      NotificationManagerCompat.from(context).notify(NOTIFICATION_ID, notification)
      return true
    }

    fun finish(context: Context, notification: Notification) {
      if (!running) return
      running = false
      context.startService(intent(context, ACTION_FINISH).putExtra(EXTRA_NOTIFICATION, notification))
    }

    fun end(context: Context) {
      if (!running) return // not started in this process, or already ended: "Stop updates", finish or Recents
      running = false
      context.startService(intent(context, ACTION_END))
    }

    /** Also clears the result of an earlier run. */
    fun endAll(context: Context) {
      end(context)
      NotificationManagerCompat.from(context).cancel(RESULT_ID)
    }

    fun userStopIntent(context: Context): PendingIntent =
      PendingIntent.getService(context, 0, intent(context, ACTION_USER_STOP), PendingIntent.FLAG_IMMUTABLE)

    private fun intent(context: Context, action: String) = Intent(context, RaceUpdateService::class.java).setAction(action)
  }
}
