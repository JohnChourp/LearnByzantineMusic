import Foundation

/// The keys that turn a page of the lectern's reader (ClickUp 1amndjntq9e, PR 4), the iPhone's `LecternKeys.kt`. A
/// Bluetooth page-turner pedal is a keyboard: depending on its mode it sends the arrows, Page Up/Down or the space bar.
/// An iPhone gives its volume keys to no app.
enum LecternKeys {
    /// 1 for the next page, -1 for the one before, nil for a key that is not the reader's. `usage` is the key's number
    /// on every USB or Bluetooth keyboard (`UIKeyboardHIDUsage`).
    static func turn(usage: Int, shift: Bool) -> Int? {
        switch usage {
        case 0x4E, 0x4F, 0x51: return 1 // Page Down, →, ↓
        case 0x4B, 0x50, 0x52: return -1 // Page Up, ←, ↑
        case 0x2C: return shift ? -1 : 1 // Space
        default: return nil
        }
    }
}
