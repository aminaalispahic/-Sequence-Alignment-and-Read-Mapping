# Sequence Alignment i Read Mapping

Projekat iz predmeta **Paralelni računarski sistemi**. Implementiran je read mapper zasnovan na
k-mer indeksu i Smith-Waterman poravnanju. Serijska verzija je prvo optimizovana, a zatim
ubrzana paralelizacijom (OpenMP) i vektorizacijom (SIMD). GPU verzija (CUDA) je u planu.

## Vodič kroz projekat

| Faza | Šta pogledati |
|---|---|
| [01 · Početna implementacija](01_Pocetna_implementacija/) | Sortirani indeks i puna matrica za svaku kandidatsku regiju |
| [02 · Sekvencijalne optimizacije](02_Sekvencijalne_optimizacije/) | [Iteracije V0–V11](02_Sekvencijalne_optimizacije/Iteracije/) i [finalna referenca](02_Sekvencijalne_optimizacije/Optimizacije/) |
| [03 · Paralelizacija](03_Paralelizacija/) | [SIMD](03_Paralelizacija/SIMD/), [OpenMP](03_Paralelizacija/OpenMP/) i [OpenMP + SIMD](03_Paralelizacija/OpenMP_SIMD/) |
| [04 · Rezultati](04_Rezultati/) | Mjerenja po verziji, broj niti, poređenje jezgara i grafikoni |
| [Dokumentacija](Dokumentacija/) | Plan, literatura, izvještaji i postavke za Intel VTune |
| [Vizualizacija](Vizualizacija/) | [Interaktivna prezentacija](Vizualizacija/sequence-alignment-presentation-optimized/) (pokretanje: `npm install` i `npm run dev`) i [video prikaz](Vizualizacija/vizualizacija.mp4) |

[Finalni izvještaj za prvi dio projekta](Dokumentacija/Finalni%20izvje%C5%A1taj%20za%20prvi%20dio%20projekta.pdf)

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

## Šta program radi

Za svaki kratki DNK read (očitanje, obično ~150 baza) program traži gdje se nalazi u dugom
referentnom genomu. Readovi mogu sadržavati zamjene, umetanja i brisanja baza, pa se ne traži
tačno poklapanje, nego najbolje lokalno poravnanje.

Ulazi su u zajedničkom folderu [data](data/).

- **referentni genom** u FASTA formatu (ime sekvence i niz baza A, C, G, T);
- **readovi** u FASTQ formatu (uz svaku bazu je i ocjena kvaliteta, koju mapper ne koristi).

Izlaz je **TSV tabela** s jednim redom po readu:

| Kolona | Značenje |
|---|---|
| `read_id` | ime reada |
| `strand` | lanac: `+` original, `-` reverzni komplement |
| `pos` | početna pozicija u genomu (od 0) |
| `score` | Smith-Waterman skor |
| `cigar` | opis poravnanja, npr. `3S145M2S` |
| `status` | `mapped`, `ambiguous` ili `unmapped` |

## Kako radi seed-and-extend

Pokretanje Smith-Watermana nad cijelim genomom za svaki read bilo bi presporo. Zato program
prvo brzo nađe nekoliko mogućih mjesta, a precizno poravnanje radi samo na njima.

1. **Indeks.** Genom se jednom podijeli na k-mere (podrazumijevano k = 12). Svaka baza se kodira
   s 2 bita, pa je k-mer broj od 0 do 4^k − 1. Indeks je direktna tabela: niz `offs` za svaki
   k-mer pokazuje gdje u nizu `pos` počinje spisak njegovih pozicija u genomu. Traženje svih
   pojavljivanja k-mera traži samo dva čitanja iz memorije.
2. **Seeding.** Za oba lanca reada traže se njegovi k-meri u indeksu. Svaki pogodak na poziciji
   `p` u genomu, za k-mer na poziciji `offset` u readu, glasa za dijagonalu `d = p − offset`
   (mjesto gdje read počinje). Preskaču se k-meri koji se u genomu javljaju prečesto (`max-occ`).
   Bliske dijagonale se grupišu (`margin`), pa i read s manjim umetanjem ili brisanjem ostaje u
   jednoj grupi. Zadržavaju se grupe s dovoljno glasova (`min-votes`, `max-cand`), a zatim samo
   kandidati s najmanje `rel-votes` glasova najboljeg kandidata.
