# OpenMP read mapper (P21)

## Izvršavanje na P-jezgrama

Na Windowsu mapper prije učitavanja podataka ograničava proces na dostupna jezgra
najviše klase performansi. Ograničenje važi za indeksiranje, mapiranje i ispis.
Podrazumijevano Windows raspoređuje niti unutar te grupe. Broj niti je ograničen brojem dostupnih
logičkih procesora na tim jezgrama. Manji broj zadaje se preko `OMP_NUM_THREADS`.

Primjer iz foldera `OpenMP` nakon kompajliranja mappera u PowerShellu

```powershell
g++ -std=c++17 core_info.cpp -o core_info.exe
.\core_info.exe
$env:OMP_NUM_THREADS = "2"
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out big_p.tsv
```

Opcija `--cores p` je podrazumijevana na Windowsu. Ako sistem prijavljuje samo
jednu klasu ili više procesorskih grupa, program prekida rad uz poruku.
Za naslijeđeni afinitet koristi `--cores all`. To je podrazumijevano izvan Windowsa.

### Vezivanje pojedinačnih niti

Uz `--pin 0` (podrazumijevano) Windows bira raspored. Uz `--pin 1` mapper
prvo dodjeljuje po jednu nit svakom dostupnom fizičkom P-jezgru, zatim koristi
preostale logičke procesore. Ova opcija zahtijeva Windows i `--cores p`.

```powershell
$env:OMP_NUM_THREADS = "2"
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out big_pin.tsv --pin 1
```

Raspored se provjerava pri ulasku u paralelnu izgradnju indeksa i u svako
mapiranje. Program ispisuje raspored za indeks i prvo mjereno mapiranje.
Primjer `0->0 1->2` znači da nit 0 radi na CPU 0, a nit 1 na CPU 2.
Brojevi zavise od računara. Po izlasku iz paralelnog bloka svaka nit vraća
prethodni afinitet. Mjerenje uključuje trošak vezivanja i vraćanja afiniteta.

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
g++ -O2 -std=c++17 -fno-tree-vectorize -fopenmp -o mapper mapper.cpp
g++ -O2 -std=c++17 -fopenmp -o gen_data gen_data.cpp
g++ -O2 -std=c++17 -fno-tree-vectorize -o test_align test_align.cpp
```

[Zajednički test i mjerenja](../../scripts/) · [Rezultati](../../04_Rezultati/)
