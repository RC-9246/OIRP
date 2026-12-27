// Original OIRP mark. Run with: swift tools/icon.swift <folder>
import AppKit
import Foundation
let root = URL(fileURLWithPath:CommandLine.arguments[1])
let icons = root.appendingPathComponent("AppIcon.iconset")
try FileManager.default.createDirectory(at:icons,withIntermediateDirectories:true)
func draw(_ size: Int) -> Data {
    let rep=NSBitmapImageRep(bitmapDataPlanes:nil, pixelsWide:size, pixelsHigh:size, bitsPerSample:8,
        samplesPerPixel:4, hasAlpha:true, isPlanar:false, colorSpaceName:.deviceRGB, bytesPerRow:0, bitsPerPixel:0)!
    NSGraphicsContext.saveGraphicsState()
    NSGraphicsContext.current=NSGraphicsContext(bitmapImageRep:rep)
    let ct=NSGraphicsContext.current!.cgContext
    ct.scaleBy(x:CGFloat(size)/1024,y:CGFloat(size)/1024)
    let frame = NSRect(x:84,y:84,width:856,height:856)
    let base = NSBezierPath(roundedRect:frame,xRadius:197,yRadius:197)
    ct.saveGState()
    ct.setShadow(offset:CGSize(width:0,height:-14),blur:25,color:NSColor.black.withAlphaComponent(0.24).cgColor)
    NSColor.black.setFill(); base.fill()
    ct.restoreGState()
    NSGradient(starting:NSColor(srgbRed:0.08,green:0.41,blue:0.38,alpha:1),
               ending:NSColor(srgbRed:0.025,green:0.265,blue:0.26,alpha:1))!.draw(in:base,angle:-70)
    let ring=NSBezierPath()
    ring.appendArc(withCenter:NSPoint(x:512,y:512),radius:242,startAngle:90,endAngle:360)
    ring.lineWidth=128
    NSColor(srgbRed:0.9,green:1,blue:0.969,alpha:1).setStroke();ring.stroke()
    let wedge=NSBezierPath()
    wedge.move(to:NSPoint(x:572,y:572))
    wedge.appendArc(withCenter:NSPoint(x:512,y:512),radius:306,startAngle:11.3,endAngle:78.7)
    wedge.close()
    NSColor(srgbRed:1,green:0.8,blue:0.46,alpha:1).setFill();wedge.fill()
    NSGraphicsContext.restoreGraphicsState()
    return rep.representation(using:.png,properties:[:])!
}
for point in [16,32,128,256,512] {
    for scale in [1,2] {
        let file="icon_\(point)x\(point)"+(scale==2 ? "@2x" : "")+".png"
        try draw(point*scale).write(to:icons.appendingPathComponent(file))
    }
}
var ico=Data([0,0,1,0,1,0,0,0,0,0,1,0,32,0])
let face=draw(256)
var length=UInt32(face.count).littleEndian
withUnsafeBytes(of:&length){ico.append(contentsOf:$0)}
ico.append(contentsOf:[22,0,0,0]);ico.append(face)
try ico.write(to:root.appendingPathComponent("OIRP.ico"))

