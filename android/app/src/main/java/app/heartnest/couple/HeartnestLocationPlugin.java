package app.heartnest.couple;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import androidx.core.content.ContextCompat;
import androidx.core.location.LocationManagerCompat;
import androidx.lifecycle.Lifecycle;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

@CapacitorPlugin(
    name = "HeartnestLocation",
    permissions = @Permission(
        alias = "position",
        strings = {Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION}
    )
)
public class HeartnestLocationPlugin extends Plugin {
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService legacyGeocoder = Executors.newSingleThreadExecutor();
    private final List<CancellationSignal> signals = new ArrayList<>();
    private PluginCall locating;
    private PluginCall resolving;
    private Location best;
    private final Runnable timeout = () -> finishFix("timeout");
    private final Runnable addressTimeout = () -> finishAddress(resolving, "");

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
            if (locating != null) {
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
                    finishFix("background");
                }
            } else {
                finishFix("denied");
            }
        });
    }

    @PermissionCallback
    private void afterPermission(PluginCall call) {
        if (call != locating || call == null) return;
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION)) {
            finishFix("denied");
            return;
        }
        if (!foreground()) {
            finishFix("background");
            return;
        }
        try {
            requestFix(call);
        } catch (SecurityException ignored) {
            finishFix("denied");
        } catch (RuntimeException ignored) {
            finishFix("unavailable");
        }
    }

    @SuppressLint("MissingPermission")
    private void requestFix(PluginCall call) {
        LocationManager manager = getContext().getSystemService(LocationManager.class);
        if (manager == null || !LocationManagerCompat.isLocationEnabled(manager)) {
            finishFix("unavailable");
            return;
        }
        // Use one-shot platform providers, including on devices without Google Play Services.
        main.postDelayed(timeout, 15_000);
        for (String provider : manager.getProviders(true)) {
            if (!LocationManager.NETWORK_PROVIDER.equals(provider)
                && !(LocationManager.GPS_PROVIDER.equals(provider) && granted(Manifest.permission.ACCESS_FINE_LOCATION))
                && !(Build.VERSION.SDK_INT >= 31 && LocationManager.FUSED_PROVIDER.equals(provider))) continue;
            CancellationSignal signal = new CancellationSignal();
            signals.add(signal);
            try {
                LocationManagerCompat.getCurrentLocation(manager, provider, signal, main::post,
                    fix -> accept(call, signal, fix));
            } catch (SecurityException | IllegalArgumentException ignored) {
                signals.remove(signal);
            }
        }
        if (signals.isEmpty()) finishFix("unavailable");
    }

    private void accept(PluginCall call, CancellationSignal signal, Location fix) {
        if (call != locating) return;
        signals.remove(signal);
        if (fix != null && fix.hasAccuracy() && fix.getAccuracy() > 0
            && Math.abs(System.currentTimeMillis() - fix.getTime()) <= 30_000
            && (best == null || fix.getAccuracy() < best.getAccuracy())) {
            best = fix;
        }
        if (signals.isEmpty() || (best != null && best.getAccuracy() <= 25)) finishFix("unavailable");
    }

    private void finishFix(String failure) {
        PluginCall call = locating;
        if (call == null) return;
        locating = null;
        main.removeCallbacks(timeout);
        for (CancellationSignal signal : signals) signal.cancel();
        signals.clear();
        Location fix = best;
        best = null;
        if (!granted(Manifest.permission.ACCESS_COARSE_LOCATION)) failure = "denied";
        if (fix == null || !foreground() || failure.equals("denied") || failure.equals("background")) {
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
            main.postDelayed(addressTimeout, 5_000);
            try {
                if (!Geocoder.isPresent()) {
                    finishAddress(call, "");
                    return;
                }
                Geocoder coder = new Geocoder(getContext(), Locale.getDefault());
                if (Build.VERSION.SDK_INT >= 33) {
                    coder.getFromLocation(latitude, longitude, 1, new Geocoder.GeocodeListener() {
                        @Override
                        public void onGeocode(List<Address> addresses) {
                            main.post(() -> finishAddress(call, format(addresses)));
                        }

                        @Override
                        public void onError(String errorMessage) {
                            main.post(() -> finishAddress(call, ""));
                        }
                    });
                } else {
                    legacyGeocoder.execute(() -> reverseLegacy(call, coder, latitude, longitude));
                }
            } catch (RuntimeException ignored) {
                finishAddress(call, "");
            }
        });
    }

    @SuppressWarnings("deprecation")
    private void reverseLegacy(PluginCall call, Geocoder coder, double latitude, double longitude) {
        try {
            String address = format(coder.getFromLocation(latitude, longitude, 1));
            main.post(() -> finishAddress(call, address));
        } catch (IOException | RuntimeException ignored) {
            main.post(() -> finishAddress(call, ""));
        }
    }

    private static String format(List<Address> addresses) {
        if (addresses == null || addresses.isEmpty()) return "";
        Address address = addresses.get(0);
        StringBuilder result = new StringBuilder();
        for (int i = 0; i <= address.getMaxAddressLineIndex(); i++) {
            String line = address.getAddressLine(i);
            if (line == null || line.trim().isEmpty()) continue;
            if (result.length() > 0) result.append(", ");
            result.append(line.trim());
        }
        if (result.length() == 0) {
            String[] parts = {address.getAdminArea(), address.getLocality(), address.getSubLocality(),
                address.getThoroughfare(), address.getSubThoroughfare()};
            for (String part : parts) {
                if (part == null || part.trim().isEmpty()) continue;
                if (result.length() > 0) result.append(" ");
                result.append(part.trim());
            }
        }
        return result.toString();
    }

    private void finishAddress(PluginCall call, String address) {
        if (call == null || call != resolving) return;
        resolving = null;
        main.removeCallbacks(addressTimeout);
        call.resolve(new JSObject().put("address", foreground() ? address : ""));
    }

    @Override
    protected void handleOnStop() {
        finishFix("background");
        finishAddress(resolving, "");
    }

    @Override
    protected void handleOnDestroy() {
        handleOnStop();
        legacyGeocoder.shutdownNow();
    }
}
