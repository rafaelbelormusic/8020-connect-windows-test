# lan.py [--click]: finds the macOS local-network question („Allow “hosted-compute-…” to find devices on local
# networks?“, ~260x247 pt, centred) among the on-screen windows and, with --click, presses „Don't Allow“
# with a real mouse click (fallback when System Events cannot reach the alert).
import sys,time,Quartz
ws=Quartz.CGWindowListCopyWindowInfo(Quartz.kCGWindowListOptionOnScreenOnly,Quartz.kCGNullWindowID) or []
sw=Quartz.CGDisplayBounds(Quartz.CGMainDisplayID()).size.width
skip={'8020 Connect','Dock','Window Server','target-log','REAPER','Google Chrome','Control Center','SystemUIServer','Spotlight','TextInputMenuAgent','Wallpaper'}
hit=None
for w in ws:
    b=w.get('kCGWindowBounds',{});o=w.get('kCGWindowOwnerName','');x,y,W,H=b.get('X',0),b.get('Y',0),b.get('Width',0),b.get('Height',0)
    if o in skip or w.get('kCGWindowLayer',0)<=0: continue
    if 230<=W<=320 and 200<=H<=300 and abs(x+W/2-sw/2)<40: hit=(o,x,y,W,H)
if hit:
    o,x,y,W,H=hit;pt=(x+W*0.273,y+H*0.879);print('alert %s at %d,%d %dx%d'%(o,x,y,W,H))
    if '--click' in sys.argv:
        for t in (Quartz.kCGEventMouseMoved,Quartz.kCGEventLeftMouseDown,Quartz.kCGEventLeftMouseUp):
            Quartz.CGEventPost(Quartz.kCGHIDEventTap,Quartz.CGEventCreateMouseEvent(None,t,pt,0));time.sleep(0.08)
        print('clicked Don\'t Allow at %d,%d'%pt)
