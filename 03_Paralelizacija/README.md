# 03 · Paralelizacija i vektorizacija

| Implementacija | Raspodjela rada | Poravnanje |
|---|---|---|
| [SIMD](SIMD/) | Jedna nit | Paketi do 16 nezavisnih poravnanja |
| [OpenMP](OpenMP/) | Niti dobijaju readove pomoću `schedule(guided)` | Skalarno |
| [OpenMP + SIMD](OpenMP_SIMD/) | Niti dobijaju pakete pomoću `schedule(guided)` | Vektorski za pogodne kandidate |

Obje OpenMP verzije paralelizuju i izgradnju indeksa. Na Windowsu dijele [detekciju P-jezgara i vezivanje niti](cpu_topology.hpp).

| Argumenti | Ponašanje |
|---|---|
| `--cores all --pin 0` | Windows zadržava naslijeđeni afinitet procesa |
| `--cores p --pin 0` | Windows bira raspored unutar P-jezgara |
| `--cores p --pin 1` | Najprije jedna nit po fizičkom P-jezgru, zatim ostale hardverske niti |

Na Intel Core i5-1235U ispitane su 1, 2 i 4 niti na P-jezgrama te dodatno 12 niti uz sva jezgra. Veličina tima na P-jezgrama ograničena je brojem dostupnih logičkih procesora. Za kontrolu provjeriti ispis `Niti` i uz pinovanje ispis `nit -> CPU`.

[Postavke za VTune](../Dokumentacija/VTune/) · [Mjerenja](../04_Rezultati/)
