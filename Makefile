# Iz korijena projekta. Na Windowsu koristiti mingw32-make ili direktno Python.
ifeq ($(OS),Windows_NT)
PYTHON ?= python
else
PYTHON ?= python3
endif

.PHONY: all build test bench iterations
all: build

build test bench:
	$(PYTHON) scripts/prs.py $@ $(ARGS)

iterations:
	$(PYTHON) 02_Sekvencijalne_optimizacije/Iteracije/provjeri_iteracije.py $(ARGS)
