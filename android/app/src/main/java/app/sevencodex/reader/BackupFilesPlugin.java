package app.sevencodex.reader;

import android.app.Activity;
import android.content.Intent;
import android.net.Uri;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.UUID;

@CapacitorPlugin(name = "BackupFiles")
public class BackupFilesPlugin extends Plugin {
    private File directory() { return new File(getContext().getCacheDir(), "shelf-exports"); }

    @Override public void load() {
        File[] old = directory().listFiles();
        if (old != null) for (File file : old) {
            if (file.getName().endsWith(".part") && System.currentTimeMillis()-file.lastModified()>86400000L) file.delete();
        }
    }

    private File staged(PluginCall call) throws IOException {
        String token = call.getString("token", "");
        if (!token.matches("[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}")) throw new IOException("Invalid backup session.");
        File file = new File(directory(), token + ".part");
        if (!file.isFile()) throw new IOException("This backup session expired.");
        return file;
    }

    @PluginMethod public void begin(PluginCall call) {
        String token=UUID.randomUUID().toString();
        File dir=directory();
        try {
            if ((!dir.isDirectory() && !dir.mkdirs()) || !new File(dir,token+".part").createNewFile())
                throw new IOException("Cannot prepare a backup on this device.");
            JSObject r=new JSObject();r.put("token",token);call.resolve(r);
        } catch (IOException e) { call.reject("Cannot prepare a backup. Check available device storage.",e); }
    }

    @PluginMethod public void append(PluginCall call) {
        try (FileOutputStream file = new FileOutputStream(staged(call), true)) {
            file.write(call.getString("text","").getBytes(StandardCharsets.UTF_8));
            call.resolve();
        } catch (IOException e) { call.reject("Could not prepare the complete backup.",e); }
    }

    @PluginMethod public void discard(PluginCall call) {
        try { staged(call).delete(); } catch (IOException ignored) {}
        call.resolve();
    }

    @PluginMethod public void save(PluginCall call) {
        try { staged(call); }
        catch (IOException e) { call.reject("Please create the backup again.",e); return; }
        Intent chooser=new Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/octet-stream").putExtra(Intent.EXTRA_TITLE,call.getString("name","7codex-library.7codex"));
        startActivityForResult(call,chooser,"destination");
    }

    @ActivityCallback private void destination(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri uri=result.getData()==null?null:result.getData().getData();
        if (result.getResultCode()!=Activity.RESULT_OK || uri==null) {
            JSObject r=new JSObject();r.put("saved",false);call.resolve(r);return;
        }
        execute(() -> {
            try (FileInputStream in=new FileInputStream(staged(call));
                 OutputStream out=getContext().getContentResolver().openOutputStream(uri,"wt")) {
                if (out==null) throw new IOException("The chosen location is unavailable.");
                byte[] buffer=new byte[65536];
                int count;
                while ((count=in.read(buffer))!=-1) out.write(buffer,0,count);
                out.flush();
            } catch (IOException | SecurityException e) { call.reject("The backup could not be saved. Choose another location.",e);return; }
            JSObject r=new JSObject();r.put("saved",true);call.resolve(r);
        });
    }
}
