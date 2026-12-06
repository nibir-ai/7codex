package app.sevencodex.reader;

import android.content.Context;
import android.graphics.Canvas;
import android.graphics.Paint;
import android.graphics.PointF;
import android.graphics.RectF;
import android.util.AttributeSet;
import android.view.View;
import androidx.camera.view.CameraController;
import androidx.camera.view.TapToFocusInfo;

public final class ScanGuide extends View {
    private final Paint paint = new Paint(Paint.ANTI_ALIAS_FLAG);
    private final RectF box = new RectF();
    private final float density;
    private PointF focus;
    private boolean locked;

    public ScanGuide(Context context, AttributeSet attrs) {
        super(context, attrs);
        density = getResources().getDisplayMetrics().density;
    }

    void showFocus(TapToFocusInfo info) {
        focus = info == null || info.getFocusState() == CameraController.TAP_TO_FOCUS_NOT_STARTED
            ? null : info.getTapPoint();
        locked = info != null && info.getFocusState() == CameraController.TAP_TO_FOCUS_FOCUSED;
        invalidate();
    }

    @Override protected void onDraw(Canvas canvas) {
        float w = getWidth(), h = getHeight(), cx = w / 2, cy = h / 2;
        float halfWidth = Math.min(w * .41f, h * .77f);
        float halfHeight = Math.min(halfWidth * .46f, h * .31f);
        box.set(cx - halfWidth, cy - halfHeight, cx + halfWidth, cy + halfHeight);
        paint.setStyle(Paint.Style.FILL);
        paint.setColor(0x65000000);
        canvas.drawRect(0, 0, w, box.top, paint);
        canvas.drawRect(0, box.bottom, w, h, paint);
        canvas.drawRect(0, box.top, box.left, box.bottom, paint);
        canvas.drawRect(box.right, box.top, w, box.bottom, paint);
        paint.setStyle(Paint.Style.STROKE);
        paint.setStrokeWidth(2.2f * density);
        paint.setStrokeCap(Paint.Cap.ROUND);
        paint.setColor(0xffc9bbff);
        for (int sx : new int[]{-1, 1}) {
            for (int sy : new int[]{-1, 1}) {
                float x = cx + sx * halfWidth, y = cy + sy * halfHeight;
                canvas.drawLine(x, y, x - sx * 18 * density, y, paint);
                canvas.drawLine(x, y, x, y - sy * 18 * density, paint);
            }
        }
        if (focus != null) {
            paint.setColor(locked ? 0xffafe3b6 : 0xfff8f5ff);
            canvas.drawCircle(focus.x, focus.y, (locked ? 19 : 23) * density, paint);
        }
    }
}
