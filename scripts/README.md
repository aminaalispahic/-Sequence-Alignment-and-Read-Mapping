# Komande iz korijena repozitorija

| Komanda | Namjena |
|---|---|
| `python scripts/prs.py build` | Kompajlira pet mappera u build |
| `python scripts/prs.py test --cores all` | Provjerava poravnanje i poredi mali primjer na svih pet verzija |
| `python scripts/prs.py bench --dataset tesko --cores all --threads 4` | Mjeri Optimizacije, SIMD, OpenMP i OpenMP_SIMD i poredi izlaze |
| `python scripts/prs.py bench --dataset big --cores p --threads 2 --pin 1` | Windows, dvije niti na P-jezgrama u OpenMP verzijama |
| `python 02_Sekvencijalne_optimizacije/Iteracije/provjeri_iteracije.py` | Provjerava V8–V11 i Optimizacije |

Alternativno koristiti korijenski Makefile sa ciljevima `build`, `test`, `bench` i `iterations`. Primjer je `make bench ARGS="--dataset big --threads 4 --cores all"`. Na Windowsu se može koristiti `mingw32-make`. Na računaru bez hibridnih jezgara zadati `--cores all`.

Za poređenje brzine koristiti medijan stavke **mapiranje**. Svaki poziv skripte ponovo kompajlira odabrane verzije. Priprema programa i provjera izlaza ne ulaze u vrijeme mapiranja. Izlazi u `build/` za isti skup i verziju prepisuju se pri sljedećem pokretanju.

## Raniji eksperimenti

- [Test-P-jezgra.ps1](Test-P-jezgra.ps1) ponavlja poređenje svih jezgara i P-jezgara na testnom i5-1235U bez pinovanja.
- [Test-V8-Optimizacije.ps1](Test-V8-Optimizacije.ps1) poredi trajanje procesa V8 i Optimizacije.

PowerShell skripte upisuju rezultate u lokalni `04_Rezultati/Lokalno/`. Pokrenuti ih pojedinačno iz PowerShella 7, bez drugih mjerenja u pozadini.
