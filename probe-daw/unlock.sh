#!/bin/bash
# unlock.sh: the student unlocks the screen with the password in $UNLOCK_PW (proven sequence, lock-probe 18.12.2026):
# wake without a key press, clear the field, System Events keystroke, Return.
caffeinate -u -t 2 & python3 -c "import Quartz;Quartz.CGEventPost(Quartz.kCGHIDEventTap,Quartz.CGEventCreateMouseEvent(None,Quartz.kCGEventMouseMoved,(400,400),0))" 2>/dev/null
sleep 2.5
osascript -e 'tell application "System Events"' -e 'repeat 40 times' -e 'key code 51' -e 'end repeat' -e 'delay 0.3' -e 'keystroke (system attribute "UNLOCK_PW")' -e 'delay 0.3' -e 'key code 36' -e 'end tell'
