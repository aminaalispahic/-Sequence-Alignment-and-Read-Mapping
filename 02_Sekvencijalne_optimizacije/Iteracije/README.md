# Iteracije Smith–Waterman mappera

V0 je početna verzija sa profiliranjem, a **V11 je završna sekvencijalna implementacija**. Izvorni kod, testovi, generator, Makefile, Python skripta i README u V11 odgovaraju fajlovima iz [Optimizacije](../Optimizacije/). Ulazi, raniji rezultati, izvršni fajlovi i lokalne postavke editora nisu duplicirani.

## Razvoj implementacije

| Verzija | Glavna promjena |
|---|---|
| V0 | Profiliranje početnog mappera i kontrolna suma |
| V1 | Pogled na referentnu regiju bez kopiranja podstringa |
| V2 | Dva reda skorova i ponovna upotreba memorije za poravnanje |
| V3 | Kodirane baze i zajednički nizovi za readove i obrnute komplemente |
| V4 | Direktni indeks k-mera |
| V5 | Prvo računanje skora, zatim rekonstrukcija odabranih poravnanja |
| V6 | Smith–Waterman u traci oko procijenjene dijagonale |
| V7 | Filtriranje kandidata prema relativnom broju glasova |
| V8 | Unaprijed učitani dijelovi indeksa i radni nizovi za traženje kandidata |
| [V9](V9/) | Organizacija podataka, izgradnja indeksa i traženje kandidata iz završne verzije |
| [V10](V10/) | Poravnanje, odabir najboljeg pogotka i testovi iz završne verzije |
| [V11](V11/) | Završni program sa zagrijavanjem, ponavljanjima i medijanom |

V9–V11 su naknadno sastavljene da pokažu prijelaz od V8 do postojeće verzije iz foldera `Optimizacije`. Svaki korak se može zasebno kompajlirati. Redoslijed prikazuje razvoj koda i ne podrazumijeva da je svaki korak brži.

### Šta se mijenja nakon V8

- [V8 → V9](Diffs/V8-V9.diff) uvodi niz bajtova za baze, 32-bitne početke readova i direktni indeks s odvojenim nizom za popunjavanje. Podržano je `1 ≤ k ≤ 13`. Obrnuti komplement računa se tokom mapiranja. Traženje kandidata koristi pomoćne nizove `thread_local`, dok poravnanje i izbor pogotka ostaju iz V8.
- [V9 → V10](Diffs/V9-V10.diff) preuzima završne `align.hpp` i `mapper.hpp`. Funkcije za poravnanje koriste pokazivače i dužine, a pomoćna memorija se ponovo koristi. Opcija `--score-first 1` zadržava računanje skora prije rekonstrukcije kada postoji više kandidata. V10 zadržava način mjerenja iz V8.
- [V10 → V11](Diffs/V10-V11.diff) mijenja glavni program i prateće alate. V11 koristi `--warmup` i `--repeat`, ispisuje kontrolnu sumu i piše TSV. Opcija `--profile` iz V0–V10 ovdje nema učinka. Primjer iz `demo.cpp` ostaje dostupan u V10.

## Provjera završnih iteracija

Iz foldera `iteracije` pokrenuti Python 3 i g++ s podrškom za C++17:

```powershell
python .\provjeri_iteracije.py --datasets big --rounds 1
python .\provjeri_iteracije.py
```

Prva komanda je kratka provjera. Druga obuhvata skupove `big`, `tesko` i `ecoli_sim` iz `../../data`. Skripta provjerava podudaranje fajlova V11 s referencom, kompajlira pet mappera i izvršava testove poravnanja V9–V11. Svaki TSV se poredi pomoću SHA-256, uključujući smjer, poziciju, skor, CIGAR i status.

Nakon jednog zagrijavanja po verziji i skupu slijedi pet krugova sa rotacijom redoslijeda. Svako pokretanje obavlja jedno mapiranje s ispisom TSV-a. Medijan se računa iz trajanja cijelog procesa jer se priprema obrnutog komplementa od V9 mjeri u drugoj fazi. Provjera TSV-a i kompajliranje su izvan mjerenja.

## Ulazni podaci

Kao radni direktorij koristiti direktorij izabrane verzije, npr. `Iteracije/V11`. Zajednički skup `big` je u `../../../data/big`. Primjer za ručno pokretanje iz V11:

```powershell
$env:Path = 'C:\msys64\ucrt64\bin;' + $env:Path
g++ -O2 -std=c++17 -fno-tree-vectorize mapper.cpp -o mapper.exe
.\mapper.exe --ref ../../../data/big/big_ref.fa --reads ../../../data/big/big_reads.fq --out "$env:TEMP/V11.tsv" --warmup 1 --repeat 5
```

## Kompajliranje na Windowsu

Otvoriti PowerShell u direktoriju verzije. Primjer za V1:

```powershell
$env:Path = 'C:\msys64\ucrt64\bin;' + $env:Path
g++ -O2 -fno-reorder-functions -gcodeview -std=c++17 -o mapper_V1_pdb.exe mapper.cpp "-Wl,--pdb=mapper_V1_pdb.pdb"
```

Koristiti isti skup zastavica za sve verzije u jednom poređenju. Za drugu verziju promijeniti naziv izvršnog fajla i PDB-a. Oba fajla ostaviti zajedno. Generator, demo i test poravnanja kompajliraju se zasebno jer imaju vlastiti main.

## Profiliranje u Intel VTuneu

U VTuneu odabrati Microarchitecture Exploration, Detailed i interval uzorkovanja 1 ms. Po verzijama koristiti sljedeće argumente:

- V0–V5: `--ref ../../../data/big/big_ref.fa --reads ../../../data/big/big_reads.fq --profile 1`
- V6: `--ref ../../../data/big/big_ref.fa --reads ../../../data/big/big_reads.fq --profile 1 --band 12`
- V7–V10: `--ref ../../../data/big/big_ref.fa --reads ../../../data/big/big_reads.fq --profile 1 --band 12 --rel-votes 0.5`
- V11: `--ref ../../../data/big/big_ref.fa --reads ../../../data/big/big_reads.fq --out V11.tsv --warmup 0 --repeat 1`

Za direktno poređenje ukupnog vremena uključiti TSV u svim verzijama. U V0–V10 zamijeniti `--profile 1` sa `--profile 0 --out rezultat.tsv`. Postojeći sažeti izvještaj i skripta `provjeri_sw_bafere.ps1` odnose se na ranije iteracije V0–V8.

## Izvorne izmjene i rezultati

[original-V0-profile.diff](Diffs/original-V0-profile.diff) prikazuje uvođenje profilnog režima u početnu verziju. Ostali diff fajlovi porede susjedne verzije. Kompajlirani fajlovi, sirovi VTune rezultati i lokalni ulazi čuvaju se izvan Git historije.
