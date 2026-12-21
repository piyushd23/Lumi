// Makes Lumi's original 3D-shaded icons: glossy pearl-white visor-bot with dark indigo glass visor,
// glowing lavender-white happy eyes (^ ^) and smile, plus a matching minimal menu bar silhouette.
// swift scripts/icons.swift .   (needs `iconutil`, part of Xcode's tools)
import AppKit

let root = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : ".")
func png(_ size: Int, _ draw: (CGContext) -> Void) -> Data {
  let rep = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: size, pixelsHigh: size, bitsPerSample: 8, samplesPerPixel: 4,
                             hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0)!
  NSGraphicsContext.current = NSGraphicsContext(bitmapImageRep: rep)
  draw(NSGraphicsContext.current!.cgContext)
  NSGraphicsContext.current = nil
  return rep.representation(using: .png, properties: [:])!
}

func appIcon(_ size: Int) -> Data {
  png(size) { c in
    let s = CGFloat(size) / 1024
    let body = CGRect(x: 100 * s, y: 100 * s, width: 824 * s, height: 824 * s)
    let shape = CGPath(roundedRect: body, cornerWidth: 185 * s, cornerHeight: 185 * s, transform: nil)

    // Squircle shadow & sky-slate backdrop
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -12 * s), blur: 28 * s, color: NSColor.black.withAlphaComponent(0.32).cgColor)
    c.addPath(shape); c.setFillColor(NSColor(red: 0.54, green: 0.73, blue: 0.82, alpha: 1).cgColor); c.fillPath()
    c.restoreGState()

    c.saveGState()
    c.addPath(shape); c.clip()

    let bg = CGGradient(colorsSpace: nil, colors: [
      NSColor(red: 0.63, green: 0.80, blue: 0.88, alpha: 1).cgColor,
      NSColor(red: 0.43, green: 0.63, blue: 0.74, alpha: 1).cgColor,
    ] as CFArray, locations: [0, 1])!
    c.drawLinearGradient(bg, start: CGPoint(x: 512 * s, y: body.maxY), end: CGPoint(x: 512 * s, y: body.minY), options: [])

    // 3D-shaded glossy white body peeking at bottom
    let torsoRect = CGRect(x: 326 * s, y: 70 * s, width: 372 * s, height: 280 * s)
    let torsoPath = CGPath(roundedRect: torsoRect, cornerWidth: 180 * s, cornerHeight: 140 * s, transform: nil)
    c.saveGState()
    c.addPath(torsoPath); c.clip()
    let torsoGrad = CGGradient(colorsSpace: nil, colors: [
      NSColor(red: 0.99, green: 0.995, blue: 1.0, alpha: 1).cgColor,
      NSColor(red: 0.82, green: 0.86, blue: 0.92, alpha: 1).cgColor,
    ] as CFArray, locations: [0, 1])!
    c.drawRadialGradient(torsoGrad, startCenter: CGPoint(x: 460 * s, y: 310 * s), startRadius: 10 * s,
                         endCenter: CGPoint(x: 512 * s, y: 200 * s), endRadius: 230 * s, options: [.drawsAfterEndLocation])
    c.restoreGState()

    // 3D-shaded glossy white helmet head
    let headRect = CGRect(x: 222 * s, y: 265 * s, width: 580 * s, height: 560 * s)
    let headPath = CGPath(roundedRect: headRect, cornerWidth: 280 * s, cornerHeight: 270 * s, transform: nil)
    c.saveGState()
    c.setShadow(offset: CGSize(width: 0, height: -18 * s), blur: 32 * s, color: NSColor(red: 0.16, green: 0.25, blue: 0.35, alpha: 0.28).cgColor)
    c.addPath(headPath); c.setFillColor(NSColor.white.cgColor); c.fillPath()
    c.restoreGState()

    c.saveGState()
    c.addPath(headPath); c.clip()
    let headGrad = CGGradient(colorsSpace: nil, colors: [
      NSColor(red: 1.0, green: 1.0, blue: 1.0, alpha: 1).cgColor,
      NSColor(red: 0.92, green: 0.95, blue: 0.99, alpha: 1).cgColor,
      NSColor(red: 0.78, green: 0.83, blue: 0.91, alpha: 1).cgColor,
    ] as CFArray, locations: [0, 0.55, 1])!
    c.drawRadialGradient(headGrad, startCenter: CGPoint(x: 420 * s, y: 740 * s), startRadius: 20 * s,
                         endCenter: CGPoint(x: 512 * s, y: 520 * s), endRadius: 360 * s, options: [.drawsAfterEndLocation])
    c.restoreGState()

    // Dark indigo/violet reflective glass visor
    let visorRect = CGRect(x: 302 * s, y: 365 * s, width: 420 * s, height: 320 * s)
    let visorPath = CGPath(roundedRect: visorRect, cornerWidth: 155 * s, cornerHeight: 155 * s, transform: nil)
    c.saveGState()
    c.setShadow(offset: .zero, blur: 20 * s, color: NSColor(red: 0.55, green: 0.45, blue: 1.0, alpha: 0.55).cgColor)
    c.addPath(visorPath); c.setFillColor(NSColor(red: 0.08, green: 0.06, blue: 0.18, alpha: 1).cgColor); c.fillPath()
    c.restoreGState()

    c.saveGState()
    c.addPath(visorPath); c.clip()
    let visorGrad = CGGradient(colorsSpace: nil, colors: [
      NSColor(red: 0.18, green: 0.13, blue: 0.38, alpha: 1).cgColor,
      NSColor(red: 0.07, green: 0.05, blue: 0.16, alpha: 1).cgColor,
      NSColor(red: 0.22, green: 0.16, blue: 0.52, alpha: 1).cgColor,
    ] as CFArray, locations: [0, 0.5, 1])!
    c.drawLinearGradient(visorGrad, start: CGPoint(x: 512 * s, y: visorRect.maxY), end: CGPoint(x: 512 * s, y: visorRect.minY), options: [])
    // Glossy glass reflection on top-right of visor
    c.setFillColor(NSColor.white.withAlphaComponent(0.16).cgColor)
    c.addEllipse(in: CGRect(x: 410 * s, y: 585 * s, width: 250 * s, height: 85 * s))
    c.fillPath()
    c.restoreGState()

    // Glowing lavender-white visor rim
    c.addPath(visorPath)
    c.setStrokeColor(NSColor(red: 0.78, green: 0.72, blue: 1.0, alpha: 0.9).cgColor)
    c.setLineWidth(8 * s)
    c.strokePath()

    // Happy glowing ^ ^ eyes & tiny smile
    c.saveGState()
    c.setShadow(offset: .zero, blur: 18 * s, color: NSColor(red: 0.72, green: 0.62, blue: 1.0, alpha: 0.95).cgColor)
    c.setStrokeColor(NSColor(red: 0.94, green: 0.91, blue: 1.0, alpha: 1).cgColor)
    c.setLineWidth(20 * s)
    c.setLineCap(.round)
    // Left ^ eye
    c.move(to: CGPoint(x: 385 * s, y: 512 * s))
    c.addQuadCurve(to: CGPoint(x: 455 * s, y: 512 * s), control: CGPoint(x: 420 * s, y: 562 * s))
    // Right ^ eye
    c.move(to: CGPoint(x: 569 * s, y: 512 * s))
    c.addQuadCurve(to: CGPoint(x: 639 * s, y: 512 * s), control: CGPoint(x: 604 * s, y: 562 * s))
    c.strokePath()

    // Tiny glowing smile
    c.setLineWidth(16 * s)
    c.move(to: CGPoint(x: 486 * s, y: 456 * s))
    c.addQuadCurve(to: CGPoint(x: 538 * s, y: 456 * s), control: CGPoint(x: 512 * s, y: 434 * s))
    c.strokePath()
    c.restoreGState()

    c.restoreGState()
  }
}

