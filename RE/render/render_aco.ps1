# Acoustic body pictures (hero, -t 3, BelowNormal), one Blender process.  .\render_aco.ps1 [out_dir] [samples] [keys|all]
param([string]$out="out_aco",[string]$samples="32",[string]$keys="all")
$b = if ($env:BLENDER) { $env:BLENDER } else { "blender" }  # Blender 5.x; set $env:BLENDER to its blender.exe
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
$p=Start-Process -FilePath $b -ArgumentList @("-b","--factory-startup","-t","3","-P","`"$here\acoustics_ampero.py`"","--","`"$here\$out`"",$samples,$keys) -NoNewWindow -PassThru -RedirectStandardOutput "$here\$out.log" -RedirectStandardError "$here\$out.err"
$p.PriorityClass="BelowNormal"; $p.WaitForExit()
"$out`: " + (Get-ChildItem "$here\$out" -Recurse -Filter *_hero.png).Count