3. **Extension.** Za svakog kandidata uzima se isječak genoma `[d − margin, d + dužina_reada + margin]`
   i nad njim pokreće banded Smith-Waterman. Bodovanje: +3 poklapanje, −3 nepoklapanje, −2 praznina.
   Ako ima više kandidata, za sve se prvo računa samo skor, a traceback i CIGAR samo za najboljeg.
4. **Odluka.** Ako najbolji skor ne dostiže prag (`min-score` · dužina_reada · 3), read je `unmapped`.
   Inače je `mapped`, osim ako postoji jednako dobar pogodak na drugom lancu ili udaljenom mjestu.
   Tada je `ambiguous`.

## Optimizacija serijske verzije

Serijska verzija je optimizovana prema preporukama s Laba 1 i služi kao osnova za sve
paralelne verzije:

- **Release build** (`-O2`, GCC ili Clang): MSVC ne podržava potrebne optimizacije jednako dobro.
- **`-fno-tree-vectorize`:** automatska vektorizacija je isključena, da serijska verzija bude pošten
  osnov za poređenje sa SIMD, OpenMP i CUDA verzijama.
- **SoA raspored readova:** sve baze svih readova su u jednom nizu, uz niz početaka, umjesto
  `vector<string>`. Pristup memoriji je sekvencijalan.
- **Baze se kodiraju jednom** (A=0, C=1, G=2, T=3, N=4), pri učitavanju, pa se u petljama ne
  pretvaraju ponovo. K-mer se direktno pretvara u indeks tabele, a komplement baze je `3 − b`.
- **Indeks kao direktna tabela** (brojanje + prefiksna suma, bez sortiranja): traženje k-mera traži
  dva čitanja iz memorije, umjesto binarne pretrage kroz sortiran niz.
- **Seeding u tri prolaza sa softverskim prefetchom:** prvo se izračunaju svi k-meri reada i njihovi
  unosi u indeksu unaprijed zatraže (`__builtin_prefetch`), zatim se pročitaju i zatraže pozicije,
  pa se računaju dijagonale. Procesor tako čeka na više pristupa memoriji istovremeno, a ne jedan po jedan.
- **Relativni prag glasova** (`--rel-votes 0.5`): pravo mjesto reada skupi mnogo više glasova od
  slučajnih pogodaka, pa se lažni kandidati odbacuju prije skupog poravnanja.
- **Banded Smith-Waterman** (`--band 12`): računaju se samo ćelije u traci širine 2·band + 1 oko
  očekivane dijagonale, a od matrice skorova H čuvaju se samo dva reda. Radni skup stane u L1 keš.
- **Traceback samo za najboljeg kandidata** (`--score-first 1`): za ostale kandidate računa se samo skor.
- **`thread_local` pomoćni nizovi, bez `substr` kopija:** nema alokacija memorije po readu,
  a kod je odmah spreman za više niti.
- **Pouzdano mjerenje:** faza mapiranja se ponavlja (`--warmup`, `--repeat`) i prikazuje se medijan,
  a checksum rezultata sprečava da kompajler izbaci posao kao nepotreban.

Unutrašnja petlja Smith-Watermana se ne vektorizuje automatski, jer `cur[j]` zavisi od `cur[j-1]`
(kompajler javlja `possible dependence` uz `-fopt-info-vec-missed`). To je riješeno tek u SIMD verziji,
vektorizacijom preko više readova.

Ponašanje bez ovih algoritamskih optimizacija može se dobiti opcijama
`--band -1 --rel-votes 0 --score-first 0` (puni SW, bez relativnog praga, traceback za sve kandidate).

Traka i relativni prag glasova mogu promijeniti rezultat u odnosu na početnu verziju.

## Paralelizacija (OpenMP)

Readovi su međusobno nezavisni, pa ih više niti može obrađivati istovremeno.

