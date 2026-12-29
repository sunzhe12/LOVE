package app.heartnest.couple;

import android.Manifest;
import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.content.pm.ServiceInfo;
import android.location.Location;
import android.os.Build;
import android.os.Handler;
import android.os.IBinder;
import android.os.Looper;
import android.os.PowerManager;
import android.os.SystemClock;
import androidx.core.app.NotificationCompat;
import androidx.core.app.ServiceCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.PluginCall;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import org.json.JSONObject;

public final class AutoShareService extends Service implements AlarmManager.OnAlarmListener {
    private static final String CHANNEL = "location-sharing";
    private static final String WITHDRAW = "app.heartnest.couple.STOP_SHARING";
    private static final int NOTICE = 2408;
    private static final long INTERVAL = 120_000L;

    // Main-thread handoff only. No secret or restartable grant travels in an Intent.
    private static AutoGrant pending;
    private static PluginCall launch;
    private static AutoShareService current;

    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final Runnable timer = this::onAlarm;
    private AutoGrant grant;
    private OneShotLocation reader;
    private boolean scheduled;

    static boolean withdrawn(Context context, String version) {
        return !version.isEmpty() && version.equals(context.getSharedPreferences(CHANNEL, MODE_PRIVATE)
            .getString("withdrawn", ""));
    }

    static boolean running(String version) {
        if (current != null && current.grant.version.equals(version)) return current.checkConsent();
        return pending != null && pending.version.equals(version) && pending.active();
    }

    static void start(Context context, AutoGrant next, PluginCall call) {
        if (!next.active() || withdrawn(context, next.version)) {
            call.reject("本次授权已结束", "cancelled");
            return;
        }
        if (current != null && current.grant.version.equals(next.version)) {
            if (current.checkConsent()) call.resolve();
            else call.reject("本次授权已结束", "cancelled");
            return;
        }
        if (current != null || pending != null) {
            call.reject("请先结束上次共享", "busy");
            return;
        }
        try {
            if (Build.VERSION.SDK_INT >= 26) {
                NotificationChannel channel = new NotificationChannel(CHANNEL, "自动位置共享",
                    NotificationManager.IMPORTANCE_LOW);
                context.getSystemService(NotificationManager.class).createNotificationChannel(channel);
            }
            if (!visible(context)) {
                call.reject("请允许显示自动共享通知", "notifications");
                return;
            }
            launch = call;
            pending = next;
            ContextCompat.startForegroundService(context, new Intent(context, AutoShareService.class));
        } catch (RuntimeException ignored) {
            pending = null;
            launch = null;
            call.reject("无法启动位置服务", "unavailable");
        }
    }

    static void stop(String version) {
        if (pending != null && pending.version.equals(version)) {
            pending.cancelled = true;
            pending = null;
            launch.reject("已取消共享", "cancelled");
            launch = null;
        }
        if (current != null && current.grant.version.equals(version)) current.finish(false);
    }

