# SIMD · Vektorizacija na jednoj niti

Paket obuhvata najviše 16 readova. Za odgovarajuća poravnanja [simd_batch.hpp](simd_batch.hpp) koristi vektorsku petlju nad nezavisnim parovima. Za ostale readove koristi se skalarni mapper.

Iz ovog foldera nakon kompajliranja u PowerShellu

```powershell
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out big_simd.tsv
```

## Prevođenje i pokretanje
Kompajler: **g++ (GCC) ili clang++**, ne MSVC. Na Windowsu: MSYS2 (`mingw32-make` umjesto `make`).

```
make            # release build (-O2)
make test       # testovi
make demo       # mali primjer
make bench      # 5 mil. baza, 50.000 readova, 5 mjerenja + 1 warmup
```

Bez `make`:
```
g++ -O2 -std=c++17 -fno-tree-vectorize -march=native -fopenmp-simd -o mapper mapper.cpp
g++ -O2 -std=c++17 -o gen_data gen_data.cpp
g++ -O2 -std=c++17 -fno-tree-vectorize -o test_align test_align.cpp
```

[Zajednički test i mjerenja](../../scripts/) · [Rezultati](../../04_Rezultati/)
