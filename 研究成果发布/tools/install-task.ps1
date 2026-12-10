# install-task.ps1 - 注册 Windows 计划任务: 每 10 分钟执行一轮 (采集/渲染/发布/回验)
# 用法(管理员或普通用户均可): powershell -ExecutionPolicy Bypass -File tools\install-task.ps1
$ErrorActionPreference = "Stop"
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$root = Split-Path -Parent $here
$node = (Get-Command node).Source
$cycle = Join-Path $here "cycle.js"
$taskName = "ResearchRadar10Min"

$action = New-ScheduledTaskAction -Execute $node -Argument "`"$cycle`"" -WorkingDirectory $root
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date) -RepetitionInterval (New-TimeSpan -Minutes 10) -RepetitionDuration ([TimeSpan]::MaxValue)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -MultipleInstances IgnoreNew
$principal = New-ScheduledTaskPrincipal -UserId $env:USERNAME -LogonType Interactive -RunLevel Limited

Register-ScheduledTask -TaskName $taskName -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null
Write-Host "已注册计划任务: $taskName (每 10 分钟)" -ForegroundColor Green
Write-Host "查看: Get-ScheduledTask -TaskName $taskName | Get-ScheduledTaskInfo"
Write-Host "立即运行: Start-ScheduledTask -TaskName $taskName"
Write-Host "删除: Unregister-ScheduledTask -TaskName $taskName -Confirm:`$false"
