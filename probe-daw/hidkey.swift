// hidkey: posts real HID-level keyboard/mouse events (like a physical keyboard) for the teacher side.
// Tokens: p:<keycode>[:mods][:holdms]  d:<keycode>[:mods]  u:<keycode>[:mods]  w:<ms>  c:<x>:<y> (left click, global points)
//  m:<x>:<y> (move only)  s:<x1>:<y1>:<x2>:<y2>:<n>:<ms> (n moves evenly from 1 to 2 within ms)
// mods: any of cmd,shift,alt,ctrl joined by '+'
import Foundation;import CoreGraphics
let src=CGEventSource(stateID:.hidSystemState)
let modKey:[String:(CGKeyCode,CGEventFlags)]=["cmd":(55,.maskCommand),"shift":(56,.maskShift),"alt":(58,.maskAlternate),"ctrl":(59,.maskControl)]
func flags(_ m:String)->(CGEventFlags,[String]){var f=CGEventFlags();let l=m.split(separator:"+").map(String.init).filter{modKey[$0] != nil};for x in l{f.insert(modKey[x]!.1)};return(f,l)}
func post(_ c:CGKeyCode,_ down:Bool,_ f:CGEventFlags){let e=CGEvent(keyboardEventSource:src,virtualKey:c,keyDown:down)!;e.flags=f;e.post(tap:.cghidEventTap)}
func mods(_ l:[String],_ down:Bool){var f=CGEventFlags();for x in (down ? l : l.reversed()){let (k,m)=modKey[x]!;if down{f.insert(m)};post(k,down,down ? f : CGEventFlags());usleep(25000)}}
for t in CommandLine.arguments.dropFirst(){let p=t.split(separator:":",omittingEmptySubsequences:false).map(String.init)
 switch p[0]{
 case "w":usleep(UInt32((Int(p[1]) ?? 0)*1000))
 case "c":let pt=CGPoint(x:Double(p[1])!,y:Double(p[2])!)
  CGEvent(mouseEventSource:src,mouseType:.mouseMoved,mouseCursorPosition:pt,mouseButton:.left)!.post(tap:.cghidEventTap);usleep(80000)
  CGEvent(mouseEventSource:src,mouseType:.leftMouseDown,mouseCursorPosition:pt,mouseButton:.left)!.post(tap:.cghidEventTap);usleep(70000)
  CGEvent(mouseEventSource:src,mouseType:.leftMouseUp,mouseCursorPosition:pt,mouseButton:.left)!.post(tap:.cghidEventTap);usleep(50000)
 case "m":CGEvent(mouseEventSource:src,mouseType:.mouseMoved,mouseCursorPosition:CGPoint(x:Double(p[1])!,y:Double(p[2])!),mouseButton:.left)!.post(tap:.cghidEventTap)
 case "s":let x1=Double(p[1])!,y1=Double(p[2])!,x2=Double(p[3])!,y2=Double(p[4])!,n=max(1,Int(p[5])!),ms=Double(p[6])!
  let t0=Date();for i in 0..<n{let a=Double(i)/Double(max(1,n-1))
   CGEvent(mouseEventSource:src,mouseType:.mouseMoved,mouseCursorPosition:CGPoint(x:x1+(x2-x1)*a,y:y1+(y2-y1)*a),mouseButton:.left)!.post(tap:.cghidEventTap)
   let due=ms*Double(i+1)/Double(n)/1000-Date().timeIntervalSince(t0);if due>0{usleep(UInt32(due*1e6))}}
 case "p","d","u":let k=CGKeyCode(Int(p[1])!);let (f,l)=flags(p.count>2 ? p[2] : "");let hold=p.count>3 ? (Int(p[3]) ?? 60) : 60
  if p[0] != "u"{mods(l,true);post(k,true,f)}
  if p[0]=="p"{usleep(UInt32(hold*1000))}
  if p[0] != "d"{post(k,false,f);mods(l,false)}
  usleep(30000)
 default:FileHandle.standardError.write("bad token \(t)\n".data(using:.utf8)!)
 }}
