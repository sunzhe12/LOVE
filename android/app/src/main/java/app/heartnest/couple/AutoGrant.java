package app.heartnest.couple;

import android.location.Location;
import android.os.SystemClock;
import com.getcapacitor.PluginCall;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.URI;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.UUID;
import javax.net.ssl.HttpsURLConnection;
import org.json.JSONException;
import org.json.JSONObject;

// A single grant, held in this process only. No full location snapshot or partner
// location is needed by the automatic publisher.
final class AutoGrant {
    static final class Invalid extends IOException {}
    private static final String STATUS = "/api/location?status=1";
    private final String origin;
    private final String token;
    private final boolean address;
    final String version;
    final long deadline;
    private volatile long cutoff;
    volatile boolean cancelled;

    AutoGrant(PluginCall call) {
        URI url = URI.create(call.getString("base", ""));
        token = call.getString("token", "");
        version = call.getString("version", "");
        long remaining = call.getData().optLong("remainingMs", 0);
        if (!"https".equals(url.getScheme()) || url.getHost() == null || url.getUserInfo() != null
            || url.getRawQuery() != null || url.getRawFragment() != null || !url.getRawPath().isEmpty()
            || !token.matches("[a-zA-Z0-9_-]{43}") || !UUID.fromString(version).toString().equals(version)
            || remaining < 1 || remaining > 8 * 60 * 60_000L) throw new IllegalArgumentException();
        origin = url.toASCIIString();
        deadline = SystemClock.elapsedRealtime() + remaining;
        cutoff = deadline;
        address = call.getBoolean("address", false);
    }

    boolean active() {
        return !cancelled && SystemClock.elapsedRealtime() < cutoff;
    }

    JSONObject status() throws IOException, JSONException {
        long started = SystemClock.elapsedRealtime();
        JSONObject status = request(STATUS, null, false);
        if (!version.equals(status.optString("version")) || !"auto".equals(status.optString("mode"))
            || status.getLong("activeUntil") <= status.getLong("serverNow")
            || status.getLong("revision") < 1) throw new Invalid();
        // Network delay and changes to the handset clock must never extend consent.
        cutoff = Math.min(cutoff, started + status.getLong("activeUntil") - status.getLong("serverNow"));
        if (!active()) throw new Invalid();
        return status;
    }

    void publish(JSONObject status, Location fix, String street) throws IOException, JSONException {
        JSONObject data = new JSONObject().put("version", version)
            .put("latitude", fix.getLatitude()).put("longitude", fix.getLongitude());
        if (street.isEmpty() && address && status.optBoolean("geocoder") && fix.getAccuracy() <= 100) {
            try {
                street = request("/api/address", data, false).optString("address", "");
            } catch (Invalid denied) {
                throw denied;
            } catch (IOException | JSONException ignored) {
                // A missing street name should not suppress a valid point.
            }
        }
        if (Math.abs(System.currentTimeMillis() - fix.getTime()) > 45_000) return;
        street = street.replaceAll("[\\p{Cntrl}\\s]+", " ").trim();
        request(STATUS, data.put("action", "auto").put("revision", status.getLong("revision"))
            .put("accuracy", fix.getAccuracy()).put("address", street.substring(0, Math.min(300, street.length()))), false);
    }

    void withdraw() {
        try {
            request(STATUS, new JSONObject().put("action", "stop").put("version", version), true);
        } catch (IOException | JSONException ignored) {
            // autoStatus lets the UI retry this revocation while the same grant is active.
        }
    }

    private JSONObject request(String path, JSONObject body, boolean stop) throws IOException, JSONException {
        if (!stop && !active()) throw new Invalid();
        HttpsURLConnection connection = (HttpsURLConnection) new URL(origin + path).openConnection();
        try {
            connection.setInstanceFollowRedirects(false);
            connection.setUseCaches(false);
            connection.setConnectTimeout(7_000);
            connection.setReadTimeout(7_000);
            connection.setRequestProperty("Authorization", "Bearer " + token);
            if (body != null) {
                byte[] data = body.toString().getBytes(StandardCharsets.UTF_8);
                connection.setDoOutput(true);
                connection.setFixedLengthStreamingMode(data.length);
                connection.setRequestProperty("Content-Type", "application/json");
                try (OutputStream out = connection.getOutputStream()) {
                    if (!stop && !active()) throw new Invalid();
                    out.write(data);
                }
            }
            int code = connection.getResponseCode();
            if (code == 401 || code == 403 || code == 404) throw new Invalid();
            if (code != 200) throw new IOException();
            try (InputStream in = connection.getInputStream()) {
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buf = new byte[1024];
                int length;
                while ((length = in.read(buf)) != -1) {
                    if (bytes.size() + length > 8192) throw new IOException();
                    bytes.write(buf, 0, length);
                }
                return new JSONObject(bytes.toString("UTF-8"));
            }
        } finally {
            connection.disconnect();
        }
    }
}
