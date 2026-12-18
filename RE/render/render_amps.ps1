# Final amp heads (hero view, 32 samples, -t 3, BelowNormal) into out_amp/<key>/<key>_hero.png
$b = if ($env:BLENDER) { $env:BLENDER } else { "blender" }  # Blender 5.x; set $env:BLENDER to its blender.exe
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$p=Start-Process -FilePath $b -ArgumentList @("-b","--factory-startup","-t","3","-P","`"$here\amps_ampero.py`"","--","`"$here\out_amp`"","32","all","hero") -NoNewWindow -PassThru -RedirectStandardOutput "$here\out_amp.log" -RedirectStandardError "$here\out_amp.err"
$p.PriorityClass="BelowNormal"; $p.WaitForExit()
"amps done: " + (Get-ChildItem "$here\out_amp" -Recurse -Filter *_hero.png).Count
