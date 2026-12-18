#!/bin/bash
# rec.sh start|stop <dir> <name>: screen video of the whole run outside the node process.
# ffmpeg (avfoundation, 5 fps, H.264) in Matroska segments, so a killed job or a screen lock still leaves playable
# parts; a new segment starts whenever ffmpeg ends (lock/unlock). Without working ffmpeg: screencapture JPGs at >= 2 fps.
# stop joins everything into <dir>/<name>.mp4 (H.264, faststart).
set -u
cmd=$1; dir=$2; name=$3; ctl="$dir/.rec-$name"; mkdir -p "$ctl"
seg(){ ls "$ctl"/seg-*.mkv 2>/dev/null; }
case $cmd in
start)
  rm -f "$ctl/stop"; date +%s > "$ctl/t0"
  if command -v ffmpeg >/dev/null; then
    ( k=0; while [ ! -f "$ctl/stop" ]; do k=$((k+1))
        ffmpeg -nostdin -hide_banner -loglevel warning -f avfoundation -capture_cursor 1 -capture_mouse_clicks 1 -framerate 10 -i "Capture screen 0:none" \
          -vf "fps=5,scale='min(1280,iw)':-2" -c:v libx264 -preset ultrafast -tune zerolatency -crf 30 -pix_fmt yuv420p -g 10 \
          -f matroska "$ctl/seg-$(printf %03d $k).mkv" >>"$ctl/ffmpeg.log" 2>&1 &
        echo $! > "$ctl/ffpid"; wait $!; echo "$(date +%T) segment $k ended" >> "$ctl/ffmpeg.log"; sleep 2
      done ) </dev/null >/dev/null 2>&1 &
    echo $! > "$ctl/loop"; sleep 15
    S=$(seg | head -1)
    if [ -n "$S" ] && [ "$(stat -f %z "$S")" -gt 2000 ]; then echo "video $name: ffmpeg recording ($S)"; exit 0; fi
    echo "::warning::video $name: ffmpeg screen capture did not start: $(tail -4 "$ctl/ffmpeg.log" | tr '\n' ' ')"
    touch "$ctl/stop"; kill "$(cat "$ctl/ffpid")" "$(cat "$ctl/loop")" 2>/dev/null; rm -f "$ctl"/seg-*.mkv; rm -f "$ctl/stop"
  fi
  mkdir -p "$ctl/jpg"
  ( i=0; while [ ! -f "$ctl/stop" ]; do i=$((i+1)); screencapture -x -t jpg "$ctl/jpg/f$(printf %06d $i).jpg" 2>/dev/null; sleep 0.3; done ) </dev/null >/dev/null 2>&1 &
  echo $! > "$ctl/loop"; echo "video $name: screencapture JPG loop"
  ;;
stop)
  touch "$ctl/stop"; [ -f "$ctl/ffpid" ] && kill -INT "$(cat "$ctl/ffpid")" 2>/dev/null; sleep 5
  kill "$(cat "$ctl/loop" 2>/dev/null)" 2>/dev/null; [ -f "$ctl/ffpid" ] && kill "$(cat "$ctl/ffpid")" 2>/dev/null
  out="$dir/$name.mp4"
  if [ -n "$(seg)" ]; then
    : > "$ctl/list.txt"; for s in $(seg); do [ "$(stat -f %z "$s")" -gt 2000 ] && echo "file '$s'" >> "$ctl/list.txt"; done
    ffmpeg -nostdin -loglevel error -f concat -safe 0 -i "$ctl/list.txt" -c copy -movflags +faststart "$out" \
      || ffmpeg -nostdin -loglevel error -f concat -safe 0 -i "$ctl/list.txt" -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -movflags +faststart "$out"
  elif [ -d "$ctl/jpg" ] && command -v ffmpeg >/dev/null; then
    n=$(ls "$ctl/jpg" | wc -l | tr -d ' '); el=$(( $(date +%s) - $(cat "$ctl/t0") )); fps=$(python3 -c "print(max(1,round($n/max(1,$el),2)))")
    ffmpeg -nostdin -loglevel error -framerate "$fps" -pattern_type glob -i "$ctl/jpg/f*.jpg" -vf "scale='min(1280,iw)':-2" -c:v libx264 -preset veryfast -crf 30 -pix_fmt yuv420p -movflags +faststart "$out"
    echo "video $name: $n JPGs in $el s = $fps fps"
  fi
  if [ -s "$out" ]; then echo "video $name: $(ffprobe -v error -show_entries format=duration:stream=width,height,avg_frame_rate,codec_name -of compact "$out" | tr '\n' ' ') $(du -h "$out" | cut -f1)"
  else echo "::warning::video $name: no video"; tail -5 "$ctl/ffmpeg.log" 2>/dev/null; fi
  cp "$ctl/ffmpeg.log" "$dir/$name-ffmpeg.log" 2>/dev/null; rm -rf "$ctl"
  ;;
esac
