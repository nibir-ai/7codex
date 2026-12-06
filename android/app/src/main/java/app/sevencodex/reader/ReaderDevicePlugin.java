package app.sevencodex.reader;

import android.Manifest;
import android.content.Intent;
import android.net.Uri;
import java.util.concurrent.atomic.AtomicReference;
import android.os.Build;
import android.view.HapticFeedbackConstants;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "ReaderDevice", permissions = {
    @Permission(alias = "camera", strings = {Manifest.permission.CAMERA})
})
public class ReaderDevicePlugin extends Plugin {
    private final AtomicReference<Uri> pendingWidget = new AtomicReference<>();

    @Override
    protected void handleOnNewIntent(Intent intent) {
        super.handleOnNewIntent(intent);
        Uri uri = intent.getData();
        if (uri == null || !"app.sevencodex.reader".equals(uri.getScheme()) ||
                !"widget".equals(uri.getHost()) || uri.getPathSegments().size() != 1) return;
        pendingWidget.set(uri);
        notifyListeners("widgetAction", new JSObject());
    }

    @PluginMethod
    public void takeWidgetAction(PluginCall call) {
        Uri uri = pendingWidget.getAndSet(null);
        JSObject result = new JSObject();
        if (uri != null) {
            result.put("action", uri.getLastPathSegment());
            String isbn = uri.getQueryParameter("isbn");
            result.put("isbn", isbn == null ? "" : isbn);
        }
        call.resolve(result);
    }

    @PluginMethod
    public void widgets(PluginCall call) {
        JSObject snapshot = call.getObject("snapshot");
        ReadingWidgets.save(getContext(), snapshot == null ? "" : snapshot.toString());
        call.resolve();
    }

    @PluginMethod
    public void pinWidget(PluginCall call) {
        boolean requested = false;
        if (Build.VERSION.SDK_INT >= 26) {
            android.appwidget.AppWidgetManager manager = android.appwidget.AppWidgetManager.getInstance(getContext());
            if (manager.isRequestPinAppWidgetSupported()) {
                Class<?> provider = "week".equals(call.getString("kind")) ? ReadingWidgets.Week.class : ReadingWidgets.Desk.class;
                requested = manager.requestPinAppWidget(new android.content.ComponentName(getContext(), provider), null, null);
            }
        }
        JSObject result = new JSObject(); result.put("requested", requested); call.resolve(result);
    }
    @PluginMethod
    public void tick(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            int effect = Build.VERSION.SDK_INT >= 34
                ? HapticFeedbackConstants.SEGMENT_FREQUENT_TICK : HapticFeedbackConstants.CLOCK_TICK;
            getBridge().getWebView().performHapticFeedback(effect);
            call.resolve();
        });
    }

    @PluginMethod
    public void scan(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) {
            launchScanner(call);
        } else {
            requestPermissionForAlias("camera", call, "cameraPermission");
        }
    }

    @PermissionCallback
    private void cameraPermission(PluginCall call) {
        if (getPermissionState("camera") == PermissionState.GRANTED) launchScanner(call);
        else finish(call, "permission", null);
    }

    private void launchScanner(PluginCall call) {
        Intent intent = new Intent(getContext(), IsbnScannerActivity.class);
        startActivityForResult(call, intent, "scanResult");
    }

    @ActivityCallback
    private void scanResult(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        String action = data == null ? null : data.getStringExtra("action");
        finish(call, action == null ? "cancel" : action, data == null ? null : data.getStringExtra("isbn"));
    }

    private static void finish(PluginCall call, String action, String isbn) {
        JSObject result = new JSObject();
        result.put("action", action);
        if (isbn != null) result.put("isbn", isbn);
        call.resolve(result);
    }
}
