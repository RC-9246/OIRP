using System.Drawing;

namespace OIRP;

internal static class WindowLayout
{
    // PerMonitorV2 reports the working area and top-level Bounds in physical
    // pixels. Scale the preferred outer size once, leaving the same physical
    // clearance and resize limits as on a standard display.
    internal static (Rectangle Bounds, Size MinimumSize) Initial(Rectangle work, int dpi)
    {
        int Pixels(int logical) => (int)Math.Round(logical * (dpi > 0 ? dpi : 96) / 96.0);
        int width = Math.Min(Pixels(1440), Math.Max(1, work.Width - 36));
        int height = Math.Min(Pixels(940), Math.Max(1, work.Height - 48));
        var bounds = new Rectangle(work.Left + (work.Width - width) / 2,
            work.Top + (work.Height - height) / 2, width, height);
        var minimum = new Size(Math.Min(920, width), Math.Min(610, height));
        return (bounds, minimum);
    }
}
