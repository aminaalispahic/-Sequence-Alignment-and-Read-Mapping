# 04 · Rezultati mjerenja

## Profiliranje pomoću VTunea

![Vrijeme izvršavanja u sekundama po broju niti i vrsti jezgara](Grafikoni/VTune-Threading.svg)

| Dostupna jezgra | Niti | OpenMP (s) | OpenMP + SIMD (s) |
|---|---:|---:|---:|
| Sva | 1 | 9,976 | 3,908 |
| Sva | 2 | 8,403 | 3,439 |
| Sva | 4 | 4,998 | 2,054 |
| Sva | 12 | 2,245 | 1,475 |
| P | 1 | 25,021 | 7,841 |
| P | 2 | 10,332 | 3,744 |
| P | 4 | 6,128 | 2,330 |

[CSV s podacima iz 14 VTune sažetaka](Poredjenja/VTune-Threading.csv) bilježi ukupno vrijeme procesa, efektivnu iskorištenost i prosječan broj efektivno aktivnih logičkih procesora. [Postavke mjerenja](../Dokumentacija/VTune/) uključuju zagrijavanje i pet ponavljanja. Najkraće zabilježeno vrijeme bilo je 1,475 s za OpenMP + SIMD sa 12 niti. Jednonitna vremena na P-jezgrama znatno odstupaju i treba ih ponoviti prije zaključka o ubrzanju.

## Provjera mapiranja

[Sačuvani TSV izlazi](Sekvencijalni/) sadrže rezultate po readu. Za skup big skripta provjerava [referentni izlaz](Sekvencijalni/big.tsv). Novi izlazi iz testova čuvaju se lokalno u `build/`, a ponovljeni PowerShell eksperimenti u `04_Rezultati/Lokalno/`.
