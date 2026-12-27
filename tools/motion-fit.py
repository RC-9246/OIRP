"""Fit timing estimates to rounded, visible public demo positions. No media required."""
# (start ms, end ms, viewport y in CSS px). The first two columns bound a
# read-only browser measurement, not the exact presentation time of a frame.
# Each series also has a separate confirmed settled y. Repeated frames omitted.
TRACES = {
    'question-1-to-3': (-36, [[0,42,343],[86,127,343],[152,172,342],[172,183,341],[183,204,339],[204,216,336],[216,236,331],[236,268,324],[268,278,314],[278,298,302],[298,309,287],[309,317,269],[317,326,247],[335,343,220],[351,358,190],[367,379,154],[389,402,118],[402,417,88],[431,446,38],[456,466,21],[466,475,5],[492,500,-7],[500,510,-17],[519,553,-29],[553,579,-35],[579,606,-36],[784,817,-36]]),
    'question-7-to-8': (163, [[29,42,369],[93,98,368],[109,114,367],[127,132,365],[139,144,362],[160,165,358],[173,178,353],[192,198,347],[207,212,338],[224,229,329],[244,248,316],[257,261,302],[275,279,286],[291,297,267],[318,322,247],[326,330,230],[339,343,216],[358,363,204],[376,380,193],[392,396,185],[406,410,178],[423,427,173],[433,436,173]]),
}


def ease(x, power):
    x = min(1, max(0, x))
    return 0.5 * (2*x)**power if x < 0.5 else 1 - 0.5 * (2*(1-x))**power


def estimate(rows, end, power):
    base = rows[0][2]
    points = [((a+b)/2, (y-base)/(end-base)) for a,b,y in rows]
    def rms(offset, duration):
        residual = ((ease((t-offset)/duration, power) - y)**2 for t, y in points)
        return (sum(residual)/len(points))**0.5
    # Permit input dispatch latency. Use the same search range for all four fits.
    return min((rms(o,d), o, d) for o in range(0,201,2) for d in range(300,701,4))


if __name__ == '__main__':
    for name,(end,rows) in TRACES.items():
        for p in (1,2,3,4):
            error,offset,duration = estimate(rows,end,p)
            print(f'{name}  power={p}  delay={offset}ms  duration={duration}ms  rms={error:.4f}')
