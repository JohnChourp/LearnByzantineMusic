package com.johnchourp.learnbyzantinemusic.app.recorder

/** The phase of the recording, as the native `RecordingStateUi`; the plugin sends its name to TypeScript. */
enum class RecordingStateUi {
    IDLE,
    RECORDING,
    PAUSED,
    SAVING,
    ERROR,
}
