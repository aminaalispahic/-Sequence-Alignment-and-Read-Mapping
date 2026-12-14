# OpenMP + SIMD read mapper (P21)

OpenMP raspoređuje pakete readova između niti. Za odgovarajuće kandidate
`simd_batch.hpp` vektorizuje računanje poravnanja unutar paketa.

## Izvršavanje na P-jezgrama

Na Windowsu je `--cores p` podrazumijevan. Prije učitavanja podataka mapper
ograničava proces na dostupna P-jezgra. Podrazumijevano Windows raspoređuje niti unutar tog
skupa. Broj niti je ograničen brojem logičkih procesora na tim jezgrama.
Program ispisuje njihove brojeve i stvarni broj niti tokom mapiranja.

Primjer iz foldera `OpenMP_SIMD` nakon kompajliranja u PowerShellu

```powershell
$env:OMP_NUM_THREADS = "2"
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out big_p.tsv
```

Ako Windows prijavljuje samo jednu klasu jezgara ili više procesorskih grupa,
mapper u režimu `p` prekida rad. Za naslijeđeni afinitet koristi `--cores all`,
što je podrazumijevano izvan Windowsa.

### Vezivanje OpenMP niti

Uz `--pin 0` (podrazumijevano) Windows bira raspored. Uz `--pin 1` mapper
prvo raspoređuje po jednu nit na svako dostupno fizičko P-jezgro, zatim
koristi preostale logičke procesore. Ova opcija zahtijeva Windows i `--cores p`.

```powershell
$env:OMP_NUM_THREADS = "2"
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out big_pin.tsv --pin 1
```

Program provjerava raspored pri ulasku u paralelnu izgradnju indeksa i pri
svakom mapiranju paketa. Ispisuje raspored za indeks i prvo mjereno mapiranje.
Primjer `0->0 1->2` označava nit 0 na CPU 0 i nit 1 na CPU 2. Brojevi zavise
od računara. Mjerenje uključuje vezivanje niti i vraćanje prethodnog afiniteta
na izlazu iz paralelnog bloka. SIMD obrada unutar paketa ostaje ista.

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
g++ -O2 -std=c++17 -fno-tree-vectorize -fopenmp -march=native -o mapper mapper.cpp
g++ -O2 -std=c++17 -fopenmp -o gen_data gen_data.cpp
g++ -O2 -std=c++17 -fno-tree-vectorize -o test_align test_align.cpp
```

[Zajednički test i mjerenja](../../scripts/) · [Rezultati](../../04_Rezultati/)
