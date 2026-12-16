// Full-screen window for the live remote-control rehearsal: logs every input macOS delivers
// and shows the last lines big on screen, so the teacher sees at once what arrived.
import AppKit
let path=CommandLine.arguments[1]
FileManager.default.createFile(atPath:path,contents:nil)
let out=FileHandle(forWritingAtPath:path)!
let names:[UInt16:String]=[53:"Escape",122:"F1",120:"F2",99:"F3",118:"F4",96:"F5",97:"F6",98:"F7",100:"F8",101:"F9",109:"F10",103:"F11",111:"F12",36:"Enter",48:"Tab",49:"Leertaste",51:"Löschen",123:"Pfeil links",124:"Pfeil rechts",125:"Pfeil runter",126:"Pfeil hoch"]
var lines:[String]=[]
let label=NSTextField(labelWithString:"")
func t()->String{let f=DateFormatter();f.dateFormat="HH:mm:ss";f.timeZone=TimeZone(identifier:"Europe/Berlin");return f.string(from:Date())}
func show(_ s:String){lines.append(t()+"  "+s);if lines.count>16{lines.removeFirst()};label.stringValue="Cloud-Mac · Probe Fernsteuerung – hier erscheint jede Eingabe\n\n"+lines.joined(separator:"\n")}
func w(_ s:String,_ pretty:String?=nil){out.seekToEndOfFile();out.write((t()+" "+s+"\n").data(using:.utf8)!);if let p=pretty{show(p)}}
func mods(_ f:NSEvent.ModifierFlags)->String{var m:[String]=[];if f.contains(.command){m.append("Cmd")};if f.contains(.control){m.append("Ctrl")};if f.contains(.option){m.append("Alt")};if f.contains(.shift){m.append("Shift")};return m.joined(separator:"+")}
class V:NSView{
 override var acceptsFirstResponder:Bool{true}
 func p()->String{let q=NSEvent.mouseLocation;return "\(Int(q.x)) \(Int(NSScreen.screens[0].frame.height-q.y))"}
 override func mouseDown(with e:NSEvent){w("down Left \(p()) clicks=\(e.clickCount)",e.clickCount>1 ? "Doppelklick":"Klick links")}
 override func mouseUp(with e:NSEvent){w("up Left \(p())")}
 override func rightMouseDown(with e:NSEvent){w("down Right \(p()) clicks=\(e.clickCount)","Klick rechts")}
 override func rightMouseUp(with e:NSEvent){w("up Right \(p())")}
 override func mouseDragged(with e:NSEvent){w("drag \(p())")}
 override func scrollWheel(with e:NSEvent){w("wheel \(Int(e.scrollingDeltaX)) \(Int(e.scrollingDeltaY))")}
 override func performKeyEquivalent(with e:NSEvent)->Bool{if e.type == .keyDown{keyDown(with:e);return true};return false}
 override func keyDown(with e:NSEvent){let m=mods(e.modifierFlags);let n=names[e.keyCode] ?? (e.charactersIgnoringModifiers ?? "?").uppercased();w("keydown \(e.keyCode) chars=\(e.characters ?? "") mods=\(e.modifierFlags.rawValue & 0xffff0000)","Taste "+(m.isEmpty ? "" : m+"+")+n)}
 override func keyUp(with e:NSEvent){w("keyup \(e.keyCode)")}
 override func flagsChanged(with e:NSEvent){w("flags \(e.modifierFlags.rawValue & 0xffff0000)")}
}
class KeyWindow:NSWindow{override var canBecomeKey:Bool{true};override var canBecomeMain:Bool{true}}
let app=NSApplication.shared;app.setActivationPolicy(.regular)
let f=NSScreen.screens[0].frame
let win=KeyWindow(contentRect:f,styleMask:[.borderless],backing:.buffered,defer:false)
win.backgroundColor = NSColor(calibratedRed:0.08,green:0.1,blue:0.16,alpha:1)
win.level = .floating;let v=V(frame:f);win.contentView=v
label.font=NSFont.monospacedSystemFont(ofSize:26,weight:.medium);label.textColor = .white;label.maximumNumberOfLines=0
label.frame=NSRect(x:60,y:60,width:f.width-120,height:f.height-120);label.alignment = .left;v.addSubview(label)
win.makeKeyAndOrderFront(nil);win.makeFirstResponder(v)
app.activate(ignoringOtherApps:true)
w("ready \(Int(f.width)) \(Int(f.height))","bereit – warte auf Eingaben")
// a status file next to the log adds lines from the guest script (control on/off, tests)
let note=path+".note";FileManager.default.createFile(atPath:note,contents:nil);var seen=0
Timer.scheduledTimer(withTimeInterval:0.5,repeats:true){_ in if let d=FileManager.default.contents(atPath:note),let s=String(data:d,encoding:.utf8){let l=s.split(separator:"\n");if l.count>seen{for x in l[seen...]{show("» "+x)};seen=l.count}};if !NSApp.isActive{NSApp.activate(ignoringOtherApps:true);win.makeKeyAndOrderFront(nil);win.makeFirstResponder(v)}}
app.run()