- **Mapiranje:** `#pragma omp parallel` pravi tim niti, a `#pragma omp for schedule(guided)`
  dijeli posao. Uz `guided` nit uzima komad posla i, kad ga završi, sljedeći. Komadi su na početku
  veliki, a pred kraj sve manji, pa na hibridnom procesoru brža i sporija jezgra završavaju zajedno.
- **Bez utrke podataka:** uz `default(none)` za svaku varijablu je eksplicitno navedeno da li je
  zajednička (`shared`) ili svaka nit ima svoju kopiju (`firstprivate`). Svaka nit broji statistiku
  u svojoj lokalnoj strukturi i dodaje je u zajedničku samo jednom, na kraju, u imenovanoj kritičnoj
  sekciji (`#pragma omp critical(statistika)`). Rezultat svakog reada upisuje se na njegovo mjesto
  u unaprijed alociranom nizu, pa niti ne pišu na isto mjesto.
- **Paralelna izgradnja indeksa:** svaka nit je zadužena za svoj opseg k-mera. Čita cijeli genom,
  ali broji i upisuje samo svoje k-mere. Nakon brojanja niti se sinhronizuju (`barrier`), jedna nit
  (`single`) odredi gdje u nizu pozicija počinje dio svake niti, a zatim svaka nit popunjava svoj dio.
- `omp_set_dynamic(0)` osigurava da OpenMP koristi tačno zadani broj niti.

## Vektorizacija (SIMD)

Unutar jednog Smith-Waterman poravnanja svaka ćelija zavisi od prethodne u istom redu, pa se jedna
matrica ne može vektorizovati. Zato je primijenjena **inter-sequence** vektorizacija: ista ćelija
računa se istovremeno za više različitih readova.

- Readovi se obrađuju u **paketima od 16**. AVX2 registar ima 256 bita, a skor se čuva kao
  `int16_t` (16 bita), pa jedan registar drži skorove 16 readova.
- Za svaki read u paketu prvo se radi seeding. Readovi s jednim kandidatom idu u vektorizovano
  poravnanje, a ostali (rijetki) običnim, skalarnim putem.
- Baze 16 readova i njihovih isječaka genoma slažu se u SoA raspored: i-te baze svih 16 readova
  stoje jedna do druge u memoriji, pa ih jedna instrukcija učita odjednom.
- Petlja preko 16 readova označena je sa `#pragma omp simd` i napisana **bez grananja**:
  umjesto `if` i `?:` koriste se maske 0/1 (npr. `s = mismatch + jednako · (match − mismatch)`),
  jer svih 16 traka mora izvršavati iste instrukcije.
- Readovi različite dužine u istom paketu dopunjuju se oznakom praznog mjesta, čije ćelije daju skor 0.
- Traceback i CIGAR rade se za svaki read posebno.

Prevodi se uz `-march=native` (AVX2 instrukcije procesora) i `-fopenmp-simd`. Automatska
vektorizacija ostaje isključena, pa se vektorizuje samo označena petlja.

## OpenMP + SIMD

Oba pristupa rade zajedno, na dva nivoa:

- **OpenMP:** niti dijele pakete od 16 readova (`schedule(guided)`);
- **SIMD:** unutar paketa nit računa Smith-Waterman za svih 16 readova odjednom.

## Izvršavanje na P-jezgrima

Hibridni Intel procesori imaju brza P-jezgra (s hyperthreadingom) i sporija E-jezgra. Kad niti rade
na obje vrste, vrijeme izvršavanja zavisi od toga gdje ih operativni sistem rasporedi, od režima
napajanja i od temperature. Za stabilna i uporediva mjerenja OpenMP verzije na Windowsu:

- preko Windows API-ja detektuju koja su jezgra P-jezgra i ograničavaju proces na njihove logičke
  procesore (`--cores p`, podrazumijevano na Windowsu);
- broj niti ograničavaju na broj tih logičkih procesora, uz mogućnost zadavanja manjeg broja pomoću `OMP_NUM_THREADS`;
- uz `--pin 1` vezuju svaku nit za tačno određen logički procesor, prvo po jednu nit na svako
  fizičko P-jezgro, pa na preostale;
- uz `--cores all` rade bez ograničenja, na svim jezgrima.

