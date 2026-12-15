# 04 · Rezultati mjerenja

## Sekvencijalna implementacija · Microarchitecture Exploration

Na skupu `big` (50.000 readova, referenca od 5.000.000 baza) jedan prolaz optimizovane verzije trajao je **2,241 s**, a početne verzije **131,213 s**. Omjer izmjerenih vremena iznosi **58,55×**, što odgovara smanjenju trajanja za **98,29%**.

![Trajanje jednog prolaza početne i optimizovane verzije](Grafikoni/VTune-Sekvencijalna.svg)

| Verzija | Zagrijavanja | Mjerena mapiranja | VTune Elapsed Time |
|---|---:|---:|---:|
| [Početna](../01_Pocetna_implementacija/) | 0 | 1 | 131,213 s |
| [Optimizovana](../02_Sekvencijalne_optimizacije/Optimizacije/) | 0 | 1 | 2,241 s |
| Optimizovana | 1 | 5 | 10,464 s |

Ubrzanje je izračunato iz prva dva pokretanja. Svaka vrijednost predstavlja trajanje cijelog procesa. Treće pokretanje uključuje šest prolaza mapiranja, dok se učitavanje i indeksiranje obavljaju jednom. Za poređenje s paralelnim verzijama broj prolaza je usklađen, ali se razlikuje vrsta VTune analize.

### Šta se promijenilo u jednom prolazu

| Metrika | Početna | Optimizovana |
|---|---:|---:|
| Broj završenih instrukcija (milijarde) | 510,08 | 12,62 |
| Ciklusi po instrukciji (CPI) | 0,838 | 0,653 |
| Retiring na P-jezgrama | 17,8% | 26,2% |
| Front-End Bound na P-jezgrama | 38,1% | 17,2% |
| Bad Speculation na P-jezgrama | 33,4% | 28,1% |
| Back-End Bound na P-jezgrama | 10,6% | 28,5% |

Početna verzija izvršila je 40,42 puta više instrukcija. Optimizovana verzija filtrira kandidate i ograničava računanje na traku Smith–Waterman matrice. Izmjereno ubrzanje tako obuhvata i smanjenje količine posla.

[CSV s tri sekvencijalna mjerenja](Sekvencijalni/VTune-Sekvencijalna.csv) sadrži vrijednosti iz VTune sažetaka. Prazna polja označavaju metrike koje nisu vidljive u dostavljenom prikazu.

## OpenMP i OpenMP + SIMD · Threading

### Uslovi testiranja za svih 14 konfiguracija

Svako pokretanje programa obuhvata **1 prolaz za zagrijavanje i 5 mjerenih ponavljanja**, ukupno **6 prolaza mapiranja** istog skupa podataka.

| Postavka | Vrijednost |
|---|---|
| Skup podataka | `big` · 50.000 readova |
| Argumenti mappera | `--warmup 1 --repeat 5` |
| Analiza u Intel VTuneu | [Threading](../Dokumentacija/VTune/) |
| Vrijeme na grafikonu i u tabeli | *Elapsed Time* cijelog pokretanja, uključujući zagrijavanje, svih pet mjerenih prolaza, učitavanje, indeksiranje i ispis |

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

[CSV s podacima iz 14 VTune sažetaka](Poredjenja/VTune-Threading.csv) bilježi ukupno vrijeme procesa, efektivnu iskorištenost i prosječan broj efektivno aktivnih logičkih procesora. Najkraće zabilježeno vrijeme bilo je 1,475 s za OpenMP + SIMD sa 12 niti. Jednonitna vremena na P-jezgrama znatno odstupaju i treba ih ponoviti prije zaključka o ubrzanju.

## Provjera mapiranja

[Sačuvani TSV izlazi](Sekvencijalni/) sadrže rezultate po readu. Za skup big skripta provjerava [referentni izlaz](Sekvencijalni/big.tsv). Novi izlazi iz testova čuvaju se lokalno u `build/`, a ponovljeni PowerShell eksperimenti u `04_Rezultati/Lokalno/`.
