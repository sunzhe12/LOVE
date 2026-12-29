package app.heartnest.couple;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.content.pm.PackageManager;
import android.location.Address;
import android.location.Geocoder;
import android.location.Location;
import android.location.LocationManager;
import android.os.Build;
import android.os.CancellationSignal;
import android.os.Handler;
import android.os.Looper;
import androidx.core.location.LocationManagerCompat;
import java.io.IOException;
import java.util.ArrayList;
import java.util.List;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.function.Consumer;

// Shared one-shot reader for the visible app and the location foreground service.
// Calls, cancellation and delivery are serialized on the main looper.
final class OneShotLocation {
    private final Context context;
    private final Handler main = new Handler(Looper.getMainLooper());
    private final ExecutorService legacyGeocoder = Executors.newSingleThreadExecutor();
    private final List<CancellationSignal> signals = new ArrayList<>();
    private Consumer<Location> locating;
    private Consumer<String> resolving;
    private Location best;
    private final Runnable timeout = this::finishFix;
    private final Runnable addressTimeout = () -> finishAddress(resolving, "");

    OneShotLocation(Context context) {
        this.context = context.getApplicationContext();
    }

    @SuppressLint("MissingPermission")
    void read(Consumer<Location> call) {
        locating = call;
        LocationManager manager = context.getSystemService(LocationManager.class);
        if (manager == null || !LocationManagerCompat.isLocationEnabled(manager)) {
            finishFix();
            return;
        }
        // Use one-shot platform providers, including on devices without Google Play Services.
        main.postDelayed(timeout, 15_000);
        for (String provider : manager.getProviders(true)) {
            if (!LocationManager.NETWORK_PROVIDER.equals(provider)
                && !(LocationManager.GPS_PROVIDER.equals(provider)
                    && context.checkSelfPermission(Manifest.permission.ACCESS_FINE_LOCATION) == PackageManager.PERMISSION_GRANTED)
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
        if (signals.isEmpty()) finishFix();
    }

    private void accept(Consumer<Location> call, CancellationSignal signal, Location fix) {
        if (call != locating) return;
        signals.remove(signal);
        if (fix != null && fix.hasAccuracy() && fix.getAccuracy() > 0
            && Math.abs(System.currentTimeMillis() - fix.getTime()) <= 30_000
            && (best == null || fix.getAccuracy() < best.getAccuracy())) {
            best = fix;
        }
        if (signals.isEmpty() || (best != null && best.getAccuracy() <= 25)) finishFix();
    }

    private void finishFix() {
        Consumer<Location> call = locating;
        Location result = best;
        cancelRead();
        if (call != null) call.accept(result);
    }

    void cancelRead() {
        locating = null;
        main.removeCallbacks(timeout);
        for (CancellationSignal signal : signals) signal.cancel();
        signals.clear();
        best = null;
    }

    void reverse(double latitude, double longitude, Consumer<String> call) {
        resolving = call;
        main.postDelayed(addressTimeout, 5_000);
        try {
            if (!Geocoder.isPresent()) {
                finishAddress(call, "");
                return;
            }
            Geocoder coder = new Geocoder(context, Locale.getDefault());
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
    }

    @SuppressWarnings("deprecation")
    private void reverseLegacy(Consumer<String> call, Geocoder coder, double latitude, double longitude) {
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

    private void finishAddress(Consumer<String> call, String address) {
        if (call == null || call != resolving) return;
        resolving = null;
        main.removeCallbacks(addressTimeout);
        call.accept(address);
    }

    void cancelAddress() {
        resolving = null;
        main.removeCallbacks(addressTimeout);
    }

    void close() {
        cancelRead();
        cancelAddress();
        legacyGeocoder.shutdownNow();
    }
}