Vektorizovani kod se time ne mijenja. Na P-jezgrima se 256-bitne AVX2 instrukcije izvršavaju u
punoj širini, dok ih E-jezgra interno dijele na dvije 128-bitne polovine.

## Prevođenje pojedinačne verzije

Potreban je **g++ (GCC)** s podrškom za C++17 i OpenMP. MSVC nije podržan.
Na Windowsu se koristi [MSYS2](https://www.msys2.org/) UCRT64, a OpenMP biblioteka se instalira posebno:

```bash
pacman -S mingw-w64-ucrt-x86_64-gcc mingw-w64-ucrt-x86_64-libgomp
```

Iz korijena projekta prvo pređite u folder odabrane verzije. Primjer za OpenMP + SIMD

```powershell
cd 03_Paralelizacija/OpenMP_SIMD
```

Sljedeće komande koriste lokalni Makefile te verzije. Na Windowsu koristite `mingw32-make` umjesto `make`.

```
make            # mapper, gen_data i test_align
make -B         # prevodi sve ponovo
make test       # testovi poravnanja
```

Ili ručno, npr. za OpenMP + SIMD verziju:

```
g++ -O2 -std=c++17 -fno-tree-vectorize -fopenmp -march=native -o mapper mapper.cpp
g++ -O2 -std=c++17 -fopenmp -o gen_data gen_data.cpp
g++ -O2 -std=c++17 -fno-tree-vectorize -o test_align test_align.cpp
```

## Testni primjer

Program `gen_data` pravi sintetički genom i iz njega izrezuje readove na nasumičnim pozicijama,
uz simulirane greške (zamjene, umetanja i brisanja baza) i nasumičan lanac. Prava pozicija i lanac
zapisani su u imenu svakog reada (`read_7|pos=1043211|strand=-`), pa mapper sam računa tačnost.

Mali primjer (genom od milion baza, 10.000 readova):

```
make demo
```

Za ručno pokretanje prvo napravite lokalne foldere za generisani primjer.

```
make dirs
./gen_data --ref-len 1000000 --reads 10000 --out data/sim
./mapper --ref data/sim_ref.fa --reads data/sim_reads.fq --out results/sim.tsv
```

Veći primjer, s mjerenjem vremena (genom od 5 miliona baza, 50.000 readova, 5 mjerenja uz 1 zagrijavanje):

```
make bench
```

Folderi `data/` i `results/` prave se automatski.

## Pokretanje na P-jezgrima (Windows, PowerShell)

Iz foldera `03_Paralelizacija/OpenMP_SIMD` koristite zajednički skup `big`. Primjer sa dvije niti

```powershell
$env:OMP_NUM_THREADS = "2"
New-Item -ItemType Directory -Force results
```

Samo P-jezgra, raspored niti bira Windows (podrazumijevano):

```powershell
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out results/omp_simd_p.tsv --cores p --pin 0 --warmup 1 --repeat 5
```

Samo P-jezgra, svaka nit vezana za svoj logički procesor:

```powershell
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out results/omp_simd_pin.tsv --cores p --pin 1 --warmup 1 --repeat 5
```
Sva jezgra, bez ograničenja (`--pin 1` tada nije dozvoljen):

```powershell
.\mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out results/omp_simd_all.tsv --cores all --warmup 1 --repeat 5
```

Na početku ispisa program navodi logičke procesore P-jezgara (npr. `P-jezgra | logicki procesori: 0 1 2 3`),
uz `--pin 1` i raspored niti po procesorima (npr. `0->0 1->2`), a zatim stvarni broj niti (`Niti: 4`).
Ako Windows ne razlikuje klase jezgara, program prekida rad uz poruku, a tada se koristi `--cores all`.

Za mjerenja iz [pregleda rezultata](04_Rezultati/) korišteni su `--warmup 1 --repeat 5`. [Upute za VTune](Dokumentacija/VTune/) navode putanje u odnosu na izabrani radni direktorij.

## Opcije mappera

```
./mapper --ref <genom.fa> --reads <readovi.fq> [--out results/map.tsv] [opcije]
```

| Opcija | Podrazumijevano | Značenje |
|---|---|---|
| `--k` | 12 | dužina k-mera (1–13) |
| `--match`, `--mismatch`, `--gap` | 3, −3, 2 | bodovanje Smith-Watermana |
| `--band` | 12 | poluširina trake banded SW-a (−1 = cijeli prozor) |
| `--margin` | 20 | margina oko kandidata i tolerancija grupisanja dijagonala |
| `--min-votes` | 2 | najmanji broj glasova za kandidata |
| `--max-cand` | 5 | najviše kandidata po lancu |
| `--rel-votes` | 0.5 | relativni prag glasova (0 = isključeno) |
| `--max-occ` | 500 | k-meri s više pojavljivanja se preskaču |
| `--min-score` | 0.5 | najmanji skor, kao udio najboljeg mogućeg |
| `--score-first` | 1 | kod više kandidata prvo samo skor, pa traceback za najboljeg |
| `--repeat`, `--warmup` | 1, 0 | broj mjerenja i zagrijavanja faze mapiranja |
| `--tol`, `--eval` | 10, 1 | tolerancija i uključivanje provjere tačnosti |
| `--cores` | `p` (Windows) | `p` = samo P-jezgra, `all` = sva jezgra |
| `--pin` | 0 | `1` = svaka nit vezana za svoj logički procesor |

Opcije `--cores`, `--pin` i varijabla `OMP_NUM_THREADS` primjenjuju se na OpenMP i OpenMP + SIMD.

Program na kraju ispisuje broj niti, broj mapiranih readova, tačnost, vremena po fazama
(učitavanje, indeks, mapiranje, seeding, extension, ispis), GCUPS i checksum rezultata.
Uz `--repeat` veće od 1 ispisuje se medijan, minimum i maksimum vremena mapiranja.

## Provjera ispravnosti

- **Testovi poravnanja** (`make test`): banded Smith-Waterman s trakom preko cijele matrice mora
  dati isti rezultat kao puni Smith-Waterman, a skorovi se mogu porediti i s Biopython `PairwiseAligner`.
- **Isti izlaz kao serijska verzija:** paralelna i vektorizovana verzija moraju dati identičan TSV fajl.
  Kontrolna suma obuhvata poziciju i skor. Za provjeru svih šest kolona uporedite cijele fajlove.

  ```powershell
  (Get-FileHash <paralelni_rezultat>.tsv).Hash -eq (Get-FileHash <serijski_rezultat>.tsv).Hash
  ```

- **Tačnost mapiranja:** udio readova pronađenih na pravoj poziciji (uz toleranciju `--tol`).

## Savjeti za mjerenje

- Vrijeme se mjeri kao medijan više pokretanja (`--repeat 5 --warmup 1`).
- Jednonitno mjerenje na Windowsu može se zaključati na jedno P-jezgro:

  ```powershell
  $env:OMP_NUM_THREADS = "1"
  cmd /c "start /b /wait /affinity 1 mapper.exe --ref ../../data/big/big_ref.fa --reads ../../data/big/big_reads.fq --out results/s.tsv --repeat 5 --warmup 1"
  ```

- Za profiliranje u Intel VTune-u (Threading, Microarchitecture Exploration) u postavkama treba
  dodati putanju do MSYS2 biblioteka (`PATH` = `C:\msys64\ucrt64\bin`) za dinamički povezane programe. Za duža profiliranja može se koristiti `--repeat 20`.
  Pri poređenju ukupnog vremena zadržite isti broj prolaza. Hardverska mjerenja traže pokretanje VTune-a kao administrator.

  ## Vizualizacija

### Potrebno

- [Node.js](https://nodejs.org/) (verzija 18 ili novija)

### Pokretanje lokalno

```bash
cd Vizualizacija/sequence-alignment-presentation-optimized
npm install
npm run dev
```

Zatim u browseru otvorite adresu koju ispiše terminal (obično [http://localhost:port](http://localhost:port)).

### Video prikaz

Snimak vizualizacije možete pogledati ovdje: [`Vizualizacija/vizualizacija.mp4`](Vizualizacija/vizualizacija.mp4).
