"""CI only. Exercise session timing without synthesising or redistributing voices."""
import sys
import wave
from pathlib import Path

directory = Path(sys.argv[1])
directory.mkdir(parents=True, exist_ok=False)
for part in range(1, 5):
    with wave.open(str(directory / f"part{part}.wav"), "wb") as track:
        track.setparams((1, 2, 22050, 0, "NONE", "not compressed"))
        for _ in range(450):
            track.writeframesraw(bytes(44100))
