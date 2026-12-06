package app.sevencodex.reader;

import static org.junit.Assert.*;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.oned.EAN13Writer;
import java.nio.ByteBuffer;
import org.junit.Test;

public class IsbnDecoderTest {
    private static final String BOOK = "9780593652886";

    private static IsbnDecoder.Frame barcode(String code) {
        int width = 470, height = 187, start = 37, pixelStride = 2, rowStride = width * pixelStride + 23;
        BitMatrix bars = new EAN13Writer().encode(code, BarcodeFormat.EAN_13, width, height);
        ByteBuffer bytes = ByteBuffer.allocateDirect(start + rowStride * height);
        for (int y = 0; y < height; y++) {
            for (int x = 0; x < width; x++) {
                // Low contrast, uneven light, a crop offset and non-contiguous sensor pixels.
                int shade = 26 * x / width;
                bytes.put(start + rowStride * y + pixelStride * x, (byte) ((bars.get(x, y) ? 76 : 190) + shade));
            }
        }
        return new IsbnDecoder.Frame(bytes, start, pixelStride, rowStride, width, height);
    }

    @Test public void readsStridedCameraFramesAcrossAllFourRotations() {
        IsbnDecoder decoder = new IsbnDecoder();
        IsbnDecoder.Frame frame = barcode(BOOK);
        for (int i = 0; i < 4; i++) {
            assertEquals(BOOK, decoder.read(frame, false));
            frame = frame.quarterTurn();
        }
    }

    @Test public void ignoresRetailCodesOutsideTheIsbnRange() {
        assertNull(new IsbnDecoder().read(barcode("4006381333931"), true));
    }

    @Test public void readsSoftBarsFromTheEmulatorCameraBeforeSharpening() throws Exception {
        byte[] row;
        try (java.io.InputStream in = getClass().getResourceAsStream("/soft-barcode-row.bin")) {
            assertNotNull(in);
            row = in.readAllBytes();
        }
        int height = 64;
        ByteBuffer frame = ByteBuffer.allocate(row.length * height);
        for (int y = 0; y < height; y++) frame.put(row);
        assertEquals(BOOK, new IsbnDecoder().read(new IsbnDecoder.Frame(frame, 0, 1, row.length, row.length, height), false));
    }
}
