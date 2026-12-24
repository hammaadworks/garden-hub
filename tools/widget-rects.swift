// Prints the desktop widgets' rectangles (macOS draws them in Notification Centre) relative to each of
// Plash's desktop windows (one per display), as JSON: {"screens":[{"w":..,"h":..,"rects":[{x,y,w,h}]}]}.
// The page picks the screen whose size matches its own. Read-only.
import CoreGraphics
import Foundation
let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly], kCGNullWindowID) as? [[String: Any]] ?? []
func rect(_ w: [String: Any]) -> CGRect {
  let b = w[kCGWindowBounds as String] as? [String: CGFloat] ?? [:]
  return CGRect(x: b["X"] ?? 0, y: b["Y"] ?? 0, width: b["Width"] ?? 0, height: b["Height"] ?? 0)
}
let screens = list.filter { ($0[kCGWindowOwnerName as String] as? String) == "Plash" && rect($0).width > 600 }.map(rect)
let widgets = list.filter { ($0[kCGWindowOwnerName as String] as? String) == "Notification Centre"
  && ($0[kCGWindowLayer as String] as? Int) == -2147483601 && rect($0).width >= 100 && rect($0).width <= 800 }.map(rect) // not the edit overlay
var out: [[String: Any]] = []
for sc in screens {
  let rs = widgets.filter { $0.intersects(sc) }.map { ["x": Int($0.minX - sc.minX), "y": Int($0.minY - sc.minY), "w": Int($0.width), "h": Int($0.height)] }
  out.append(["w": Int(sc.width), "h": Int(sc.height), "rects": rs])
}
print(String(data: try! JSONSerialization.data(withJSONObject: ["screens": out]), encoding: .utf8)!)
