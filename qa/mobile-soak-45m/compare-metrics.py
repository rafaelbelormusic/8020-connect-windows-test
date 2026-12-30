"""Export only numeric diagnostic observations from the synthetic room."""
import json
import statistics
import sys
from pathlib import Path

output = Path(sys.argv[1])
samples = output / "samples.ndjson"
if not samples.is_file():
    sys.exit(0)

directions = ("hostToAndroid", "androidToHost", "hostToIos", "iosToHost")
rows = [json.loads(line) for line in samples.read_text().splitlines()]
report = {}
for direction in directions:
    values = []
    over_three = []
    black_frames = []
    missing_video = 0
    for row in rows:
        sample = row.get(direction) or {}
        seconds = row["elapsedMs"] / 1000
        concealment = (sample.get("audio") or {}).get("concealmentPct")
        if concealment is not None:
            values.append(concealment)
            if concealment > 3:
                over_three.append({"seconds": seconds, "percent": concealment})
        video = sample.get("video")
        if video is None:
            missing_video += 1
        elif video.get("width") == 0 and video.get("height") == 0:
            black_frames.append(seconds)
    report[direction] = {
        "sampleCount": len(rows),
        "lastSampleSeconds": rows[-1]["elapsedMs"] / 1000 if rows else None,
        "concealmentMedianPct": statistics.median(values) if values else None,
        "overThreePct": over_three,
        "zeroByZeroVideoSeconds": black_frames,
        "missingVideoSamples": missing_video,
    }

(output / "comparison-metrics.json").write_text(json.dumps(report, indent=2) + "\n")
