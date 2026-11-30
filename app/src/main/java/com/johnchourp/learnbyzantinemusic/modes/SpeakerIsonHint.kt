package com.johnchourp.learnbyzantinemusic.modes

import android.media.AudioDeviceInfo

/**
 * ClickUp `1amndjnrp3y`: «Πού είμαι» hears the ison when it plays from the phone's own speaker.
 *
 * Measured on a phone (2026-11-23, `v1.18.0`, check of `869f5cnyq`): with the ison on Πα from the
 * speaker and the user silent, the card kept saying «Πα · είσαι μέσα». The microphone is the plain
 * one (`TrainerPitchEngine`, `AudioSource.MIC`, no echo cancellation), so it cannot tell the voice
 * from the drone. The card therefore says «βάλε ακουστικά» while both run from the speaker — and
 * only then (operator decision 2026-11-30): with headphones it would be wrong advice.
 */
object SpeakerIsonHint {

    /**
     * Output types that take media away from the phone's own speaker: headphones of every kind, and
     * the wired outputs a USB-C adapter or a dock may report instead (`TYPE_USB_DEVICE` is common
     * for a USB-C to 3.5 mm adapter on a phone without a jack). Their values are the
     * [AudioDeviceInfo] constants; the newer ones are compile-time ints, so they are safe to list
     * on older Android versions too, where they simply never appear.
     */
    val EXTERNAL_MEDIA_OUTPUTS: Set<Int> = setOf(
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
    )

    /** True when no connected output takes media away from the phone's speaker. */
    fun playsFromPhoneSpeaker(outputTypes: Collection<Int>): Boolean =
        outputTypes.none { it in EXTERNAL_MEDIA_OUTPUTS }

    /** The card shows the hint only while it listens, the ison sounds, and both go through the speaker. */
    fun shows(listening: Boolean, isonOn: Boolean, onPhoneSpeaker: Boolean): Boolean =
        listening && isonOn && onPhoneSpeaker
}
