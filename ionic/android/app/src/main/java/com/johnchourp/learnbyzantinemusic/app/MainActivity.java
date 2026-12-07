package com.johnchourp.learnbyzantinemusic.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;
import com.johnchourp.learnbyzantinemusic.app.analysis.RecordingDecoderPlugin;
import com.johnchourp.learnbyzantinemusic.app.files.RecordingFilesPlugin;
import com.johnchourp.learnbyzantinemusic.app.player.RecordingPlayerPlugin;
import com.johnchourp.learnbyzantinemusic.app.recorder.RecorderPlugin;

public class MainActivity extends BridgeActivity {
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
        registerPlugin(AppShortcutsPlugin.class);
        super.onCreate(savedInstanceState);
        // The size of the letters is the app's own setting (AppFontScale), which replaces the device's font size
        // as the native BaseActivity does: the WebView would otherwise multiply the page by the system's scale.
        getBridge().getWebView().getSettings().setTextZoom(100);
    }
}