let set = root.appendingPathComponent("assets/icon/lumi.iconset")
try? FileManager.default.createDirectory(at: set, withIntermediateDirectories: true)
for pt in [16, 32, 128, 256, 512] {
  try! appIcon(pt).write(to: set.appendingPathComponent("icon_\(pt)x\(pt).png"))
  try! appIcon(pt * 2).write(to: set.appendingPathComponent("icon_\(pt)x\(pt)@2x.png"))
}
try! appIcon(1024).write(to: root.appendingPathComponent("assets/icon/lumi.png"))

// Menu bar: round helmet silhouette with visor cut out and happy ^ ^ eyes inside.
func tray(_ size: Int) -> Data {
  png(size) { c in
    let u = CGFloat(size) / 18
    c.setFillColor(NSColor.black.cgColor)
    c.addEllipse(in: CGRect(x: 2.2 * u, y: 2.2 * u, width: 13.6 * u, height: 13.6 * u))
    c.fillPath()
    c.setBlendMode(.clear)
    c.addPath(CGPath(roundedRect: CGRect(x: 4.3 * u, y: 5.2 * u, width: 9.4 * u, height: 7.4 * u), cornerWidth: 3.4 * u, cornerHeight: 3.4 * u, transform: nil))
    c.fillPath()
    c.setBlendMode(.normal)
    c.setStrokeColor(NSColor.black.cgColor)
    c.setLineWidth(1.3 * u)
    c.setLineCap(.round)
    c.move(to: CGPoint(x: 5.7 * u, y: 8.6 * u))
    c.addQuadCurve(to: CGPoint(x: 7.7 * u, y: 8.6 * u), control: CGPoint(x: 6.7 * u, y: 10.2 * u))
    c.move(to: CGPoint(x: 10.3 * u, y: 8.6 * u))
    c.addQuadCurve(to: CGPoint(x: 12.3 * u, y: 8.6 * u), control: CGPoint(x: 11.3 * u, y: 10.2 * u))
    c.strokePath()
  }
}
try! tray(18).write(to: root.appendingPathComponent("electron/trayTemplate.png"))
try! tray(36).write(to: root.appendingPathComponent("electron/trayTemplate@2x.png"))
