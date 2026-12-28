using Microsoft.Win32;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.Runtime.InteropServices;
using System.Text.Json;

namespace WippixDesktopHost;

/// <summary>
/// Generates authentic high-DPI macOS 27 .cur files (sleek black pointer with crisp white
/// halo & subtle shadow, pointing hand, I-beam, resize arrows), applies them system-wide via
/// HKCU\Control Panel\Cursors + SPI_SETCURSORS with automatic backup/restore, and provides
/// safe reversible Windows UI responsiveness tuning.
/// </summary>
internal static class MacOS27CursorAndPerf
{
    private const uint SpiSetCursors = 0x0057;
    private const uint SpifUpdateIniFile = 0x01;
    private const uint SpifSendChange = 0x02;

    private static readonly string CursorDir = Path.Combine(
        Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
        "WippixSkin",
        "Cursors");

    private static readonly string BackupPath = Path.Combine(CursorDir, "original-cursors-backup.json");
    private static readonly string PerfBackupPath = Path.Combine(CursorDir, "original-perf-backup.json");

    private static readonly string[] CursorKeys =
    [
        "Arrow", "Hand", "IBeam", "SizeNS", "SizeWE", "SizeNWSE", "SizeNESW", "SizeAll", "AppStarting"
    ];

    public static bool IsMacOS27CursorEnabled()
    {
        try
        {
            using var key = Registry.CurrentUser.OpenSubKey(@"Control Panel\Cursors", false);
            var arrow = key?.GetValue("Arrow") as string ?? string.Empty;
            return arrow.Contains("WippixSkin\\Cursors\\macos27_", StringComparison.OrdinalIgnoreCase);
        }
        catch
        {
            return false;
        }
    }

    public static string ApplyMacOS27CursorTheme(bool enabled)
    {
        try
        {
            Directory.CreateDirectory(CursorDir);
            using var key = Registry.CurrentUser.OpenSubKey(@"Control Panel\Cursors", writable: true)
                ?? Registry.CurrentUser.CreateSubKey(@"Control Panel\Cursors");

            if (enabled)
            {
                // Back up user's existing cursor paths once before overwriting
                if (!File.Exists(BackupPath))
                {
                    var backup = new Dictionary<string, string>();
                    foreach (var name in CursorKeys)
                        backup[name] = key.GetValue(name) as string ?? string.Empty;
                    backup["SchemeSource"] = key.GetValue("Scheme Source")?.ToString() ?? "1";
                    File.WriteAllText(BackupPath, JsonSerializer.Serialize(backup));
                }

                var arrowPath = Path.Combine(CursorDir, "macos27_arrow.cur");
                var handPath = Path.Combine(CursorDir, "macos27_hand.cur");
                var ibeamPath = Path.Combine(CursorDir, "macos27_ibeam.cur");
                var nsPath = Path.Combine(CursorDir, "macos27_ns.cur");
                var wePath = Path.Combine(CursorDir, "macos27_we.cur");
                var nwsePath = Path.Combine(CursorDir, "macos27_nwse.cur");
                var neswPath = Path.Combine(CursorDir, "macos27_nesw.cur");

                WritePngCursor(arrowPath, 6, 4, DrawMacArrow);
                WritePngCursor(handPath, 16, 4, DrawMacHand);
                WritePngCursor(ibeamPath, 24, 24, DrawMacIBeam);
                WritePngCursor(nsPath, 24, 24, (g, s) => DrawMacResize(g, s, 0f));
                WritePngCursor(wePath, 24, 24, (g, s) => DrawMacResize(g, s, 90f));
                WritePngCursor(nwsePath, 24, 24, (g, s) => DrawMacResize(g, s, -45f));
                WritePngCursor(neswPath, 24, 24, (g, s) => DrawMacResize(g, s, 45f));

                key.SetValue("Arrow", arrowPath, RegistryValueKind.ExpandString);
                key.SetValue("AppStarting", arrowPath, RegistryValueKind.ExpandString);
                key.SetValue("Hand", handPath, RegistryValueKind.ExpandString);
                key.SetValue("IBeam", ibeamPath, RegistryValueKind.ExpandString);
                key.SetValue("SizeNS", nsPath, RegistryValueKind.ExpandString);
                key.SetValue("SizeWE", wePath, RegistryValueKind.ExpandString);
                key.SetValue("SizeNWSE", nwsePath, RegistryValueKind.ExpandString);
                key.SetValue("SizeNESW", neswPath, RegistryValueKind.ExpandString);
                key.SetValue("SizeAll", nsPath, RegistryValueKind.ExpandString);
                key.SetValue("", "Wippix macOS 27", RegistryValueKind.String);
            }
            else
            {
                if (File.Exists(BackupPath))
                {
                    var backup = JsonSerializer.Deserialize<Dictionary<string, string>>(File.ReadAllText(BackupPath));
                    if (backup is not null)
                    {
                        foreach (var name in CursorKeys)
                        {
                            if (backup.TryGetValue(name, out var val))
                                key.SetValue(name, val, RegistryValueKind.ExpandString);
                        }
                    }
                }
                else
                {
                    foreach (var name in CursorKeys)
                        key.SetValue(name, string.Empty, RegistryValueKind.ExpandString);
                }
                key.SetValue("", "Windows Default", RegistryValueKind.String);
            }

            SystemParametersInfo(SpiSetCursors, 0, IntPtr.Zero, SpifUpdateIniFile | SpifSendChange);
            return JsonSerializer.Serialize(new { ok = true, enabled = IsMacOS27CursorEnabled() });
        }
        catch (Exception ex)
        {
            return JsonSerializer.Serialize(new { ok = false, enabled = IsMacOS27CursorEnabled(), error = ex.Message });
        }
    }

