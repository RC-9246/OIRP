"""Compare public demo anchor measurements to a local macOS UI test run."""
import json
from pathlib import Path
import sys

# Coordinates are [left, top, width, height] in CSS pixels. None excludes
# variable text or a box we only observed on one axis.
references = {
    'reading': {
        '.examhead': [0,0,1280,56], '.taker strong': [141,10,None,None],
        '#help': [1099,0,56,56], '#options': [1155,0,53,56], '#notes': [1208,0,56,56],
        '.instruction': [16,72,1247,73], '#section-name': [33,85,None,19],
        '#instruction': [33,108,None,24], '#left h2': [16,193,591,21],
        '#left p': [16,230,591,None], '.q-range': [659,193,548,19],
        '#divider': [640,161,2,569], '#divider span': [623,429,36,36],
        '.arrows #prev': [1134,657,56,55], '#next':[1192,657,56,55],
        '.examfoot': [0,747,1280,54], '.navcells .number': [101,761,21,27],
        '#check': [1203,747,77,54]
    },
    'listening': {
        '.instruction': [16,88,1230,73], '#section-name':[33,101,None,19],
        '.q-range': [16,177,None,19], '.arrows #prev':[1134,601,56,55]
    },
    'play': {'#play-once':[592,481,99,47]},
    'writing': {'#left p':[16,193,None,None], '#essay':[659,217,548,193]},
    'notes': {'#side:not([hidden])':[980,0,300,800]},
    'options': {'#submission':[290,80,700,75], '#contrast':[290,174,700,75]},
    'large': {'#instruction':[39,127,None,None]}
}
lines = Path(sys.argv[1]).read_text().splitlines()
assert lines[0].startswith('PASS')
boxes = json.loads(lines[1])
assert boxes['viewport'][:2] == [1280,800], 'Use the default 1280 × 800 test window'
report = []
for screen, anchors in references.items():
    for selector, reference in anchors.items():
        actual = boxes[screen][selector]
        delta = [a-b if b is not None else None for a,b in zip(actual, reference)]
        report.append(dict(screen=screen,selector=selector,reference=reference,
                           observed=actual,delta=delta))
errors = [abs(n) for row in report for n in row['delta'] if n is not None]
print(json.dumps(dict(viewport=boxes['viewport'], rectangles=len(report),
                      compared=len(errors), equal=errors.count(0), maxError=max(errors),
                      measurements=report),indent=2))
