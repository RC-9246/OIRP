// OIRP lettermark masters are original closed shapes. No installed fonts required.
// Run from the repository root. swift tools/icon.swift OUTPUT_DIRECTORY
import AppKit
import Foundation

guard CommandLine.arguments.count == 2 else {
    fatalError("Expected an output directory.")
}
let output = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
let icons = output.appendingPathComponent("AppIcon.iconset")
let fm = FileManager.default
try fm.createDirectory(at: icons, withIntermediateDirectories: true)

func render(_ n: Int) throws -> Data {
    let small = n < 48
    let src = URL(fileURLWithPath: small ? "macAssets/Compact.svg" : "macAssets/Lettermark.svg")
    guard let vector = NSImage(data: try Data(contentsOf: src)),
          let rep = NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:n, pixelsHigh:n,
                bitsPerSample:8, samplesPerPixel:4, hasAlpha:true, isPlanar:false,
                colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0),
          let cc = NSGraphicsContext(bitmapImageRep:rep) else {
        throw CocoaError(.fileReadCorruptFile)
    }
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current = cc
    cc.imageInterpolation = .high
    let rect = NSRect(x:0, y:0, width:n, height:n)
    cc.cgContext.clear(rect)
    vector.draw(in:rect, from:.zero, operation:.copy, fraction:1)
    NSGraphicsContext.restoreGraphicsState()
    guard let bytes = rep.representation(using:.png, properties:[:]) else {
        throw CocoaError(.fileWriteUnknown)
    }
    return bytes
}

func le16(_ n:Int) -> [UInt8] { [UInt8(n & 255), UInt8((n >> 8) & 255)] }
func le32(_ n:Int) -> [UInt8] { le16(n) + le16(n >> 16) }
let windows = [16,20,24,32,40,48,64,96,128,256]
let macPoints = [16,32,128,256,512]
let resolutions = Set(windows + macPoints + macPoints.map { $0*2 })
var png = [Int:Data]()
for n in resolutions.sorted() { png[n] = try render(n) }
for point in macPoints {
    for scale in [1,2] {
        let name = "icon_\(point)x\(point)" + (scale == 2 ? "@2x" : "") + ".png"
        try png[point*scale]!.write(to:icons.appendingPathComponent(name))
    }
}

var ico = Data([0,0,1,0] + le16(windows.count))
var offset = 6 + 16*windows.count
for n in windows {
    let code = UInt8(n % 256)
    let bytes = png[n]!.count
    ico.append(contentsOf:[code,code,0,0,1,0,32,0])
    ico.append(contentsOf:le32(bytes))
    ico.append(contentsOf:le32(offset))
    offset += bytes
}
for n in windows { ico.append(png[n]!) }
try ico.write(to:output.appendingPathComponent("OIRP.ico"))
try png[512]!.write(to:output.appendingPathComponent("icon.png"))
let convert = Process()
convert.executableURL = URL(fileURLWithPath:"/usr/bin/iconutil")
convert.arguments = ["-c","icns",icons.path,"-o",output.appendingPathComponent("AppIcon.icns").path]
try convert.run()
convert.waitUntilExit()
if convert.terminationStatus != 0 { throw CocoaError(.fileWriteUnknown) }
