package com.johnchourp.learnbyzantinemusic.app;

import android.graphics.Color;
import android.graphics.drawable.ColorDrawable;
import android.os.Build;
import android.os.Bundle;
import android.view.KeyEvent;
import android.view.View;
import androidx.core.graphics.Insets;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;
import com.getcapacitor.PluginHandle;
import com.johnchourp.learnbyzantinemusic.app.analysis.RecordingDecoderPlugin;
import com.johnchourp.learnbyzantinemusic.app.files.RecordingFilesPlugin;
import com.johnchourp.learnbyzantinemusic.app.lectern.LecternPdfPlugin;
import com.johnchourp.learnbyzantinemusic.app.lectern.LecternWindowPlugin;
import com.johnchourp.learnbyzantinemusic.app.notes.NotesBackupPlugin;
import com.johnchourp.learnbyzantinemusic.app.player.RecordingPlayerPlugin;
import com.johnchourp.learnbyzantinemusic.app.recorder.RecorderPlugin;
import com.johnchourp.learnbyzantinemusic.app.settings.ExternalPagePlugin;
import com.johnchourp.learnbyzantinemusic.app.settings.LearningDataFilesPlugin;

public class MainActivity extends BridgeActivity {
    /** The native `BaseActivity`'s `LIGHT_PAGE_DARK_SCRIM`. */
    private static final int DARK_SCRIM = 0x801B1B1B;

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own plugins register before the bridge starts (Capacitor's rule for local plugins).
        registerPlugin(DeviceVibratorPlugin.class);
        registerPlugin(IsonPlayerPlugin.class);
        registerPlugin(LegacyDataPlugin.class);
        registerPlugin(RecorderPlugin.class);
        registerPlugin(RecordingFilesPlugin.class);
        registerPlugin(RecordingPlayerPlugin.class);
        registerPlugin(RecordingDecoderPlugin.class);
        registerPlugin(TouchTonePlayerPlugin.class);
        registerPlugin(AudioRoutePlugin.class);
        registerPlugin(BackgroundIsonPlugin.class);
        registerPlugin(PracticeReminderPlugin.class);
        registerPlugin(AppShortcutsPlugin.class);
        registerPlugin(NotesBackupPlugin.class);
        registerPlugin(LecternPdfPlugin.class);
        registerPlugin(LecternWindowPlugin.class);
        registerPlugin(LearningDataFilesPlugin.class);
        registerPlugin(ExternalPagePlugin.class);
        keepNavigationBarIconsFree();
        super.onCreate(savedInstanceState);
        shadeWhiteNavigationButtons();
        // The size of the letters is the app's own setting (AppFontScale), which replaces the device's font size
        // as the native BaseActivity does: the WebView would otherwise multiply the page by the system's scale.
        getBridge().getWebView().getSettings().setTextZoom(100);
    }

    /** The lectern's reader takes the page-turn keys before the system (ClickUp 1amndjntq9e, PR 4). */
    @Override
    public boolean dispatchKeyEvent(KeyEvent event) {
        PluginHandle window = getBridge() == null ? null : getBridge().getPlugin("LecternWindow");
        if (window != null && ((LecternWindowPlugin) window.getInstance()).takes(event)) return true;
        return super.dispatchKeyEvent(event);
    }

    /**
     * On Android 15 an edge-to-edge window whose background is a light colour gets its navigation bar forced light
     * (`APPEARANCE_FORCE_LIGHT_NAVIGATION_BARS`, `DecorView.setWindowBackground`), unless the app has chosen a
     * navigation bar colour, and Capacitor's `SystemBars` repaints that background at every style. The bar's icons
     * then stayed dark whatever `SystemBars` asked: under a dialog's dim and in the dark themes, where the native
     * app shows light ones (07 re-check). A colour chosen before the window is built avoids it; from Android 15 the
     * system draws no colour behind the bar anyway, and the icons follow `AppTheme.paintSystemBars` again.
     */
    @SuppressWarnings("deprecation")
    private void keepNavigationBarIconsFree() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.VANILLA_ICE_CREAM) {
            getWindow().setNavigationBarColor(Color.TRANSPARENT);
        }
    }

    /**
     * Android 7 draws the navigation bar's buttons white only; dark ones came with Android 8. On the page's light
     * ground they could hardly be seen, so the bar gets the scrim the native app gives it there (ClickUp
     * 1amndjnxbc1). In the dark themes too: under the WebViews of Android 7 (119 at most) that ground stays light.
     * Drawn over the window, because `setNavigationBarColor` shows nothing here: Capacitor's `SystemBars` takes the
     * insets that the window needs to draw the bar's colour itself.
     */
    private void shadeWhiteNavigationButtons() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) return;
        ColorDrawable shade = new ColorDrawable(DARK_SCRIM);
        View window = getWindow().getDecorView();
        window.getOverlay().add(shade);
        window.addOnLayoutChangeListener((view, left, top, right, bottom, oldLeft, oldTop, oldRight, oldBottom) -> {
            WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(view);
            Insets bar = insets == null ? Insets.NONE : insets.getInsets(WindowInsetsCompat.Type.navigationBars());
            int width = right - left;
            int height = bottom - top;
            // Under the page, or beside it when the phone is turned; nowhere while the bar is hidden.
            if (bar.bottom > 0) shade.setBounds(0, height - bar.bottom, width, height);
            else if (bar.right > 0) shade.setBounds(width - bar.right, 0, width, height);
            else shade.setBounds(0, 0, bar.left, height);
        });
    }
}
