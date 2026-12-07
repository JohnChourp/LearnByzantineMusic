package com.johnchourp.learnbyzantinemusic.app;

import android.media.AudioDeviceCallback;
import android.media.AudioDeviceInfo;
import android.media.AudioManager;
import android.os.Handler;
import android.os.Looper;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.util.HashSet;
import java.util.Set;

/**
 * Whether media plays from the phone's own speaker, ported from the native {@code SpeakerIsonHint} and the output
 * watcher of {@code EightModesActivity} (ClickUp 1amndjntq9b): «Πού είμαι» hears a speaker's ison as a voice, so the
 * page says «βάλε ακουστικά» only then. {@code change} reports every change while a page listens. Its TypeScript side
 * is {@code src/app/audio/native/audio-route.ts}.
 */
@CapacitorPlugin(name = "AudioRoute")
public class AudioRoutePlugin extends Plugin {
    /** The native {@code SpeakerIsonHint.EXTERNAL_MEDIA_OUTPUTS}: every output that takes media off the speaker. */
    private static final Set<Integer> EXTERNAL_MEDIA_OUTPUTS = new HashSet<>();

    static {
        int[] types = {
            AudioDeviceInfo.TYPE_WIRED_HEADSET,
            AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
            AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
            AudioDeviceInfo.TYPE_USB_HEADSET,
            AudioDeviceInfo.TYPE_USB_DEVICE,
            AudioDeviceInfo.TYPE_USB_ACCESSORY,
            AudioDeviceInfo.TYPE_LINE_ANALOG,
            AudioDeviceInfo.TYPE_LINE_DIGITAL,
            AudioDeviceInfo.TYPE_AUX_LINE,
            AudioDeviceInfo.TYPE_HDMI,
            AudioDeviceInfo.TYPE_DOCK,
            AudioDeviceInfo.TYPE_DOCK_ANALOG,
            AudioDeviceInfo.TYPE_HEARING_AID,
            AudioDeviceInfo.TYPE_BLE_HEADSET,
            AudioDeviceInfo.TYPE_BLE_SPEAKER,
            AudioDeviceInfo.TYPE_BLE_BROADCAST,
        };
        for (int type : types) {
            EXTERNAL_MEDIA_OUTPUTS.add(type);
        }
    }

    private AudioManager audioManager;
    private Boolean lastReported;

    private final AudioDeviceCallback watcher = new AudioDeviceCallback() {
        @Override
        public void onAudioDevicesAdded(AudioDeviceInfo[] addedDevices) {
            report();
        }

        @Override
        public void onAudioDevicesRemoved(AudioDeviceInfo[] removedDevices) {
            report();
        }
    };

    @Override
    public void load() {
        audioManager = getContext().getSystemService(AudioManager.class);
        audioManager.registerAudioDeviceCallback(watcher, new Handler(Looper.getMainLooper()));
    }

    @Override
    protected void handleOnDestroy() {
        audioManager.unregisterAudioDeviceCallback(watcher);
    }

    @PluginMethod
    public void onPhoneSpeaker(PluginCall call) {
        JSObject result = new JSObject();
        result.put("value", playsFromPhoneSpeaker());
        call.resolve(result);
    }

    private void report() {
        boolean now = playsFromPhoneSpeaker();
        if (lastReported != null && lastReported == now) {
            return;
        }
        lastReported = now;
        JSObject event = new JSObject();
        event.put("onPhoneSpeaker", now);
        notifyListeners("change", event);
    }

    private boolean playsFromPhoneSpeaker() {
        for (AudioDeviceInfo device : audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS)) {
            if (EXTERNAL_MEDIA_OUTPUTS.contains(device.getType())) {
                return false;
            }
        }
        return true;
    }
}
