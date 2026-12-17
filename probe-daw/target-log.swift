// Full-screen window that logs the input macOS really delivers, each line with a unix timestamp.
import AppKit
let path=CommandLine.arguments[1]
FileManager.default.createFile(atPath:path,contents:nil)
let out=FileHandle(forWritingAtPath:path)!
func w(_ s:String){out.seekToEndOfFile();out.write((String(format:"%.3f ",Date().timeIntervalSince1970)+s+"\n").data(using:.utf8)!)}
class V:NSView{
 override var acceptsFirstResponder:Bool{true}
 func p(_ e:NSEvent)->String{let q=NSEvent.mouseLocation;return "\(Int(q.x)) \(Int(NSScreen.screens[0].frame.height-q.y))"}
 override func mouseDown(with e:NSEvent){w("down Left \(p(e)) clicks=\(e.clickCount)")}
 override func mouseUp(with e:NSEvent){w("up Left \(p(e))")}
 override func rightMouseDown(with e:NSEvent){w("down Right \(p(e)) clicks=\(e.clickCount)")}
 override func rightMouseUp(with e:NSEvent){w("up Right \(p(e))")}
 override func scrollWheel(with e:NSEvent){w("wheel \(Int(e.scrollingDeltaX)) \(Int(e.scrollingDeltaY))")}
 override func keyDown(with e:NSEvent){w("keydown \(e.keyCode) chars=\(e.charactersIgnoringModifiers ?? "") mods=\(e.modifierFlags.rawValue & 0xffff0000)")}
 override func keyUp(with e:NSEvent){w("keyup \(e.keyCode)")}
 override func flagsChanged(with e:NSEvent){w("flags \(e.modifierFlags.rawValue & 0xffff0000)")}
 override func performKeyEquivalent(with e:NSEvent)->Bool{w("keyequiv \(e.keyCode) chars=\(e.charactersIgnoringModifiers ?? "") mods=\(e.modifierFlags.rawValue & 0xffff0000)");return false}
}
class KeyWindow:NSWindow{override var canBecomeKey:Bool{true};override var canBecomeMain:Bool{true}}
let app=NSApplication.shared;app.setActivationPolicy(.regular)
let f=NSScreen.screens[0].frame
let win=KeyWindow(contentRect:f,styleMask:[.borderless],backing:.buffered,defer:false)
win.level = .floating;win.backgroundColor = .systemTeal;let v=V(frame:f);win.contentView=v;win.makeKeyAndOrderFront(nil);win.makeFirstResponder(v)
app.activate(ignoringOtherApps:true)
w("ready \(Int(f.width)) \(Int(f.height))")
app.run()
