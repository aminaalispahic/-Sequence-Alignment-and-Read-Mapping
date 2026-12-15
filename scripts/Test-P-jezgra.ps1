param([int]$Rounds = 4, [int]$Repeat = 3)
$ErrorActionPreference = 'Stop'
if ($Rounds -lt 1 -or $Repeat -lt 1) { throw 'Broj krugova i ponavljanja mora biti pozitivan.' }
$repo = Split-Path -Parent $PSScriptRoot
$results = Join-Path $repo '04_Rezultati/Lokalno'
New-Item -ItemType Directory -Path $results -Force | Out-Null
$csv = Join-Path $results ("PRS-cores-big-{0}.csv" -f (Get-Date -Format 'yyyyMMdd-HHmmss'))
$work = Join-Path $env:TEMP ([guid]::NewGuid().ToString())
$oldPath = $env:Path
$oldThreads = $env:OMP_NUM_THREADS
$env:Path = "C:\msys64\ucrt64\bin;" + $env:Path
New-Item -ItemType Directory -Path $work | Out-Null
Push-Location $repo
try {
    $revision = git rev-parse --short HEAD
    $expected = (Get-FileHash 04_Rezultati/Sekvencijalni/big.tsv).Hash
    $out = Join-Path $work 'check.tsv'
    $variants = 'OpenMP','OpenMP_SIMD'
    foreach ($v in $variants) {
        $flags = @()
        if ($v -eq 'OpenMP_SIMD') { $flags = @('-march=native') }
        g++ -O2 -std=c++17 -Wall -Wextra -fno-tree-vectorize -fopenmp @flags "03_Paralelizacija/$v/mapper.cpp" -o "$work/$v.exe"
        if ($LASTEXITCODE) { throw "Kompajliranje nije uspjelo za $v" }
    }
    Write-Output $csv
    $allMask = [System.Diagnostics.Process]::GetCurrentProcess().ProcessorAffinity.ToInt64()
    if ($allMask -ne 4095) { throw 'Test je pripremljen za i5-1235U sa dostupnih 12 logickih procesora.' }
    for ($round=1; $round -le $Rounds; $round++) {
        # Obrni redoslijed unutar parova i izmijeni polozaj testa sa 12 niti.
        $order = if ($round % 2) { 2,4,12,1 } else { 1,12,4,2 }
        foreach ($n in $order) {
            $env:OMP_NUM_THREADS = "$n"
            foreach ($v in $variants) {
                $modes = if ($n -eq 12) { 'all' } elseif (($round + [int]($v -eq 'OpenMP')) % 2) { 'p','all' } else { 'all','p' }
                foreach ($mode in $modes) {
                    $info = [System.Diagnostics.ProcessStartInfo]::new()
                    $info.FileName = "$work/$v.exe"
                    $info.WorkingDirectory = $repo
                    $info.UseShellExecute = $false
                    $info.CreateNoWindow = $true
                    $info.RedirectStandardError = $true
                    foreach ($item in @('--ref','data/big/big_ref.fa','--reads','data/big/big_reads.fq',
                                       '--out',$out,'--cores',$mode,'--pin','0','--warmup','1','--repeat',"$Repeat")) {
                        $info.ArgumentList.Add($item)
                    }
                    $process = [System.Diagnostics.Process]::Start($info)
                    try {
                        $log = $process.StandardError.ReadToEnd()
                        $process.WaitForExit()
                        if ($process.ExitCode) { throw "$v $mode $n - $log" }
                    } finally {
                        $process.Dispose()
                    }
                    if ($log -notmatch "Niti: $n\b" -or ($mode -eq 'p') -ne ($log -match 'P-jezgra \| logicki procesori: 0 1 2 3\s') -or $log -match 'nit -> CPU:' -or (Get-FileHash $out).Hash -ne $expected) { throw "Provjera nije prosla: $log" }
                    if ($log -notmatch 'indeks ([\d.]+) \| mapiranje ([\d.]+).*ukupno ([\d.]+)') { throw $log }
                    $row = [pscustomobject]@{
                        commit=$revision; verzija=$v; krug=$round; jezgra=$mode; niti=$n; pin=0
                        zagrijavanja=1; ponavljanja=$Repeat; indeks_ms=[int]([double]$Matches[1]*1000)
                        mapiranje_ms=[int]([double]$Matches[2]*1000); ukupno_ms=[int]([double]$Matches[3]*1000); TSV='OK'
                    }
                    $row | Export-Csv -Path $csv -Delimiter ';' -Append -NoTypeInformation -Encoding utf8
                    Write-Output "$round $v $mode $n $($row.mapiranje_ms) ms"
                }
            }
        }
    }
} finally {
    Pop-Location
    $env:Path = $oldPath
    $env:OMP_NUM_THREADS = $oldThreads
    foreach ($file in 'OpenMP.exe','OpenMP_SIMD.exe','check.tsv') {
        $path = Join-Path $work $file
        if (Test-Path -LiteralPath $path) { Remove-Item -LiteralPath $path }
    }
    Remove-Item -LiteralPath $work
}
