package app.heartnest.couple;

import android.Manifest;
import android.content.pm.PackageManager;
import android.location.Location;
import android.os.Build;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "HeartnestLocation",
    permissions = {
        @Permission(alias = "position",
            strings = {Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}),
        @Permission(alias = "notice", strings = {Manifest.permission.POST_NOTIFICATIONS})
    }
)
public class HeartnestLocationPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private OneShotLocation reader;
    private PluginCall locating;
    private PluginCall resolving;
    private PluginCall awaitingNotification;
    private AutoGrant grant;

    @Override
    public void load() {
        reader = new OneShotLocation(getContext());
    }

    private boolean foreground() {
        return getActivity().getLifecycle().getCurrentState().isAtLeast(Lifecycle.State.STARTED);
    }

    private boolean granted(String permission) {
        return ContextCompat.checkSelfPermission(getContext(), permission) == PackageManager.PERMISSION_GRANTED;
    }

    @PluginMethod
    public void locate(PluginCall call) {
        main.post(() -> {
            if (!foreground()) {
                call.reject("请回到应用前台", "background");
                return;
            }
            if (locating != null || awaitingNotification != null) {
                call.reject("正在定位", "busy");
                return;
            }
            locating = call;
            if (granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                afterPermission(call);
            } else if (call.getBoolean("interactive", false)) {
                try {
                    requestPermissionForAlias("position", call, "afterPermission");
                } catch (IllegalStateException ignored) {
                    finishFix(null, "background");
                }
            } else {
                finishFix(null, "denied");
            }
        });
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (call != locating || call == null) return;
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            finishFix(null, "denied");
            return;
        }
        if (!foreground()) {
            finishFix(null, "background");
            return;
        }
        try {
            reader.read(fix -> finishFix(fix, "unavailable"));
        } catch (SecurityException ignored) {
            finishFix(null, "denied");
        } catch (RuntimeException ignored) {
            finishFix(null, "unavailable");
        }
    }

    private void finishFix(Location fix, String failure) {
        PluginCall call = locating;
        if (call == null) return;
        locating = null;
        reader.cancelRead();
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION)) failure = "denied";
        if (fix == null || !foreground() || failure.equals("denied")) {
            call.reject("无法获取位置", failure);
            return;
        }
        call.resolve(new JSObject().put("latitude", fix.getLatitude()).put("longitude", fix.getLongitude())
            .put("accuracy", fix.getAccuracy()).put("capturedAt", fix.getTime()));
    }

    @PluginMethod
    public void reverse(PluginCall call) {
        main.post(() -> {
            Double latitude = call.getDouble("latitude");
            Double longitude = call.getDouble("longitude");
            if (!foreground() || !granted(Manifest.permission.ACCESS_COARSE_LOCATION) || resolving != null
                || latitude == null || longitude == null || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
                call.resolve(new JSObject().put("address", ""));
                return;
            }
            resolving = call;
            reader.reverse(latitude, longitude, address -> finishAddress(foreground() ? address : ""));
        });
    }

    private void finishAddress(String address) {
        if (resolving == null) return;
        reader.cancelAddress();
        resolving.resolve(new JSObject().put("address", address));
        resolving = null;
    }

    @PluginMethod
    public void startAuto(PluginCall call) {
        main.post(() -> {
            if (!foreground() || !granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
                call.reject("请在前台允许定位后开启", "denied");
                return;
            }
            if (awaitingNotification != null || locating != null) {
                call.reject("请稍后重试", "busy");
                return;
            }
            try {
                grant = new AutoGrant(call);
                // Never include the bearer token in the permission request or service intent.
                call.getData().remove("token");
                awaitingNotification = call;
                if (Build.VERSION.SDK_INT >= 33 && !granted(Manifest.permission.POST_NOTIFICATIONS)) {
                    requestPermissionForAlias("notice", call, "afterNotice");
                } else {
                    afterNotice(call);
                }
            } catch (RuntimeException ignored) {
                grant = null;
                awaitingNotification = null;
                call.reject("无法开启自动共享服务", "unavailable");
            }
        });
    }

    @PermissionCallback
    private void afterNotice(PluginCall call) {
        if (call == null || call != awaitingNotification) return;
        AutoGrant approved = grant;
        grant = null;
        awaitingNotification = null;
        if (!foreground() || !granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            call.reject("请在前台允许定位后开启", "denied");
            return;
        }
        AutoShareService.start(getContext(), approved, call);
    }

    @PluginMethod
    public void stopAuto(PluginCall call) {
        main.post(() -> {
            String version = call.getString("version", "");
            if (grant != null && grant.version.equals(version)) cancelApproval();
            AutoShareService.stop(version);
            call.resolve();
        });
    }

    @PluginMethod
    public void autoStatus(PluginCall call) {
        main.post(() -> {
            String version = call.getString("version", "");
            call.resolve(new JSObject()
                .put("running", AutoShareService.running(version))
                .put("stopped", AutoShareService.withdrawn(getContext(), version)));
        });
    }

    private void cancelApproval() {
        if (awaitingNotification != null) awaitingNotification.reject("已取消自动共享", "cancelled");
        awaitingNotification = null;
        grant = null;
    }

    @Override
    protected void handleOnStop() {
        finishFix(null, "background");
        finishAddress("");
        cancelApproval();
    }

    @Override
    protected void handleOnDestroy() {
        handleOnStop();
        reader.close();
    }
}
