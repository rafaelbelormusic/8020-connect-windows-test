import Quartz,sys
d=Quartz.CGSessionCopyCurrentDictionary() or {}
print('locked=%s onConsole=%s'%(d.get('CGSSessionScreenIsLocked',0),d.get('kCGSSessionOnConsoleKey')))
