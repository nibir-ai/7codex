package app.sevencodex.reader;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Bitmap;
import android.graphics.BitmapFactory;
import android.graphics.Canvas;
import android.graphics.Color;
import android.graphics.Paint;
import android.net.Uri;
import android.os.Bundle;
import android.os.Build;
import android.util.TypedValue;
import android.view.View;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;
import java.io.IOException;
import java.io.InputStream;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.HashSet;
import java.util.Locale;
import java.util.Set;

public class ReadingWidgets extends AppWidgetProvider {
    public static final class Desk extends ReadingWidgets {}
    public static final class Week extends ReadingWidgets {}
    private static final int IRIS = 0xffbcacff;
    private boolean weekly() { return this instanceof Week; }

    static void save(Context context, String incoming) {
        SharedPreferences prefs = context.getSharedPreferences("reader_widgets", Context.MODE_PRIVATE);
        if (incoming.equals(prefs.getString("snapshot", ""))) return;
        if (incoming.isEmpty()) prefs.edit().remove("snapshot").apply();
        else prefs.edit().putString("snapshot", incoming).apply();
        refresh(context, Desk.class);
        refresh(context, Week.class);
    }

    private static void refresh(Context context, Class<? extends ReadingWidgets> provider) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, provider));
        if (ids.length == 0) return;
        boolean weekly = provider == Week.class;
        for (int id : ids) render(context, manager, id, weekly, manager.getAppWidgetOptions(id));
    }

    @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
        for (int id : ids) render(context, manager, id, weekly(), manager.getAppWidgetOptions(id));
    }
    @Override public void onAppWidgetOptionsChanged(Context context, AppWidgetManager manager, int id, Bundle options) {
        render(context, manager, id, weekly(), options);
    }
    @Override public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        if (Intent.ACTION_DATE_CHANGED.equals(intent.getAction()) || Intent.ACTION_TIMEZONE_CHANGED.equals(intent.getAction()))
            refresh(context, getClass());
    }

    private static PendingIntent route(Context context, int id, String action, String isbn) {
        Uri.Builder uri = new Uri.Builder().scheme("app.sevencodex.reader").authority("widget").appendPath(action);
        if (!isbn.isEmpty()) uri.appendQueryParameter("isbn", isbn);
        Intent intent = new Intent(Intent.ACTION_VIEW, uri.build(), context, MainActivity.class)
            .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        return PendingIntent.getActivity(context, id, intent, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    }

    private static void render(Context context, AppWidgetManager manager, int id, boolean weekly, Bundle options) {
        String raw = context.getSharedPreferences("reader_widgets", Context.MODE_PRIVATE).getString("snapshot", "");
        JSONObject info;
        try { info = new JSONObject(raw); } catch (JSONException ignored) { info = new JSONObject(); }
        int accent = IRIS;
        try { accent = Color.parseColor(info.optString("accent", "#bcacff")); } catch (IllegalArgumentException ignored) {}
        int width = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MIN_WIDTH, 250);
        int height = options.getInt(AppWidgetManager.OPTION_APPWIDGET_MAX_HEIGHT, 140);
        RemoteViews v = new RemoteViews(context.getPackageName(), weekly ? R.layout.widget_week : R.layout.widget_desk);
        boolean spacious = height >= 159 && width >= 210;
        if (Build.VERSION.SDK_INT >= 31 && spacious) {
            if (!weekly) {
                v.setViewLayoutWidth(R.id.widget_jacket,64,TypedValue.COMPLEX_UNIT_DIP);
                v.setViewLayoutHeight(R.id.widget_jacket,93,TypedValue.COMPLEX_UNIT_DIP);
            } else v.setViewLayoutHeight(R.id.widget_week_strip,37,TypedValue.COMPLEX_UNIT_DIP);
            v.setTextViewTextSize(R.id.widget_title,TypedValue.COMPLEX_UNIT_SP,weekly?28:25);
        }
        boolean signedIn = info.has("goal");
        String isbn = info.optString("isbn");
        String title = info.optString("title");
        String detail, button, target, buttonTarget;
        if (weekly) {
            Set<String> dates = new HashSet<>();
            JSONArray datesJson = info.optJSONArray("days");
            if (datesJson != null) for (int i = 0; i < datesJson.length(); i++) dates.add(datesJson.optString(i));
            SimpleDateFormat format = new SimpleDateFormat("yyyy-MM-dd", Locale.US);
            Calendar today = Calendar.getInstance();
            today.set(Calendar.HOUR_OF_DAY, 12);
            Calendar cursor = (Calendar) today.clone();
            if (!dates.contains(format.format(cursor.getTime()))) cursor.add(Calendar.DATE, -1);
            int streak = 0;
            while (dates.contains(format.format(cursor.getTime()))) { streak++; cursor.add(Calendar.DATE, -1); }
            Calendar day = (Calendar) today.clone();
            int offset = (day.get(Calendar.DAY_OF_WEEK) + 5) % 7;
            day.add(Calendar.DATE, -offset);
            boolean[] week = new boolean[7]; int count = 0;
            for (int i = 0; i < 7; i++) {
                week[i] = i <= offset && dates.contains(format.format(day.getTime()));
                if (week[i]) count++;
                day.add(Calendar.DATE, 1);
            }
            title = signedIn ? streak + " day streak" : "Your reading week";
            detail = signedIn ? count+" of "+info.optInt("goal",3)+" reading days" : "Open your library";
            button = signedIn ? "Log reading" : "Open"; target = "activity"; buttonTarget = "log";
            v.setImageViewBitmap(R.id.widget_week_strip, weekStrip(week,offset,accent,spacious));
            v.setContentDescription(R.id.widget_week_strip, detail);
        } else {
            boolean active = info.optBoolean("active");
            if (title.isEmpty()) title = signedIn ? "Add your first book" : "Your reading desk";
            String author = info.optString("author");
            int page = info.optInt("page"), total = info.optInt("total");
            detail = active && page > 0 ? "Page "+page+(total>0?" of "+total:"") : info.optString("status", "Open your library");
            if (page>0 && total>0) {
                Bitmap bar=Bitmap.createBitmap(300,9,Bitmap.Config.ARGB_8888);Canvas canvas=new Canvas(bar);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
                paint.setColor(0xff46424c);canvas.drawRoundRect(0,1,300,8,3,3,paint);paint.setColor(accent);
                canvas.drawRoundRect(0,1,Math.min(300,300f*page/total),8,3,3,paint);
                v.setImageViewBitmap(R.id.widget_book_progress,bar);
            }
            v.setViewVisibility(R.id.widget_book_progress,page>0&&total>0&&height>115?View.VISIBLE:View.GONE);
            button = active ? "Update page" : !isbn.isEmpty() ? "Open book" : signedIn ? "Scan ISBN" : "Open";
            target = isbn.isEmpty()?"desk":"book"; buttonTarget = active?"bookmark":signedIn&&isbn.isEmpty()?"scan":target;
            v.setTextViewText(R.id.widget_author,author);
            v.setViewVisibility(R.id.widget_author,height<110||author.isEmpty()?View.GONE:View.VISIBLE);
            v.setTextViewText(R.id.widget_initial,new String(Character.toChars(title.codePointAt(0))).toUpperCase(Locale.ROOT));
            Bitmap cover = loadCover(context,info.optString("cover"));
            v.setImageViewBitmap(R.id.widget_cover,cover);
            v.setViewVisibility(R.id.widget_jacket,width<180||height<100?View.GONE:View.VISIBLE);
            v.setViewVisibility(R.id.widget_cover,cover==null?View.GONE:View.VISIBLE);
        }
        v.setTextViewText(R.id.widget_title,title);
        v.setTextViewText(R.id.widget_detail,detail);
        v.setTextViewText(R.id.widget_action,button);
        v.setTextColor(R.id.widget_action,accent);
        v.setTextColor(R.id.widget_label,accent);
        v.setViewVisibility(R.id.widget_detail,width<180?View.GONE:View.VISIBLE);
        v.setOnClickPendingIntent(R.id.widget_root,route(context,id,target,isbn));
        v.setOnClickPendingIntent(R.id.widget_action,route(context,id,buttonTarget,isbn));
        manager.updateAppWidget(id,v);
    }

    private static Bitmap loadCover(Context context, String cover) {
        if (!cover.matches("/art/[0-9]{13}\\.webp")) return null;
        try (InputStream stream = context.getAssets().open("public"+cover)) {
            BitmapFactory.Options options = new BitmapFactory.Options(); options.inSampleSize = 4;
            return BitmapFactory.decodeStream(stream,null,options);
        } catch (IOException ignored) { return null; }
    }
    private static Bitmap weekStrip(boolean[] week,int today,int accent,boolean spacious) {
        Bitmap image = Bitmap.createBitmap(420,spacious?54:38,Bitmap.Config.ARGB_8888);
        Canvas canvas = new Canvas(image);Paint paint=new Paint(Paint.ANTI_ALIAS_FLAG);
        for(int i=0;i<7;i++){
            float left = i*60+2;
            if(spacious){paint.setTextSize(16);paint.setTextAlign(Paint.Align.CENTER);paint.setColor(i==today?accent:0xffc1b9c9);canvas.drawText(new String[]{"M","T","W","T","F","S","S"}[i],left+26,48,paint);}
            paint.setColor(week[i]?accent:0xff46424c);
            canvas.drawRoundRect(left,12,left+53,27,7,7,paint);
            if(i==today&&!week[i]){
                paint.setStyle(Paint.Style.STROKE);paint.setStrokeWidth(2);paint.setColor(accent);
                canvas.drawRoundRect(left+1,12,left+52,27,7,7,paint);paint.setStyle(Paint.Style.FILL);
            }
        }
        return image;
    }
}
