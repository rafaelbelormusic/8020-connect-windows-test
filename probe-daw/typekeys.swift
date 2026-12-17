// typekeys <text> [return]: posts real keyboard events at the HID level (works where System Events does not)
import Foundation;import CoreGraphics
let a=CommandLine.arguments;let src=CGEventSource(stateID:.hidSystemState)
func key(_ c:CGKeyCode,_ down:Bool){let e=CGEvent(keyboardEventSource:src,virtualKey:c,keyDown:down)!;e.post(tap:.cghidEventTap)}
func typ(_ s:String){for u in s.utf16{let d=CGEvent(keyboardEventSource:src,virtualKey:0,keyDown:true)!;var ch=[u];d.keyboardSetUnicodeString(stringLength:1,unicodeString:&ch);d.post(tap:.cghidEventTap);let up=CGEvent(keyboardEventSource:src,virtualKey:0,keyDown:false)!;up.keyboardSetUnicodeString(stringLength:1,unicodeString:&ch);up.post(tap:.cghidEventTap);usleep(60000)}}
if a.count>1 && a[1]=="--wake"{let m=CGEvent(mouseEventSource:src,mouseType:.mouseMoved,mouseCursorPosition:CGPoint(x:300,y:300),mouseButton:.left)!;m.post(tap:.cghidEventTap);key(49,true);key(49,false);exit(0)}
if a.count>1{typ(a[1])};if a.count>2{usleep(200000);key(36,true);key(36,false)}
