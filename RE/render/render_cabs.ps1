# Final cabs then speakers (hero, 32 samples, -t 3, BelowNormal), one process at a time
$b = if ($env:BLENDER) { $env:BLENDER } else { "blender" }  # Blender 5.x; set $env:BLENDER to its blender.exe
$here=Split-Path -Parent $MyInvocation.MyCommand.Path
foreach($j in @(@("cabs_ampero.py","out_cab"),@("speakers_ampero.py","out_spk"))){
  $p=Start-Process -FilePath $b -ArgumentList @("-b","--factory-startup","-t","3","-P","`"$here\$($j[0])`"","--","`"$here\$($j[1])`"","32","all","hero") -NoNewWindow -PassThru -RedirectStandardOutput "$here\$($j[1]).log" -RedirectStandardError "$here\$($j[1]).err"
  $p.PriorityClass="BelowNormal"; $p.WaitForExit()
  "$($j[1]): " + (Get-ChildItem "$here\$($j[1])" -Recurse -Filter *_hero.png).Count
}
