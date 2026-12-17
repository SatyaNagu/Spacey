# Prints the graphics and page processes' processor use (% of one core) over a few seconds, for the
# Edge window started with the given probe tag. Used by dev/gpu-idle.mjs.
param([string]$Tag, [int]$Seconds = 5)
$all = Get-CimInstance Win32_Process -Filter "Name='msedge.exe'"
$browser = $all | Where-Object { $_.CommandLine -like "*$Tag*" -and $_.CommandLine -notlike '*--type=*' } | Select-Object -First 1
$kids = $all | Where-Object { $_.ParentProcessId -eq $browser.ProcessId }
$gpu = @($kids | Where-Object { $_.CommandLine -like '*--type=gpu-process*' } | ForEach-Object { [int]$_.ProcessId })
$rend = @($kids | Where-Object { $_.CommandLine -like '*--type=renderer*' -and $_.CommandLine -notlike '*extension-process*' } | ForEach-Object { [int]$_.ProcessId })
$g0 = (Get-Process -Id $gpu | Measure-Object CPU -Sum).Sum; $r0 = (Get-Process -Id $rend | Measure-Object CPU -Sum).Sum
Start-Sleep $Seconds
$g1 = (Get-Process -Id $gpu | Measure-Object CPU -Sum).Sum; $r1 = (Get-Process -Id $rend | Measure-Object CPU -Sum).Sum
'{0:N0}% / {1:N0}%' -f (($g1 - $g0) / $Seconds * 100), (($r1 - $r0) / $Seconds * 100)
