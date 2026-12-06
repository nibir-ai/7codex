package app.sevencodex.reader;

import android.content.Intent;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.hardware.camera2.CameraCharacteristics;
import android.hardware.camera2.CaptureRequest;
import android.net.Uri;
import android.os.Bundle;
import android.os.SystemClock;
import android.util.Size;
import android.view.View;
import android.widget.Button;
import android.widget.TextView;
import androidx.activity.EdgeToEdge;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.appcompat.app.AppCompatActivity;
import androidx.camera.camera2.interop.Camera2CameraInfo;
import androidx.camera.core.CameraInfo;
import androidx.camera.core.CameraSelector;
import androidx.camera.core.FocusMeteringAction;
import androidx.camera.core.ImageAnalysis;
import androidx.camera.core.ImageProxy;
import androidx.camera.core.TorchState;
import androidx.camera.core.ZoomState;
import androidx.camera.core.resolutionselector.ResolutionSelector;
import androidx.camera.core.resolutionselector.ResolutionStrategy;
import androidx.camera.view.CameraController;
import androidx.camera.view.LifecycleCameraController;
import androidx.camera.view.PreviewView;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsCompat;
import java.io.IOException;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public final class IsbnScannerActivity extends AppCompatActivity {
    private static final String CAMERA_HINT = "Center the barcode in the frame. Tap it to focus.";
    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private final IsbnDecoder decoder = new IsbnDecoder();
    private final ActivityResultLauncher<String> choosePhoto =
        registerForActivityResult(new ActivityResultContracts.GetContent(), this::photoSelected);
    private LifecycleCameraController controller;
    private PreviewView preview;
    private TextView hint;
    private Button torch, zoom;
    private volatile boolean selectingPhoto;
    private long lastFrame, lastFullScan;
    private String cameraHint = CAMERA_HINT;
    private long lastManualFocus;
    private boolean finished;

    @Override protected void onCreate(Bundle state) {
        super.onCreate(state);
        EdgeToEdge.enable(this);
        setContentView(R.layout.isbn_scanner);
        View root = findViewById(R.id.scanner_root);
        WindowCompat.getInsetsController(getWindow(), root).setAppearanceLightStatusBars(false);
        WindowCompat.getInsetsController(getWindow(), root).setAppearanceLightNavigationBars(false);
        ViewCompat.setOnApplyWindowInsetsListener(root, (v, insets) -> {
            Insets bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() | WindowInsetsCompat.Type.displayCutout());
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom);
            return insets;
        });
        ViewCompat.requestApplyInsets(root);
        hint = findViewById(R.id.scan_hint);
        torch = findViewById(R.id.torch);
        zoom = findViewById(R.id.zoom);
        findViewById(R.id.close_scanner).setOnClickListener(v -> complete("cancel", null));
        findViewById(R.id.type_isbn).setOnClickListener(v -> complete("type", null));
        findViewById(R.id.pick_barcode).setOnClickListener(v -> {
            if (selectingPhoto) return;
            selectingPhoto = true;
            choosePhoto.launch("image/*");
        });
        selectingPhoto = state != null && state.getBoolean("picking");
        try {
            startCamera();
        } catch (RuntimeException failure) {
            cameraUnavailable();
        }
    }

    @Override protected void onSaveInstanceState(Bundle state) {
        super.onSaveInstanceState(state);
        state.putBoolean("picking", selectingPhoto);
    }

    private void startCamera() {
        preview = findViewById(R.id.camera_preview);
        ScanGuide guide = findViewById(R.id.scan_guide);
        controller = new LifecycleCameraController(this);
        CameraSelector back = new CameraSelector.Builder()
            .requireLensFacing(CameraSelector.LENS_FACING_BACK)
            .addCameraFilter(infos -> {
                List<CameraInfo> focusing = new ArrayList<>();
                for (CameraInfo info : infos) if (supportsAutofocus(info)) focusing.add(info);
                return focusing.isEmpty() ? infos : focusing;
            }).build();
        controller.setCameraSelector(back);
        controller.setEnabledUseCases(CameraController.IMAGE_ANALYSIS);
        ResolutionStrategy resolution = new ResolutionStrategy(new Size(1920, 1080),
            ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER);
        controller.setImageAnalysisResolutionSelector(new ResolutionSelector.Builder().setResolutionStrategy(resolution).build());
        controller.setImageAnalysisBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST);
        controller.setImageAnalysisAnalyzer(worker, this::analyze);
        // CameraX manages continuous AF and temporarily switches to single-shot AF/AE for a tap.
        controller.setTapToFocusEnabled(true);
        controller.setTapToFocusAutoCancelDuration(3, TimeUnit.SECONDS);
        controller.setPinchToZoomEnabled(true);
        controller.getTapToFocusInfoState().observe(this, info -> {
            guide.showFocus(info);
            if (info == null || selectingPhoto) return;
            if (info.getFocusState() == CameraController.TAP_TO_FOCUS_STARTED) lastManualFocus = SystemClock.elapsedRealtime();
            switch (info.getFocusState()) {
                case CameraController.TAP_TO_FOCUS_STARTED: hint.setText("Focusing…"); break;
                case CameraController.TAP_TO_FOCUS_FOCUSED: hint.setText("Focus locked. Hold still."); break;
                case CameraController.TAP_TO_FOCUS_NOT_FOCUSED:
                case CameraController.TAP_TO_FOCUS_FAILED: hint.setText("Move a little farther back and tap the barcode again."); break;
                default: hint.setText(cameraHint);
            }
        });
        preview.setController(controller);
        controller.bindToLifecycle(this);
        var initialized = controller.getInitializationFuture();
        initialized.addListener(() -> {
            try { initialized.get(); }
            catch (Exception unavailable) { cameraUnavailable(); }
        }, androidx.core.content.ContextCompat.getMainExecutor(this));
        preview.getPreviewStreamState().observe(this, state -> {
            preview.removeCallbacks(refocus);
            if (state == PreviewView.StreamState.STREAMING && controller.getCameraInfo() != null) {
                CameraInfo info = controller.getCameraInfo();
                torch.setEnabled(info.hasFlashUnit());
                cameraHint = supportsAutofocus(info)
                    ? CAMERA_HINT : "Move back until the bars look sharp. Pinch to zoom in.";
                if (!selectingPhoto) hint.setText(cameraHint);
                if (supportsAutofocus(info) && !supportsContinuousFocus(info)) preview.post(refocus);
            }
        });
        controller.getTorchState().observe(this, state -> {
            boolean on = state != null && state == TorchState.ON;
            torch.setText(on ? "Light off" : "Light on");
        });
        torch.setOnClickListener(v -> controller.enableTorch(!Integer.valueOf(TorchState.ON).equals(controller.getTorchState().getValue())));
        controller.getZoomState().observe(this, z -> {
            if (z == null) return;
            zoom.setEnabled(z.getMaxZoomRatio() > 1.05f);
            zoom.setText(java.text.NumberFormat.getNumberInstance().format(Math.round(z.getZoomRatio() * 10f) / 10d) + "×");
            zoom.setContentDescription("Camera zoom " + zoom.getText());
        });
        zoom.setOnClickListener(v -> {
            ZoomState z = controller.getZoomState().getValue();
            if (z != null) controller.setZoomRatio(z.getZoomRatio() > 1.05f ? 1f : Math.min(2f, z.getMaxZoomRatio()));
        });
    }

    private static boolean supportsAutofocus(CameraInfo info) {
        int[] modes = Camera2CameraInfo.from(info).getCameraCharacteristic(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
        if (modes != null) for (int mode : modes) {
            if (mode == CaptureRequest.CONTROL_AF_MODE_AUTO || mode == CaptureRequest.CONTROL_AF_MODE_MACRO ||
                mode == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE || mode == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO) return true;
        }
        return false;
    }

    private static boolean supportsContinuousFocus(CameraInfo info) {
        int[] modes = Camera2CameraInfo.from(info).getCameraCharacteristic(CameraCharacteristics.CONTROL_AF_AVAILABLE_MODES);
        if (modes != null) for (int mode : modes)
            if (mode == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_PICTURE || mode == CaptureRequest.CONTROL_AF_MODE_CONTINUOUS_VIDEO) return true;
        return false;
    }

    // Single-shot lenses do not refocus just because the book moves closer.
    private final Runnable refocus = new Runnable() {
        @Override public void run() {
            if (isFinishing() || isDestroyed() || preview.getPreviewStreamState().getValue() != PreviewView.StreamState.STREAMING) return;
            if (!selectingPhoto && SystemClock.elapsedRealtime() - lastManualFocus > 4000 &&
                controller.getCameraInfo() != null && controller.getCameraControl() != null) {
                var center = preview.getMeteringPointFactory().createPoint(preview.getWidth() * .5f, preview.getHeight() * .5f);
                var action = new FocusMeteringAction.Builder(center, FocusMeteringAction.FLAG_AF | FocusMeteringAction.FLAG_AE)
                    .setAutoCancelDuration(2, TimeUnit.SECONDS).build();
                if (controller.getCameraInfo().isFocusMeteringSupported(action)) controller.getCameraControl().startFocusAndMetering(action);
            }
            preview.postDelayed(this, 3400);
        }
    };

    private void cameraUnavailable() {
        if (!isDestroyed()) hint.setText("Camera unavailable. Choose a barcode photo or type the ISBN.");
    }

    private void analyze(ImageProxy frame) {
        try {
            long now = SystemClock.elapsedRealtime();
            if (selectingPhoto || now - lastFrame < 110) return;
            lastFrame = now;
            // Read center rows immediately and periodically sweep the whole frame for off-center labels.
            boolean thorough = now - lastFullScan >= 750;
            if (thorough) lastFullScan = now;
            String isbn = decoder.read(frame, thorough);
            if (isbn != null) runOnUiThread(() -> {
                if (!selectingPhoto) complete("isbn", isbn);
            });
        } finally {
            frame.close();
        }
    }

    private void photoSelected(Uri uri) {
        if (uri == null) { selectingPhoto = false; return; }
        selectingPhoto = true;
        hint.setText("Reading barcode photo…");
        worker.execute(() -> {
            String result = null;
            try {
                BitmapFactory.Options options = new BitmapFactory.Options();
                options.inJustDecodeBounds = true;
                try (InputStream size = getContentResolver().openInputStream(uri)) {
                    BitmapFactory.decodeStream(size, null, options);
                }
                options.inSampleSize = 1;
                while (Math.max(options.outWidth, options.outHeight) / options.inSampleSize > 2400) options.inSampleSize *= 2;
                options.inJustDecodeBounds = false;
                try (InputStream stream = getContentResolver().openInputStream(uri)) {
                    Bitmap image = BitmapFactory.decodeStream(stream, null, options);
                    if (image != null) {
                        try { result = decoder.read(image); } finally { image.recycle(); }
                    }
                }
            } catch (IOException | RuntimeException unavailable) {
                // A revoked or unreadable gallery item can be replaced with another photo.
            }
            String isbn = result;
            runOnUiThread(() -> {
                if (isDestroyed() || isFinishing()) return;
                selectingPhoto = false;
                if (isbn != null) complete("isbn", isbn);
                else hint.setText("No ISBN found in that photo. Try a sharper photo or type the ISBN.");
            });
        });
    }

    private void complete(String action, String isbn) {
        if (finished || isFinishing() || isDestroyed()) return;
        finished = true;
        Intent result = new Intent().putExtra("action", action);
        if (isbn != null) result.putExtra("isbn", isbn);
        setResult(RESULT_OK, result);
        finish();
    }

    @Override protected void onDestroy() {
        if (preview != null) preview.removeCallbacks(refocus);
        if (controller != null) {
            controller.clearImageAnalysisAnalyzer();
            controller.unbind();
        }
        worker.shutdown();
        super.onDestroy();
    }
}
