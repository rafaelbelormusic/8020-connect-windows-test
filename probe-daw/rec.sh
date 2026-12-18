#!/bin/bash
# rec.sh start|stop <dir> <name>: screen video of the whole run, outside the node process.
# start: screencapture JPG loop (works under the runner's screen-recording permission, also on the lock screen).
# stop: H.264 MP4 at the measured frame rate (ffmpeg from the imageio-ffmpeg wheel), <dir>/<name>.mp4.
# (ffmpeg's avfoundation screen input produced no frames on the runners, 18.12.2026; Homebrew ffmpeg took >15 min on Intel.)
set -u
cmd=$1; dir=$2; name=$3; ctl="$dir/.rec-$name"; mkdir -p "$ctl/jpg"
case $cmd in
start)
  rm -f "$ctl/stop"; date +%s > "$ctl/t0"
  ( i=0; while [ ! -f "$ctl/stop" ]; do i=$((i+1)); screencapture -x -t jpg "$ctl/jpg/f$(printf %06d $i).jpg" 2>/dev/null; sleep 0.15; done ) </dev/null >/dev/null 2>&1 &
  echo $! > "$ctl/loop"; sleep 10; echo "video $name: $(ls "$ctl/jpg" | wc -l | tr -d ' ') frames in the first 10 s"
  ;;
stop)
  touch "$ctl/stop"; sleep 1; kill "$(cat "$ctl/loop" 2>/dev/null)" 2>/dev/null
  FF=$(python3 -c "import imageio_ffmpeg;print(imageio_ffmpeg.get_ffmpeg_exe())" 2>/dev/null || command -v ffmpeg)
  n=$(ls "$ctl/jpg" | wc -l | tr -d ' '); el=$(( $(date +%s) - $(cat "$ctl/t0") )); fps=$(python3 -c "print(round($n/max(1,$el),2))")
  out="$dir/$name.mp4"
  if [ -n "$FF" ] && [ "$n" -gt 0 ]; then
    "$FF" -nostdin -loglevel error -framerate "$fps" -pattern_type glob -i "$ctl/jpg/f*.jpg" -vf "scale='min(1280,iw)':-2:flags=bicubic,format=yuv420p" -c:v libx264 -preset veryfast -crf 28 -movflags +faststart "$out" || echo "::warning::video $name: encoding failed"
  fi
  if [ -s "$out" ]; then echo "video $name: $n Bilder in $el s = $fps fps, $(du -h "$out" | cut -f1), Länge $(python3 -c "print(round($n/max(0.01,$fps)))") s"; rm -rf "$ctl"
  else echo "::warning::video $name: no video ($n frames, ffmpeg '$FF'), frames kept"; mv "$ctl/jpg" "$dir/frames-$name" 2>/dev/null; rm -rf "$ctl"; fi
  ;;
esac
