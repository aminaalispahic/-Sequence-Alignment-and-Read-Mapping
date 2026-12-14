# Sequence Alignment and Read Mapping

Projekat iz predmeta **Paralelni računarski sistemi**. Program pronalazi položaj kratkih DNK očitanja (readova) u referentnoj sekvenci. K-meri glasaju za moguće lokacije na oba lanca, a Smith–Waterman određuje najbolje lokalno poravnanje unutar odabranih regija.

## Vodič kroz projekat

| Faza | Šta pogledati |
|---|---|
| [01 · Početna implementacija](01_Pocetna_implementacija/) | Sortirani indeks i puna matrica za svaku kandidatsku regiju |
| [02 · Sekvencijalne optimizacije](02_Sekvencijalne_optimizacije/) | [Iteracije V0–V11](02_Sekvencijalne_optimizacije/Iteracije/) i [finalna referenca](02_Sekvencijalne_optimizacije/Optimizacije/) |
| [03 · Paralelizacija](03_Paralelizacija/) | [SIMD](03_Paralelizacija/SIMD/), [OpenMP](03_Paralelizacija/OpenMP/) i [OpenMP + SIMD](03_Paralelizacija/OpenMP_SIMD/) |
| [04 · Rezultati](04_Rezultati/) | Mjerenja po verziji, broj niti, poređenje jezgara i grafikoni |
| [Dokumentacija](Dokumentacija/) | Plan, literatura, izvještaji i postavke za Intel VTune |

## Prvo pokretanje

Iz korijena repozitorija pokrenuti sljedeće komande. Potrebni su Python 3.9+ i GCC s podrškom za C++17 i OpenMP. U PowerShellu skripta automatski traži GCC i u `C:\msys64\ucrt64\bin`.

```powershell
python scripts/prs.py test --cores all
python scripts/prs.py bench --dataset big --threads 4 --cores all
```

Prva komanda kompajlira svih pet verzija, pokreće testove poravnanja i poredi TSV izlaze na 257 sintetičkih readova bez grešaka. Druga poredi četiri optimizovane verzije na istom ulazu, uz jedno zagrijavanje i pet mjerenja mapiranja. Izvršni fajlovi i novi TSV izlazi idu u lokalni `build/`.

Za Windows s prepoznatim P-jezgrama ponoviti eksperiment sa i bez vezivanja niti.

```powershell
python scripts/prs.py bench --dataset big --threads 2 --cores p --pin 0
python scripts/prs.py bench --dataset big --threads 2 --cores p --pin 1
```

Broj niti i afinitet primjenjuju se samo na OpenMP varijante. [Upute za testiranje](scripts/) opisuju pojedinačne komande i uslove poređenja.

## Ulazi i izlazi

Svi mapperi mogu koristiti zajedničke parove FASTA/FASTQ iz [data](data/). Svaki red TSV izlaza sadrži `read_id`, `strand`, `pos` (od nule), `score`, `cigar` i `status`. Izlaze treba porediti prije mjerenja ubrzanja. Traka i relativni prag glasova mogu promijeniti rezultat u odnosu na početnu verziju.
