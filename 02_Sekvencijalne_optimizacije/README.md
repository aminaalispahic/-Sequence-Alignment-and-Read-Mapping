# 02 · Sekvencijalne optimizacije

[Iteracije](Iteracije/) prikazuju razvoj od V0 do V11. U [Diffs](Iteracije/Diffs/) su izmjene između susjednih verzija. [Optimizacije](Optimizacije/) je sekvencijalna referenca za poređenje s paralelnim implementacijama. V11 sadrži isti kod i prateće alate.

Za provjeru iz korijena repozitorija pokrenuti

```powershell
python 02_Sekvencijalne_optimizacije/Iteracije/provjeri_iteracije.py --datasets big --rounds 1
```

Skripta provjerava podudaranje V11 s folderom Optimizacije i poredi kompletne izlaze od V8 nadalje. Pri poređenju V8 i V11 treba mjeriti cijeli proces jer se priprema obrnutog komplementa od V9 obavlja u fazi mapiranja.

Izvorni [izvještaj za V0–V8](../Dokumentacija/Izvjestaji/) ostaje dostupan. Lokalni Makefile u V11 i Optimizacije ima zaseban primjer koji generiše podatke. Za poređenje na zajedničkim ulazima koristiti [skriptu iz korijena](../scripts/).