    public static string GetPerformanceBoostStatusJson()
    {
        try
        {
            using var desktopKey = Registry.CurrentUser.OpenSubKey(@"Control Panel\Desktop", false);
            var menuDelay = desktopKey?.GetValue("MenuShowDelay")?.ToString() ?? "400";
            var boosted = menuDelay == "0";
            var memMb = Math.Round(Process.GetCurrentProcess().WorkingSet64 / (1024.0 * 1024.0), 1);
            return JsonSerializer.Serialize(new { boosted, menuDelay, workingSetMb = memMb });
        }
        catch
        {
            return JsonSerializer.Serialize(new { boosted = false, menuDelay = "400", workingSetMb = 0 });
        }
    }

    public static string ApplyWindowsPerformanceBoost(bool enabled)
    {
        try
        {
            Directory.CreateDirectory(CursorDir);
            using var desktopKey = Registry.CurrentUser.OpenSubKey(@"Control Panel\Desktop", writable: true);
            if (desktopKey is not null)
            {
                if (enabled)
                {
                    if (!File.Exists(PerfBackupPath))
                    {
                        var origDelay = desktopKey.GetValue("MenuShowDelay")?.ToString() ?? "400";
                        File.WriteAllText(PerfBackupPath, JsonSerializer.Serialize(new { menuDelay = origDelay }));
                    }
                    desktopKey.SetValue("MenuShowDelay", "0", RegistryValueKind.String);
                }
                else
                {
                    var restoreDelay = "400";
                    if (File.Exists(PerfBackupPath))
                    {
                        using var doc = JsonDocument.Parse(File.ReadAllText(PerfBackupPath));
                        if (doc.RootElement.TryGetProperty("menuDelay", out var prop))
                            restoreDelay = prop.GetString() ?? "400";
                    }
                    desktopKey.SetValue("MenuShowDelay", restoreDelay, RegistryValueKind.String);
                }
            }

            try
            {
                var proc = Process.GetCurrentProcess();
                proc.PriorityClass = enabled ? ProcessPriorityClass.AboveNormal : ProcessPriorityClass.Normal;
                if (enabled)
                {
                    GC.Collect(GC.MaxGeneration, GCCollectionMode.Optimized, blocking: false);
                    SetProcessWorkingSetSize(proc.Handle, new IntPtr(-1), new IntPtr(-1));
                }
            }
            catch { }

            return GetPerformanceBoostStatusJson();
        }
        catch (Exception ex)
        {
            return JsonSerializer.Serialize(new { boosted = false, error = ex.Message });
        }
    }

    private static void WritePngCursor(string path, ushort hotX, ushort hotY, Action<Graphics, int> draw)
    {
        const int size = 48;
        using var bmp = new Bitmap(size, size, PixelFormat.Format32bppArgb);
        using (var g = Graphics.FromImage(bmp))
        {
            g.SmoothingMode = SmoothingMode.AntiAlias;
            g.PixelOffsetMode = PixelOffsetMode.HighQuality;
            g.Clear(Color.Transparent);
            draw(g, size);
        }

        using var pngStream = new MemoryStream();
        bmp.Save(pngStream, ImageFormat.Png);
        var pngBytes = pngStream.ToArray();

        // Standard Windows .CUR container wrapping a 48x48 32-bit PNG (supported natively since Vista/Win10/Win11)
        using var fs = new FileStream(path, FileMode.Create, FileAccess.Write, FileShare.Read);
        using var bw = new BinaryWriter(fs);
        bw.Write((ushort)0);               // Reserved
        bw.Write((ushort)2);               // Type = 2 (Cursor)
        bw.Write((ushort)1);               // Count = 1 image
        bw.Write((byte)size);              // Width
        bw.Write((byte)size);              // Height
        bw.Write((byte)0);                 // Color count
        bw.Write((byte)0);                 // Reserved
        bw.Write(hotX);                    // Hotspot X
        bw.Write(hotY);                    // Hotspot Y
        bw.Write((uint)pngBytes.Length);   // Image byte length
        bw.Write((uint)22);                // Offset to PNG payload (6 + 16)
        bw.Write(pngBytes);
    }

