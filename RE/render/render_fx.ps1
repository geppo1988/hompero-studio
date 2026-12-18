# All pedal / unit pictures from specs/*.json at the final quality. Skips pictures that exist (REDO=1 to redo). Low priority.
param([int]$Samples=24,[int]$Threads=3,[string]$Keys="all")
$b = if ($env:BLENDER) { $env:BLENDER } else { "blender" }  # Blender 5.x; set $env:BLENDER to its blender.exe
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$p=Start-Process -FilePath $b -ArgumentList @("-b","--factory-startup","-t","$Threads","-P","`"$here\pedals_ampero.py`"","--","`"$here\out_fx`"","$Samples",$Keys) -NoNewWindow -PassThru -RedirectStandardOutput "$here\out_fx.log" -RedirectStandardError "$here\out_fx.err"
$p.PriorityClass="BelowNormal"; $p.WaitForExit()
"done: " + (Select-String -Path "$here\out_fx.log" -Pattern "WROTE").Count + " wrote, " + (Select-String -Path "$here\out_fx.log" -Pattern "FAILED").Count + " failed"
