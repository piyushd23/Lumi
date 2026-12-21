// Cross-platform window snapping for the frontmost window (macOS & Windows).
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);
const MAC = process.platform === 'darwin';
const WIN = process.platform === 'win32';

export type SnapPosition = 'left' | 'right' | 'max' | 'center' | 'top' | 'bottom';

export function snapBounds(pos: SnapPosition, screen: { x: number; y: number; w: number; h: number }) {
  const { x, y, w, h } = screen;
  switch (pos) {
    case 'left': return { x, y, w: Math.round(w / 2), h };
    case 'right': return { x: x + Math.round(w / 2), y, w: Math.round(w / 2), h };
    case 'top': return { x, y, w, h: Math.round(h / 2) };
    case 'bottom': return { x, y: y + Math.round(h / 2), w, h: Math.round(h / 2) };
    case 'center': {
      const cw = Math.round(w * 0.72), ch = Math.round(h * 0.78);
      return { x: x + Math.round((w - cw) / 2), y: y + Math.round((h - ch) / 2), w: cw, h: ch };
    }
    case 'max': return { x, y, w, h };
  }
}

export async function snapFrontWindow(pos: SnapPosition): Promise<string> {
  if (MAC) {
    const jxa = `
ObjC.import('AppKit');
const f = $.NSScreen.mainScreen.visibleFrame;
const full = $.NSScreen.screens.objectAtIndex(0).frame;
const sx = f.origin.x, sy = full.size.height - (f.origin.y + f.size.height), sw = f.size.width, sh = f.size.height;
const b = (${JSON.stringify(pos)} === 'left') ? [sx, sy, sw/2, sh]
  : (${JSON.stringify(pos)} === 'right') ? [sx + sw/2, sy, sw/2, sh]
  : (${JSON.stringify(pos)} === 'top') ? [sx, sy, sw, sh/2]
  : (${JSON.stringify(pos)} === 'bottom') ? [sx, sy + sh/2, sw, sh/2]
  : (${JSON.stringify(pos)} === 'center') ? [sx + sw*0.14, sy + sh*0.11, sw*0.72, sh*0.78]
  : [sx, sy, sw, sh];
const se = Application('System Events');
const p = se.processes.whose({ frontmost: true })[0];
const w = p.windows[0];
w.position = [Math.round(b[0]), Math.round(b[1])];
w.size = [Math.round(b[2]), Math.round(b[3])];
p.name();`;
    const { stdout } = await run('osascript', ['-l', 'JavaScript', '-e', jxa]);
    return `Snapped ${stdout.trim() || 'window'} ${pos}.`;
  }
  if (WIN) {
    const ps = `
Add-Type @"
using System; using System.Runtime.InteropServices;
public class WinSnap {
  [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
  [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int n);
  [DllImport("user32.dll")] public static extern bool MoveWindow(IntPtr h, int x, int y, int w, int ht, bool r);
}
"@
Add-Type -AssemblyName System.Windows.Forms
$wa = [System.Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$h = [WinSnap]::GetForegroundWindow()
[WinSnap]::ShowWindow($h, 9) | Out-Null
$pos = "${pos}"
$x = $wa.X; $y = $wa.Y; $w = $wa.Width; $ht = $wa.Height
if ($pos -eq 'left') { $w = [int]($w/2) }
elseif ($pos -eq 'right') { $x += [int]($w/2); $w = [int]($w/2) }
elseif ($pos -eq 'top') { $ht = [int]($ht/2) }
elseif ($pos -eq 'bottom') { $y += [int]($ht/2); $ht = [int]($ht/2) }
elseif ($pos -eq 'center') { $nw = [int]($w*0.72); $nh = [int]($ht*0.78); $x += [int](($w-$nw)/2); $y += [int](($ht-$nh)/2); $w = $nw; $ht = $nh }
[WinSnap]::MoveWindow($h, $x, $y, $w, $ht, $true) | Out-Null`;
    await run('powershell', ['-NoProfile', '-Command', ps]);
    return `Snapped window ${pos}.`;
  }
  return 'Window snapping is supported on macOS and Windows.';
}
