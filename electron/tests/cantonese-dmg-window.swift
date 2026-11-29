import AppKit
import CoreGraphics

let windows = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID)
    as? [[String: Any]] ?? []
for window in windows where window[kCGWindowOwnerName as String] as? String == "Finder" &&
    window[kCGWindowLayer as String] as? Int == 0 {
    guard let bounds = window[kCGWindowBounds as String] as? [String: Any],
          let frame = CGRect(dictionaryRepresentation: bounds as CFDictionary),
          frame.width == 760, frame.height == 480,
          let id = window[kCGWindowNumber as String] as? Int
    else { continue }
    let command = Process()
    command.executableURL = URL(fileURLWithPath: "/usr/sbin/screencapture")
    command.arguments = ["-x", "-o", "-l", String(id), CommandLine.arguments[1]]
    try command.run()
    command.waitUntilExit()
    print("Finder window \(id), bounds \(frame), screenshot exit \(command.terminationStatus)")
    exit(command.terminationStatus)
}
fputs("No visible Finder installer window\n", stderr)
exit(1)
