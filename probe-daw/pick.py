# pick.py <owner>: a point (fractions of the screen) where the window of <owner> is visible on top, so the teacher
# can click the app back to the front when another window (e.g. the student's own Connect window) covers it.
import sys,json,Quartz
owner=sys.argv[1]
ws=[w for w in (Quartz.CGWindowListCopyWindowInfo(Quartz.kCGWindowListOptionOnScreenOnly|Quartz.kCGWindowListExcludeDesktopElements,Quartz.kCGNullWindowID) or []) if w.get('kCGWindowLayer',0)==0 and w.get('kCGWindowAlpha',1)>0]
B=Quartz.CGDisplayBounds(Quartz.CGMainDisplayID());W,H=B.size.width,B.size.height
def top(x,y):
    for w in ws:
        b=w.get('kCGWindowBounds',{})
        if b.get('X',0)<=x<b.get('X',0)+b.get('Width',0) and b.get('Y',0)<=y<b.get('Y',0)+b.get('Height',0): return w.get('kCGWindowOwnerName','')
    return ''
for fy in (0.5,0.35,0.65,0.8,0.2,0.9):
    for fx in (0.5,0.3,0.7,0.15,0.85,0.05,0.95):
        if top(fx*W,fy*H)==owner: print(json.dumps([fx,fy]));sys.exit(0)
print('null')
