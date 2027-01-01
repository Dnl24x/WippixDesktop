# Create a Windows System Restore point before Wippix changes appearance settings.
# Supports 64-bit Windows 10 (build 19041+) and Windows 11.
# Automatically enables System Protection on the system drive, bypasses the 24-hour
# Windows restore-point cooldown temporarily (restoring the previous setting afterwards),
# and falls back to the native WMI SystemRestore class if Checkpoint-Computer fails.
$ErrorActionPreference = 'Stop'

$logDir = Join-Path $env:LOCALAPPDATA 'WippixSkin\Logs'
$logPath = Join-Path $logDir 'restore-point.log'
try { New-Item -ItemType Directory -Path $logDir -Force | Out-Null } catch {}

function Write-RestoreLog {
    param([string]$Message)
    $line = "[{0}] {1}" -f (Get-Date -Format 'yyyy-MM-dd HH:mm:ss'), $Message
    try { Add-Content -Path $logPath -Value $line -ErrorAction SilentlyContinue } catch {}
}

$srRegPath = 'HKLM:\SOFTWARE\Microsoft\Windows NT\CurrentVersion\SystemRestore'
$freqName = 'SystemRestorePointCreationFrequency'
$hadOriginalFreq = $false
$originalFreq = $null

try {
    Write-RestoreLog 'Starting Windows System Restore point creation...'

    $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
    $principal = New-Object Security.Principal.WindowsPrincipal($identity)
    if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) {
        throw 'Administrator approval is required to create a Windows System Restore point.'
    }

    $os = Get-CimInstance -ClassName Win32_OperatingSystem -ErrorAction Stop
    $build = [int]$os.BuildNumber
    Write-RestoreLog "Detected OS: ProductType=$($os.ProductType), Build=$build"
    if ([int]$os.ProductType -ne 1 -or $build -lt 19041) {
        throw "A supported Windows 10 (build 19041+) or Windows 11 client installation is required (detected build $build)."
    }

    # Ensure Volume Shadow Copy services are available (often stopped on fresh Win10/11 installs)
    foreach ($svcName in @('VSS', 'swprv')) {
        try {
            $svc = Get-Service -Name $svcName -ErrorAction SilentlyContinue
            if ($svc -and $svc.StartType -eq 'Disabled') {
                Set-Service -Name $svcName -StartupType Manual -ErrorAction SilentlyContinue
                Write-RestoreLog "Changed $svcName startup type from Disabled to Manual."
            }
        } catch {}
    }

    # Ensure System Protection is enabled on the Windows system drive (disabled by default on many Win10/11 PCs)
    $sysDrive = if ($env:SystemDrive) { "$($env:SystemDrive.TrimEnd('\'))\" } else { 'C:\' }
    try {
        Enable-ComputerRestore -Drive $sysDrive -ErrorAction SilentlyContinue
        Write-RestoreLog "Ensured System Protection is enabled on $sysDrive."
    } catch {
        Write-RestoreLog "Enable-ComputerRestore notice: $($_.Exception.Message)"
    }

    # Temporarily bypass Windows' 24-hour restore-point frequency limit so reinstalls / recent Windows Updates don't block creation
    try {
        if (-not (Test-Path -LiteralPath $srRegPath)) {
            New-Item -Path $srRegPath -Force | Out-Null
        }
        $existing = Get-ItemProperty -LiteralPath $srRegPath -Name $freqName -ErrorAction SilentlyContinue
        if ($null -ne $existing -and $null -ne $existing.$freqName) {
            $hadOriginalFreq = $true
            $originalFreq = $existing.$freqName
        }
        New-ItemProperty -LiteralPath $srRegPath -Name $freqName -Value 0 -PropertyType DWord -Force | Out-Null
        Write-RestoreLog 'Temporarily bypassed 24-hour restore point frequency limit.'
    } catch {
        Write-RestoreLog "Frequency limit bypass notice: $($_.Exception.Message)"
    }

    $created = $false
    $description = 'Before Wippix Desktop Skin installation'

    # Primary method: PowerShell Checkpoint-Computer
    try {
        Checkpoint-Computer -Description $description -RestorePointType 'APPLICATION_INSTALL' -ErrorAction Stop
        $created = $true
        Write-RestoreLog 'Restore point created via Checkpoint-Computer.'
    } catch {
        Write-RestoreLog "Checkpoint-Computer failed: $($_.Exception.Message). Trying WMI SystemRestore fallback..."
    }

    # Fallback method: Direct WMI/CIM SystemRestore.CreateRestorePoint (reliable on Win10/11 & non-English locales)
    if (-not $created) {
        $result = Invoke-CimMethod -Namespace 'root\default' -ClassName 'SystemRestore' -MethodName 'CreateRestorePoint' -Arguments @{
            Description      = $description
            RestorePointType = [uint32]0   # APPLICATION_INSTALL
            EventType        = [uint32]100 # BEGIN_SYSTEM_CHANGE
        } -ErrorAction Stop
        if ($null -ne $result -and [int]$result.ReturnValue -eq 0) {
            $created = $true
            Write-RestoreLog 'Restore point created via CIM SystemRestore fallback.'
        } else {
            $code = if ($null -ne $result) { $result.ReturnValue } else { 'unknown' }
            throw "WMI SystemRestore.CreateRestorePoint returned error code $code."
        }
    }

    Write-Output 'WIPPIX_SYSTEM_RESTORE_POINT_CREATED'
    exit 0
}
catch {
    Write-RestoreLog ("FAILED: " + $_.Exception.Message)
    Write-Error ("Windows could not create the required System Restore point: " + $_.Exception.Message)
    Write-Error 'System Protection may be disabled by policy or insufficient free disk space.'
    exit 1
}
finally {
    # Always restore the user's original SystemRestorePointCreationFrequency registry setting
    try {
        if ($hadOriginalFreq) {
            Set-ItemProperty -LiteralPath $srRegPath -Name $freqName -Value $originalFreq -ErrorAction SilentlyContinue
        } else {
            Remove-ItemProperty -LiteralPath $srRegPath -Name $freqName -ErrorAction SilentlyContinue
        }
    } catch {}
}
