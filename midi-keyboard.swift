// Virtual MIDI keyboard for the connect-clavier run: a CoreMIDI virtual source "QA Keyboard" that every app
// (Chrome, Connect's Chromium) sees as a MIDI input. No IAC/GUI needed. Plays C4 E4 G4 (note-on 0x90 vel 100,
// note-off 0x80) in a loop until killed, so a page that opens the port late still receives notes.
import CoreMIDI
import Foundation
setvbuf(stdout, nil, _IOLBF, 0)
var client = MIDIClientRef(), src = MIDIEndpointRef()
var st = MIDIClientCreate("QA Keyboard" as CFString, nil, nil, &client)
guard st == noErr else { print("MIDI client error \(st)"); exit(2) }
st = MIDISourceCreate(client, "QA Keyboard" as CFString, &src)
guard st == noErr else { print("MIDI source error \(st)"); exit(3) }
print("MIDI ready sources=\(MIDIGetNumberOfSources()) name=QA Keyboard")
func send(_ b: [UInt8]) {
  var list = MIDIPacketList(); let p = MIDIPacketListInit(&list)
  _ = MIDIPacketListAdd(&list, MemoryLayout<MIDIPacketList>.size, p, 0, b.count, b)
  MIDIReceived(src, &list)
}
var round = 0
while true {
  for n: UInt8 in [60, 64, 67] {
    send([0x90, n, 100]); usleep(150_000)
    send([0x80, n, 0]); usleep(150_000)
  }
  round += 1
  if round % 20 == 1 { print("MIDI round \(round) sent") }
  usleep(400_000)
}
