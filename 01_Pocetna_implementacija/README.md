# 01 · Početna implementacija

[mapper.cpp](mapper.cpp) obrađuje readove redom. [mapper.hpp](mapper.hpp) pretražuje sortirani indeks, a [align.hpp](align.hpp) računa punu matricu za svaki prozor kandidata. Ova verzija nema opcije `--band`, `--rel-votes`, `--warmup` i `--repeat`.

Iz korijena repozitorija nakon `python scripts/prs.py test --cores all` može se ponoviti samo početni mapper.

```powershell
.\build\Pocetna.exe --ref build/demo_ref.fa --reads build/demo_reads.fq --out build/pocetna.tsv
```

Sljedeća faza je [sekvencijalna optimizacija](../02_Sekvencijalne_optimizacije/).
