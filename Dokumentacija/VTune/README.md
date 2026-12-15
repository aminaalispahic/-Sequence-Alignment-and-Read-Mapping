# Intel VTune · Threading

Za novo mjerenje koristiti **Launch Application** i **HOW → Threading**. Kao radni direktorij postaviti korijen repozitorija. Ako je odabrana opcija automatskog korištenja direktorija aplikacije, prvo je isključiti.

Za aplikaciju odabrati `OpenMP.exe` ili `OpenMP_SIMD.exe`. Može se koristiti postojeći lokalni folder VTune-PRS. Za generisanje novih izvršnih fajlova s lokalnim bibliotekama iz PowerShella u korijenu repozitorija:

```powershell
$env:Path = 'C:\msys64\ucrt64\bin;' + $env:Path
New-Item -ItemType Directory -Force build/VTune
g++ -O2 -std=c++17 -fno-tree-vectorize -fopenmp -g -static 03_Paralelizacija/OpenMP/mapper.cpp "-Wl,--pdb=build/VTune/OpenMP.pdb" -o build/VTune/OpenMP.exe
g++ -O2 -std=c++17 -fno-tree-vectorize -fopenmp -march=native -g -static 03_Paralelizacija/OpenMP_SIMD/mapper.cpp "-Wl,--pdb=build/VTune/OpenMP_SIMD.pdb" -o build/VTune/OpenMP_SIMD.exe
```

**Application parameters** za dvije niti na P-jezgrama bez vezivanja

```text
--ref data/big/big_ref.fa --reads data/big/big_reads.fq --out build/omp_p_2.tsv --cores p --pin 0 --warmup 1 --repeat 5
```

U **Environment variables** postaviti `OMP_NUM_THREADS=2`. Promijeniti naziv rezultata, broj niti i izlazni fajl za svako mjerenje.

| Režim | Argumenti | Niti na i5-1235U |
|---|---|---|
| ALL | `--cores all --pin 0` | 1, 2, 4, 12 |
| P | `--cores p --pin 0` | 1, 2, 4 |
| P_PIN | `--cores p --pin 1` | 1, 2, 4 |

Ako se koristi stari radni direktorij izvan repozitorija `VTune-PRS`, za ulaz koristiti prefiks `../-Sequence-Alignment-and-Read-Mapping/data/big/` i izlaz u tom direktoriju, npr. `--out omp_p_2.tsv`.

VTune **Elapsed Time** obuhvata kompletno pokretanje sa zagrijavanjem i pet mjerenja. Histogram prikazuje broj istovremeno aktivnih logičkih procesora. [Zabilježena mjerenja](../../04_Rezultati/Poredjenja/VTune-Threading.csv) obuhvataju režime ALL i P.
