param([ValidateRange(2,50)][int]$Rounds = 6)
$ErrorActionPreference = 'Stop'
$repo = Split-Path -Parent $PSScriptRoot
$results = Join-Path $repo '04_Rezultati/Lokalno'
New-Item -ItemType Directory -Path $results -Force | Out-Null
$folder = Join-Path $results ('Sekvencijalno-' + (Get-Date -Format 'yyyyMMdd-HHmmss'))
New-Item -ItemType Directory -Path $folder | Out-Null
$oldPath = $env:Path
$env:Path = 'C:\msys64\ucrt64\bin;' + $env:Path
Push-Location $repo
try {
    $commit = git rev-parse --short HEAD
    $gcc = g++ -dumpfullversion
    $versions = [ordered]@{ V8='02_Sekvencijalne_optimizacije/Iteracije/V8'; Optimizacije='02_Sekvencijalne_optimizacije/Optimizacije' }
    foreach ($v in $versions.Keys) {
        g++ -O2 -std=c++17 -fno-tree-vectorize "$($versions[$v])/mapper.cpp" -o "$folder/$v.exe"
        if ($LASTEXITCODE) {throw "Build failed: $v"}
    }
    $hashes = @{}
    foreach ($round in 0..$Rounds) {
        foreach ($ds in 'big','tesko','ecoli_sim') {
            $order = if ($round % 2) {'V8','Optimizacije'} else {'Optimizacije','V8'}
            foreach ($v in $order) {
                $inputBase = "data/$ds/$ds"
                $extra = if ($v -eq 'V8') {'--profile 0'} else {'--repeat 1 --warmup 0 --score-first 1'}
                $info = [System.Diagnostics.ProcessStartInfo]::new()
                $info.WorkingDirectory = $repo
                $info.FileName = "$folder\$v.exe"
                $info.Arguments = "--ref ${inputBase}_ref.fa --reads ${inputBase}_reads.fq --out `"$folder\$v.tsv`" --k 12 --band 12 --rel-votes 0.5 --match 3 --mismatch -3 --gap 2 --tol 10 $extra"
                $info.UseShellExecute = $false
                $info.CreateNoWindow = $true
                $info.RedirectStandardError = $true
                $timer = [System.Diagnostics.Stopwatch]::StartNew()
                $p = [System.Diagnostics.Process]::Start($info)
                $log = $p.StandardError.ReadToEnd()
                $p.WaitForExit()
                $timer.Stop()
                $code = $p.ExitCode
                $p.Dispose()
                if ($code -ne 0 -or $log -notmatch 'Vrijeme .+? ([\d.]+) \| indeks ([\d.]+) \| mapiranje ([\d.]+) .*?ispis ([\d.]+) \| ukupno ([\d.]+)') {throw $log}
                $ms = foreach ($i in 1..5) {[int]([double]$Matches[$i]*1000)}
                $hash = (Get-FileHash "$folder/$v.tsv").Hash
                if ($hashes.ContainsKey($ds) -and $hashes[$ds] -ne $hash) {throw "TSV mismatch: $v $ds $round"}
                $hashes[$ds] = $hash
                $correct = [regex]::Match($log,'tol=10\): (\d+/\d+)').Groups[1].Value
                $elapsed = [math]::Round($timer.Elapsed.TotalMilliseconds)
                "$round $ds $v $elapsed ms | $ms | $correct"
                if ($round -gt 0) {
                    [pscustomobject]@{
                        commit=$commit; gcc=$gcc; skup=$ds; krug=$round; verzija=$v
                        proces_ms=$elapsed; priprema_ms=$ms[0]; indeks_ms=$ms[1]
                        mapiranje_ms=$ms[2]; ispis_ms=$ms[3]; interno_ms=$ms[4]
                        tacno=$correct; SHA256=$hash
                    } | Export-Csv "$folder/mjerenja.csv" -NoTypeInformation -Encoding utf8 -Delimiter ';' -Append
                }
            }
        }
    }
    Write-Output $folder
} finally {
    Pop-Location
    $env:Path = $oldPath
}