    private static boolean visible(Context context) {
        NotificationManager manager = context.getSystemService(NotificationManager.class);
        if (!manager.areNotificationsEnabled()) return false;
        if (Build.VERSION.SDK_INT < 26) return true;
        NotificationChannel channel = manager.getNotificationChannel(CHANNEL);
        return channel != null && channel.getImportance() != NotificationManager.IMPORTANCE_NONE;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && WITHDRAW.equals(intent.getAction())) {
            if (current == this && intent.getLongExtra("deadline", -1) == grant.deadline) finish(true);
            else if (current == null && pending == null) stopSelf();
            return START_NOT_STICKY;
        }
        if (pending == null) {
            if (current == null) stopSelf();
            return START_NOT_STICKY;
        }
        grant = pending;
        pending = null;
        PluginCall call = launch;
        launch = null;
        current = this;
        try {
            if (!grant.active() || !visible(this)) throw new IllegalStateException();
            ServiceCompat.startForeground(this, NOTICE, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION);
            reader = new OneShotLocation(this);
            main.postDelayed(() -> finish(false), Math.max(1, grant.deadline - SystemClock.elapsedRealtime()));
            // Ask for status immediately in case manual sharing was just switched to automatic.
            schedule(1);
            call.resolve();
        } catch (RuntimeException ignored) {
            finish(false);
            call.reject("无法启动位置服务", "unavailable");
        }
        return START_NOT_STICKY;
    }

    private Notification notification() {
        int flags = PendingIntent.FLAG_IMMUTABLE | PendingIntent.FLAG_UPDATE_CURRENT;
        PendingIntent open = PendingIntent.getActivity(this, 0, new Intent(this, MainActivity.class), flags);
        Intent revoke = new Intent(this, AutoShareService.class).setAction(WITHDRAW)
            .putExtra("deadline", grant.deadline);
        PendingIntent stop = PendingIntent.getService(this, (int) grant.deadline, revoke, flags);
        return new NotificationCompat.Builder(this, CHANNEL)
            .setSmallIcon(R.drawable.ic_location_share)
            .setContentTitle("恋屿正在共享你的位置")
            .setContentText("约每 2 分钟更新一次，点此返回恋屿")
            .setForegroundServiceBehavior(NotificationCompat.FOREGROUND_SERVICE_IMMEDIATE)
            .setVisibility(NotificationCompat.VISIBILITY_PRIVATE)
            .setContentIntent(open).setOngoing(true).setOnlyAlertOnce(true)
            .setDeleteIntent(stop).addAction(0, "停止共享", stop).build();
    }

    private boolean checkConsent() {
        if (current != this) return false;
        if (!grant.active()) {
            finish(false);
            return false;
        }
        if (!visible(this) || checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION)
            != PackageManager.PERMISSION_GRANTED) {
            finish(true);
            return false;
        }
        return true;
    }

    private void schedule(long delay) {
        if (!checkConsent()) return;
        long now = SystemClock.elapsedRealtime();
        long due = Math.min(grant.deadline, now + delay);
        scheduled = true;
        main.postDelayed(timer, Math.max(1, due - now));
        // A process-bound listener can wake an asleep device but cannot start
        // this service after a kill. Deep idle may defer delivery.
        if (due - now > 1_000) {
            try {
                getSystemService(AlarmManager.class).setExact(AlarmManager.ELAPSED_REALTIME_WAKEUP,
                    due, CHANNEL, this, main);
            } catch (SecurityException ignored) {
                // Keep the in-process timer on devices that disallow this alarm.
            }
        }
    }

    private void unschedule() {
        scheduled = false;
        main.removeCallbacks(timer);
        getSystemService(AlarmManager.class).cancel(this);
    }

    @Override
    public void onAlarm() {
        if (!scheduled || !checkConsent()) return;
        unschedule();
        final AutoGrant job = grant;
        // Bound the wake lock to one check, never to the interval between checks.
        PowerManager.WakeLock wake = getSystemService(PowerManager.class)
            .newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "Heartnest:LocationUpdate");
        wake.setReferenceCounted(false);
        wake.acquire(45_000);
        worker.execute(() -> {
            try {
                runCycle(job);
            } catch (AutoGrant.Invalid denied) {
                main.post(() -> finish(false));
            } catch (Exception ignored) {
                // Discard stale data. A later attempt must recheck the grant and get a new fix.
                main.post(() -> schedule(INTERVAL));
            } finally {
                if (wake.isHeld()) wake.release();
            }
        });
    }

    private void runCycle(AutoGrant job) throws Exception {
        JSONObject status = job.status();
        long wait = status.getLong("mineUpdatedAt") + INTERVAL - status.getLong("serverNow");
        if (wait > 0) {
            main.post(() -> schedule(Math.min(INTERVAL, wait)));
            return;
        }

        CompletableFuture<Location> position = new CompletableFuture<>();
        main.post(() -> {
            if (!checkConsent()) return;
            try {
                reader.read(position::complete);
            } catch (RuntimeException ignored) {
                reader.cancelRead();
                position.complete(null);
            }
        });
        Location fix = position.get(17, TimeUnit.SECONDS);
        if (fix != null && job.active()) {
            CompletableFuture<String> street = new CompletableFuture<>();
            main.post(() -> {
                if (!checkConsent()) return;
                if (fix.getAccuracy() > 100) street.complete("");
                else reader.reverse(fix.getLatitude(), fix.getLongitude(), street::complete);
            });
            String name = street.get(7, TimeUnit.SECONDS);
            if (job.active() && visible(this)
                && checkSelfPermission(Manifest.permission.ACCESS_COARSE_LOCATION) == PackageManager.PERMISSION_GRANTED) {
                job.publish(status, fix, name);
            }
        }
        main.post(() -> schedule(INTERVAL));
    }

    private void finish(boolean revoke) {
        if (current != this) return;
        current = null;
        grant.cancelled = true;
        unschedule();
        main.removeCallbacksAndMessages(null);
        if (reader != null) reader.close();
        worker.shutdownNow();
        if (revoke) {
            // Only the opaque revocation marker survives a process death. An
            // offline notification action must also prevent JS fallback uploads.
            getSharedPreferences(CHANNEL, MODE_PRIVATE).edit().putString("withdrawn", grant.version).apply();
            new Thread(grant::withdraw, "withdraw-location").start();
        }
        stopForeground(STOP_FOREGROUND_REMOVE);
        stopSelf();
    }

    @Override
    public void onDestroy() {
        finish(false);
        super.onDestroy();
    }

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }
}