    private static void DrawMacArrow(Graphics g, int s)
    {
        // Authentic macOS 27 sleek pointer geometry (crisp black interior, clean white halo, soft shadow)
        PointF[] arrow =
        [
            new(6f, 4f),
            new(6f, 34f),
            new(13.2f, 27.2f),
            new(18.6f, 39.2f),
            new(23.2f, 37.1f),
            new(17.9f, 25.4f),
            new(27.5f, 25.0f)
        ];

        using var shadowPath = new GraphicsPath();
        shadowPath.AddPolygon(arrow.Select(p => new PointF(p.X + 1.2f, p.Y + 2.0f)).ToArray());
        using (var shadowBrush = new SolidBrush(Color.FromArgb(62, 0, 0, 0)))
            g.FillPath(shadowBrush, shadowPath);

        using var path = new GraphicsPath();
        path.AddPolygon(arrow);
        using (var haloPen = new Pen(Color.White, 3.6f) { LineJoin = LineJoin.Round })
            g.DrawPath(haloPen, path);
        using (var fillBrush = new SolidBrush(Color.FromArgb(255, 16, 17, 20)))
            g.FillPath(fillBrush, path);
    }

    private static void DrawMacHand(Graphics g, int s)
    {
        using var path = new GraphicsPath();
        path.AddArc(13f, 4f, 6.2f, 6.2f, 180, 180);
        path.AddLine(19.2f, 7f, 19.2f, 17f);
        path.AddArc(19.2f, 14f, 5.4f, 5.4f, 180, 180);
        path.AddArc(24.6f, 15.5f, 5.2f, 5.2f, 180, 180);
        path.AddArc(29.8f, 18f, 4.8f, 4.8f, 180, 180);
        path.AddLine(34.6f, 20.5f, 33.4f, 33f);
        path.AddBezier(33.4f, 33f, 32f, 40f, 15f, 40f, 11.5f, 32f);
        path.AddLine(11.5f, 32f, 6.8f, 23.5f);
        path.AddArc(6.2f, 19.5f, 5.5f, 5.5f, 170, 150);
        path.AddLine(13f, 22f, 13f, 7f);
        path.CloseFigure();

        using (var shadowBrush = new SolidBrush(Color.FromArgb(55, 0, 0, 0)))
        {
            g.TranslateTransform(1f, 2f);
            g.FillPath(shadowBrush, path);
            g.ResetTransform();
        }
        using (var fill = new SolidBrush(Color.White))
            g.FillPath(fill, path);
        using (var outline = new Pen(Color.FromArgb(255, 22, 24, 28), 2.1f) { LineJoin = LineJoin.Round })
            g.DrawPath(outline, path);
    }

    private static void DrawMacIBeam(Graphics g, int s)
    {
        using var halo = new Pen(Color.White, 4.6f) { StartCap = LineCap.Round, EndCap = LineCap.Round };
        using var core = new Pen(Color.FromArgb(255, 18, 20, 24), 2.1f) { StartCap = LineCap.Round, EndCap = LineCap.Round };
        void Stroke(Pen p)
        {
            g.DrawLine(p, 24f, 8f, 24f, 40f);
            g.DrawLine(p, 18f, 8f, 30f, 8f);
            g.DrawLine(p, 18f, 40f, 30f, 40f);
        }
        Stroke(halo);
        Stroke(core);
    }

    private static void DrawMacResize(Graphics g, int s, float angleDeg)
    {
        g.TranslateTransform(24f, 24f);
        g.RotateTransform(angleDeg);
        PointF[] pts =
        [
            new(0f, -17f), new(7f, -9f), new(2.5f, -9f), new(2.5f, 9f), new(7f, 9f),
            new(0f, 17f), new(-7f, 9f), new(-2.5f, 9f), new(-2.5f, -9f), new(-7f, -9f)
        ];
        using var path = new GraphicsPath();
        path.AddPolygon(pts);
        using (var halo = new Pen(Color.White, 3.2f) { LineJoin = LineJoin.Round })
            g.DrawPath(halo, path);
        using (var fill = new SolidBrush(Color.FromArgb(255, 18, 20, 24)))
            g.FillPath(fill, path);
        g.ResetTransform();
    }

    [DllImport("user32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SystemParametersInfo(uint uiAction, uint uiParam, IntPtr pvParam, uint fWinIni);

    [DllImport("kernel32.dll", SetLastError = true)]
    [return: MarshalAs(UnmanagedType.Bool)]
    private static extern bool SetProcessWorkingSetSize(IntPtr hProcess, IntPtr dwMinimumWorkingSetSize, IntPtr dwMaximumWorkingSetSize);
}
