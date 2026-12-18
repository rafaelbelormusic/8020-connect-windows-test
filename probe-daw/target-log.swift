// Full-screen window that logs the input macOS really delivers, each line with a unix timestamp.
// Every mouseDown and keyDown flips the background colour (the teacher measures the round trip from it).
// SIGUSR1 toggles a moving block in the lower right corner (keeps the screen video busy for frame-rate stats).
import AppKit
let path=CommandLine.arguments[1]
FileManager.default.createFile(atPath:path,contents:nil)
let out=FileHandle(forWritingAtPath:path)!
func w(_ s:String){out.seekToEndOfFile();out.write((String(format:"%.3f ",Date().timeIntervalSince1970)+s+"\n").data(using:.utf8)!)}
let colours:[NSColor]=[.systemTeal,NSColor(red:0.9,green:0.1,blue:0.1,alpha:1),NSColor(red:0.1,green:0.2,blue:0.95,alpha:1),NSColor(red:0.1,green:0.8,blue:0.1,alpha:1),NSColor(red:0.95,green:0.9,blue:0.1,alpha:1)]
var ci=0
class V:NSView{
 override var acceptsFirstResponder:Bool{true}
 override func acceptsFirstMouse(for e:NSEvent?)->Bool{true}
 func p(_ e:NSEvent)->String{let q=NSEvent.mouseLocation;return "\(Int(q.x)) \(Int(NSScreen.screens[0].frame.height-q.y))"}
 func flip(){ci=(ci+1)%colours.count;window?.backgroundColor=colours[ci];window?.contentView?.needsDisplay=true;window?.display();CATransaction.flush();w("colour \(ci)")}
 override func mouseDown(with e:NSEvent){w("down Left \(p(e)) clicks=\(e.clickCount)");flip()}
 override func mouseUp(with e:NSEvent){w("up Left \(p(e))")}
 override func mouseMoved(with e:NSEvent){w("move \(p(e))")}
 override func mouseDragged(with e:NSEvent){w("drag \(p(e))")}
 override func rightMouseDown(with e:NSEvent){w("down Right \(p(e)) clicks=\(e.clickCount)")}
 override func rightMouseUp(with e:NSEvent){w("up Right \(p(e))")}
 override func scrollWheel(with e:NSEvent){w("wheel \(Int(e.scrollingDeltaX)) \(Int(e.scrollingDeltaY))")}
 override func keyDown(with e:NSEvent){w("keydown \(e.keyCode) chars=\(e.charactersIgnoringModifiers ?? "") mods=\(e.modifierFlags.rawValue & 0xffff0000)");flip()}
 override func keyUp(with e:NSEvent){w("keyup \(e.keyCode)")}
 override func flagsChanged(with e:NSEvent){w("flags \(e.modifierFlags.rawValue & 0xffff0000)")}
 override func performKeyEquivalent(with e:NSEvent)->Bool{w("keyequiv \(e.keyCode) chars=\(e.charactersIgnoringModifiers ?? "") mods=\(e.modifierFlags.rawValue & 0xffff0000)");return false}
}
class KeyWindow:NSWindow{override var canBecomeKey:Bool{true};override var canBecomeMain:Bool{true}}
let app=NSApplication.shared;app.setActivationPolicy(.regular)
let f=NSScreen.screens[0].frame
let win=KeyWindow(contentRect:f,styleMask:[.borderless],backing:.buffered,defer:false)
win.level = .floating;win.backgroundColor = colours[0];win.acceptsMouseMovedEvents=true
let v=V(frame:f);win.contentView=v;win.makeKeyAndOrderFront(nil);win.makeFirstResponder(v)
let tracking=NSTrackingArea(rect:f,options:[.mouseMoved,.activeAlways,.inVisibleRect],owner:v,userInfo:nil);v.addTrackingArea(tracking)
let block=NSView(frame:NSRect(x:f.width*0.8,y:f.height*0.05,width:f.width*0.08,height:f.height*0.08));block.wantsLayer=true;block.layer?.backgroundColor=NSColor.black.cgColor;block.isHidden=true;v.addSubview(block)
var animate=false,tick=0
signal(SIGUSR1,SIG_IGN);let sig=DispatchSource.makeSignalSource(signal:SIGUSR1,queue:.main);sig.setEventHandler{animate.toggle();block.isHidden = !animate;w("animate \(animate)")};sig.resume()
Timer.scheduledTimer(withTimeInterval:1.0/30,repeats:true){_ in if !animate{return};tick+=1;let x=f.width*(0.76+0.12*Double(tick%60)/60);block.frame.origin=NSPoint(x:x,y:f.height*0.05);block.layer?.backgroundColor=(tick%2==0 ? NSColor.black : NSColor.white).cgColor}
app.activate(ignoringOtherApps:true)
w("ready \(Int(f.width)) \(Int(f.height))")
app.run()
