package app.sevencodex.reader;

import android.graphics.Bitmap;
import android.graphics.Rect;
import androidx.camera.core.ImageProxy;
import com.google.zxing.BinaryBitmap;
import com.google.zxing.DecodeHintType;
import com.google.zxing.LuminanceSource;
import com.google.zxing.ReaderException;
import com.google.zxing.common.BitArray;
import com.google.zxing.common.HybridBinarizer;
import com.google.zxing.oned.EAN13Reader;
import java.nio.ByteBuffer;
import java.util.Collections;
import java.util.Map;

/** Read the camera's Y plane directly. A rotated view shares its original bytes. */
final class IsbnDecoder {
    private final EAN13Reader reader = new EAN13Reader();
    private static final Map<DecodeHintType, ?> HINTS =
        Collections.singletonMap(DecodeHintType.TRY_HARDER, Boolean.TRUE);

    String read(ImageProxy image, boolean thorough) {
        ImageProxy.PlaneProxy plane = image.getPlanes()[0];
        Rect crop = image.getCropRect();
        ByteBuffer buffer = plane.getBuffer().duplicate();
        int xs = plane.getPixelStride(), ys = plane.getRowStride();
        int start = buffer.position() + crop.top * ys + crop.left * xs;
        Frame frame = new Frame(buffer, start, xs, ys, crop.width(), crop.height());
        // An EAN reader reads in both directions. Only the axis matters.
        if (image.getImageInfo().getRotationDegrees() % 180 != 0) frame = frame.quarterTurn();
        return read(frame, thorough);
    }

    String read(Bitmap bitmap) {
        int w = bitmap.getWidth(), h = bitmap.getHeight();
        int[] row = new int[w];
        byte[] luminance = new byte[w * h];
        for (int y = 0; y < h; y++) {
            bitmap.getPixels(row, 0, w, 0, y, w, 1);
            for (int x = 0; x < w; x++) {
                int p = row[x];
                luminance[y * w + x] = (byte) ((77 * ((p >> 16) & 255)
                    + 150 * ((p >> 8) & 255) + 29 * (p & 255)) >> 8);
            }
        }
        return read(new Frame(ByteBuffer.wrap(luminance), 0, 1, w, w, h), true);
    }

    String read(Frame frame, boolean thorough) {
        String isbn = readUnsharpened(frame);
        if (isbn == null) isbn = readUnsharpened(frame.quarterTurn());
        if (isbn == null && thorough) isbn = decode(frame, HINTS);
        return isbn;
    }

    // A camera often already sharpens its output. Sharpening these rows again can
    // erase a narrow bar. Threshold the original luminance before the full-frame pass.
    private String readUnsharpened(Frame frame) {
        int width = frame.getWidth();
        if (width < 95) return null;
        byte[] row = new byte[width];
        BitArray bits = new BitArray(width);
        for (int position : ROWS) {
            int y = frame.getHeight() * position / 100;
            frame.getRow(y, row);
            int low = 255, high = 0;
            for (byte pixel : row) {
                int shade = pixel & 255;
                low = Math.min(low, shade); high = Math.max(high, shade);
            }
            if (high - low < 24) continue;
            for (int ratio : THRESHOLDS) {
                int threshold = low + (high - low) * ratio / 100;
                bits.clear();
                for (int x = 0; x < width; x++) if ((row[x] & 255) < threshold) bits.set(x);
                for (int direction = 0; direction < 2; direction++) {
                    if (direction == 1) bits.reverse();
                    try {
                        String text = reader.decodeRow(y, bits, Collections.emptyMap()).getText();
                        if (isBook(text)) return text;
                    } catch (ReaderException miss) { /* Try the next direction or exposure. */ }
                }
            }
        }
        return null;
    }

    private static final int[] ROWS = {50, 44, 56, 36, 64, 25, 75, 14, 86};
    private static final int[] THRESHOLDS = {50, 38, 62};
    private static boolean isBook(String text) {
        return text.length() == 13 && (text.startsWith("978") || text.startsWith("979") && !text.startsWith("9790"));
    }

    private String decode(Frame frame, Map<DecodeHintType, ?> hints) {
        try {
            String text = reader.decode(new BinaryBitmap(new HybridBinarizer(frame)), hints).getText();
            return isBook(text) ? text : null;
        } catch (ReaderException noIsbn) {
            return null;
        } finally {
            reader.reset();
        }
    }

    static final class Frame extends LuminanceSource {
        private final ByteBuffer bytes;
        private final int start, xs, ys;

        Frame(ByteBuffer bytes, int start, int xs, int ys, int width, int height) {
            super(width, height);
            this.bytes = bytes;
            this.start = start;
            this.xs = xs;
            this.ys = ys;
        }

        @Override public byte[] getRow(int y, byte[] dst) {
            int width = getWidth();
            if (dst == null || dst.length < width) dst = new byte[width];
            int index = start + y * ys;
            if (xs == 1) {
                bytes.position(index);
                bytes.get(dst, 0, width);
            } else {
                for (int x = 0; x < width; x++, index += xs) dst[x] = bytes.get(index);
            }
            return dst;
        }

        @Override public byte[] getMatrix() {
            int width = getWidth();
            byte[] matrix = new byte[width * getHeight()], row = new byte[width];
            for (int y = 0; y < getHeight(); y++)
                System.arraycopy(getRow(y, row), 0, matrix, y * width, width);
            return matrix;
        }

        Frame quarterTurn() {
            return new Frame(bytes, start + (getWidth() - 1) * xs, ys, -xs, getHeight(), getWidth());
        }
        @Override public boolean isRotateSupported() { return true; }
        @Override public LuminanceSource rotateCounterClockwise() { return quarterTurn(); }
    }
}
