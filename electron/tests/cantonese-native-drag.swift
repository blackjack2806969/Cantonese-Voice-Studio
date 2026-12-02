import AppKit
import CoreGraphics

final class DropTarget: NSView {
    let destination: URL

    init(destination: URL) {
        self.destination = destination
        super.init(frame: .zero)
        registerForDraggedTypes([.fileURL])
    }

    required init?(coder: NSCoder) { fatalError() }

    override func draggingEntered(_ sender: NSDraggingInfo) -> NSDragOperation {
        return .copy
    }

    override func draggingUpdated(_ sender: NSDraggingInfo) -> NSDragOperation { .copy }

    override func performDragOperation(_ sender: NSDraggingInfo) -> Bool {
        guard let urls = sender.draggingPasteboard.readObjects(
            forClasses: [NSURL.self], options: [.urlReadingFileURLsOnly: true]
        ) as? [URL], let file = urls.first, urls.count == 1, file.isFileURL else { return false }
        do {
            try file.path.write(to: destination.appendingPathComponent("received"), atomically: true, encoding: .utf8)
            return true
        } catch {
            return false
        }
    }
}

let args = CommandLine.arguments
if args[1] == "send" {
    let values = args.dropFirst(2).map { CGFloat(Double($0)!) }
    let start = CGPoint(x: values[0], y: values[1])
    let end = CGPoint(x: values[2], y: values[3])
    let source = CGEventSource(stateID: .hidSystemState)
    func post(_ type: CGEventType, _ point: CGPoint) {
        CGEvent(mouseEventSource: source, mouseType: type, mouseCursorPosition: point, mouseButton: .left)?
            .post(tap: .cghidEventTap)
    }
    post(.mouseMoved, start)
    usleep(150_000)
    post(.leftMouseDown, start)
    usleep(120_000)
    let offset = end.x < start.x ? -10.0 : 10.0
    post(.leftMouseDragged, CGPoint(x: start.x + offset, y: start.y))
    usleep(550_000)
    for step in 1...30 {
        let fraction = CGFloat(step) / 30
        post(.leftMouseDragged, CGPoint(
            x: start.x + fraction * (end.x - start.x),
            y: start.y + fraction * (end.y - start.y)
        ))
        usleep(30_000)
    }
    usleep(850_000)
    post(.leftMouseUp, end)
} else {
    let app = NSApplication.shared
    app.setActivationPolicy(.accessory)
    let destination = URL(fileURLWithPath: args[2], isDirectory: true)
    let screen = NSScreen.screens[0]
    let area = screen.visibleFrame
    let sourceX = CGFloat(Double(args[3])!)
    let left = sourceX < area.midX ? area.maxX - 166 : area.minX + 16
    let rect = NSRect(x: left, y: area.minY + 16, width: 150, height: 100)
    let window = NSWindow(contentRect: rect, styleMask: [.titled], backing: .buffered, defer: false)
    window.title = "Native WAV drop test"
    window.level = .statusBar
    window.contentView = DropTarget(destination: destination)
    window.orderFrontRegardless()
    try "\(rect.midX) \(screen.frame.maxY - rect.midY)".write(
        to: destination.appendingPathComponent("ready"), atomically: true, encoding: .utf8
    )
    app.run()
}
