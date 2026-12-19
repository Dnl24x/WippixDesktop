# Displays a clean, Apple-style full-screen "Installing Wippix Update" overlay
# during silent in-app updates so the user is never abruptly dropped onto Windows 11.
[CmdletBinding()]
param()
$ErrorActionPreference = 'SilentlyContinue'

try {
    Add-Type -AssemblyName System.Windows.Forms
    Add-Type -AssemblyName System.Drawing

    $bounds = [System.Windows.Forms.Screen]::PrimaryScreen.Bounds
    $form = New-Object System.Windows.Forms.Form
    $form.FormBorderStyle = [System.Windows.Forms.FormBorderStyle]::None
    $form.StartPosition = [System.Windows.Forms.FormStartPosition]::Manual
    $form.Bounds = $bounds
    $form.BackColor = [System.Drawing.Color]::Black
    $form.TopMost = $true
    $form.ShowInTaskbar = $false
    $form.Opacity = 0.0

    $centerX = [int]($bounds.Width / 2)
    $centerY = [int]($bounds.Height / 2)

    $logoPath = Join-Path $env:LOCALAPPDATA 'Programs\Wippix Desktop Skin\desktop\Icon (1)-Photoroom.png'
    if (Test-Path -LiteralPath $logoPath) {
        $pic = New-Object System.Windows.Forms.PictureBox
        $pic.Size = New-Object System.Drawing.Size(76, 76)
        $pic.Location = New-Object System.Drawing.Point(($centerX - 38), ($centerY - 96))
        $pic.SizeMode = [System.Windows.Forms.PictureBoxSizeMode]::Zoom
        $pic.BackColor = [System.Drawing.Color]::Transparent
        $bytes = [System.IO.File]::ReadAllBytes($logoPath)
        $ms = New-Object System.IO.MemoryStream(,$bytes)
        $pic.Image = [System.Drawing.Image]::FromStream($ms)
        $form.Controls.Add($pic)
    }

    $title = New-Object System.Windows.Forms.Label
    $title.Text = 'Installing Wippix Desktop Update...'
    $title.ForeColor = [System.Drawing.Color]::FromArgb(245, 248, 255)
    $title.Font = New-Object System.Drawing.Font('Segoe UI Semibold', 16)
    $title.AutoSize = $false
    $title.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
    $title.Size = New-Object System.Drawing.Size(520, 36)
    $title.Location = New-Object System.Drawing.Point(($centerX - 260), ($centerY - 4))
    $form.Controls.Add($title)

    $sub = New-Object System.Windows.Forms.Label
    $sub.Text = 'Your desktop will return automatically in a few seconds.'
    $sub.ForeColor = [System.Drawing.Color]::FromArgb(145, 160, 185)
    $sub.Font = New-Object System.Drawing.Font('Segoe UI', 10)
    $sub.AutoSize = $false
    $sub.TextAlign = [System.Drawing.ContentAlignment]::MiddleCenter
    $sub.Size = New-Object System.Drawing.Size(520, 24)
    $sub.Location = New-Object System.Drawing.Point(($centerX - 260), ($centerY + 34))
    $form.Controls.Add($sub)

    $track = New-Object System.Windows.Forms.Panel
    $track.Size = New-Object System.Drawing.Size(220, 4)
    $track.Location = New-Object System.Drawing.Point(($centerX - 110), ($centerY + 74))
    $track.BackColor = [System.Drawing.Color]::FromArgb(42, 48, 62)
    $form.Controls.Add($track)

    $fill = New-Object System.Windows.Forms.Panel
    $fill.Size = New-Object System.Drawing.Size(24, 4)
    $fill.Location = New-Object System.Drawing.Point(0, 0)
    $fill.BackColor = [System.Drawing.Color]::White
    $track.Controls.Add($fill)

    $startedAt = Get-Date
    # Shared state object: WinForms tick scriptblocks run in a child scope, so plain
    # variables were re-created every tick (progress never moved past ~12%).
    $state = @{ Progress = 4.0; SawHostStopped = $false; Done = $false }

    $timer = New-Object System.Windows.Forms.Timer
    $timer.Interval = 40
    $timer.Add_Tick({
        $elapsed = ((Get-Date) - $startedAt).TotalSeconds
        if ($form.Opacity -lt 1.0) {
            $form.Opacity = [Math]::Min(1.0, $form.Opacity + 0.12)
        }

        # Time-based estimate: ~70% in the first 12s, easing toward 95% while installing
        $target = if ($state.SawHostStopped) { 96.0 } else { 70.0 }
        $estimate = 95.0 * (1.0 - [Math]::Exp(-$elapsed / 7.0))
        $goal = [Math]::Min($target, [Math]::Max($state.Progress, $estimate))
        $state.Progress += ($goal - $state.Progress) * 0.18
        if ($state.Done) { $state.Progress += (100.0 - $state.Progress) * 0.35 }
        $fill.Width = [int][Math]::Max(6, [Math]::Round(($state.Progress / 100.0) * $track.Width))

        if ($elapsed -ge 2.0 -and -not $state.Done) {
            $hosts = @(Get-Process -Name 'WippixDesktopHost' -ErrorAction SilentlyContinue)
            if ($hosts.Count -eq 0) {
                $state.SawHostStopped = $true
            } elseif ($state.SawHostStopped -and $elapsed -ge 5.0) {
                $state.Done = $true
                $state.DoneAt = $elapsed
            }
        }
        if ($state.Done -and ($elapsed - $state.DoneAt) -ge 0.6) {
            $fill.Width = $track.Width
            $timer.Stop()
            $form.Close()
            return
        }
        if ($elapsed -ge 60.0) {
            $timer.Stop()
            $form.Close()
        }
    })

    $form.Add_Shown({ $timer.Start() })
    [System.Windows.Forms.Application]::Run($form)
}
catch {
    exit 0
}
