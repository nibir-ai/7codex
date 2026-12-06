package app.sevencodex.reader;

import android.os.Bundle;
import android.view.Window;
import androidx.activity.EdgeToEdge;
import androidx.activity.SystemBarStyle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    protected void onCreate(Bundle state) {
        requestWindowFeature(Window.FEATURE_NO_TITLE);
        int surface = 0xff111114;
        EdgeToEdge.enable(this, SystemBarStyle.dark(surface), SystemBarStyle.dark(surface));
        registerPlugin(ReaderDevicePlugin.class);
        registerPlugin(BackupFilesPlugin.class);
        super.onCreate(state);
        if (getActionBar() != null) getActionBar().hide();
        getWindow().getDecorView().setBackgroundColor(surface);
    }
}
