"""Kompajliranje, provjera i mjerenje iz jednog radnog direktorija."""
import argparse
import hashlib
import os
from pathlib import Path
import shutil
import subprocess
import time

ROOT = Path(__file__).resolve().parents[1]
BUILD = ROOT / "build"
PAR = ROOT / "03_Paralelizacija"
SER = ROOT / "02_Sekvencijalne_optimizacije" / "Optimizacije"
SOURCES = {
    "Pocetna": ROOT / "01_Pocetna_implementacija",
    "Optimizacije": SER,
    "SIMD": PAR / "SIMD",
    "OpenMP": PAR / "OpenMP",
    "OpenMP_SIMD": PAR / "OpenMP_SIMD",
}
FLAGS = {
    "SIMD": ["-fopenmp-simd", "-march=native"],
    "OpenMP": ["-fopenmp"],
    "OpenMP_SIMD": ["-fopenmp", "-march=native"],
}


def build(name, source, flags=()):
    exe = BUILD / (name + (".exe" if os.name == "nt" else ""))
    cmd = [os.environ.get("CXX", "g++"), "-std=c++17", "-O2", "-fno-tree-vectorize",
           "-Wall", "-Wextra", *flags, str(source), "-o", str(exe)]
    print("Kompajliranje:", name, flush=True)
    subprocess.run(cmd, check=True)
    return exe


def run(exe, *args):
    print(exe.name, *args, flush=True)
    for attempt in range(4):
        try:
            subprocess.run([str(exe), *map(str, args)], cwd=ROOT, check=True)
            return
        except PermissionError:
            if os.name != "nt" or attempt == 3:
                raise
            time.sleep(1)


def compare(output, expected):
    if hashlib.sha256(output.read_bytes()).digest() != hashlib.sha256(expected.read_bytes()).digest():
        raise SystemExit(f"TSV se razlikuje: {output} i {expected}")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("action", choices=["build", "test", "bench"])
    parser.add_argument("--dataset", choices=["big", "tesko", "ecoli_sim"], default="big")
    parser.add_argument("--threads", type=int, default=2)
    parser.add_argument("--cores", choices=["all", "p"], default="p" if os.name == "nt" else "all")
    parser.add_argument("--pin", choices=["0", "1"], default="0")
    parser.add_argument("--repeat", type=int, default=5)
    args = parser.parse_args()
    if min(args.threads, args.repeat) < 1:
        parser.error("Broj niti i ponavljanja mora biti pozitivan.")
    if args.pin == "1" and args.cores != "p":
        parser.error("--pin 1 zahtijeva --cores p.")
    if args.cores == "p" and os.name != "nt":
        parser.error("--cores p je dostupan samo na Windowsu.")
    if os.name == "nt" and not shutil.which("g++"):
        os.environ["PATH"] = r"C:\msys64\ucrt64\bin" + os.pathsep + os.environ["PATH"]
    BUILD.mkdir(exist_ok=True)
    os.environ["OMP_NUM_THREADS"] = str(args.threads)
    programs = {v: build(v, path / "mapper.cpp", FLAGS.get(v, []))
                for v, path in SOURCES.items() if args.action != "bench" or v != "Pocetna"}
    if args.action == "build":
        return
    if args.action == "test":
        run(build("test_align", SER / "test_align.cpp"))
        prefix = BUILD / "demo"
        run(build("gen_data", SER / "gen_data.cpp"), "--ref-len", 30000, "--reads", 257,
            "--sub", 0, "--ins", 0, "--del", 0, "--seed", 42, "--out", prefix)
    else:
        prefix = ROOT / "data" / args.dataset / args.dataset
    expected = None
    for name, exe in programs.items():
        out = BUILD / f"{prefix.name}_{name}.tsv"
        opts = []
        if name.startswith("OpenMP"):
            opts = ["--cores", args.cores, "--pin", args.pin]
        if args.action == "bench":
            opts.extend(["--warmup", 1, "--repeat", args.repeat])
        run(exe, "--ref", str(prefix) + "_ref.fa", "--reads", str(prefix) + "_reads.fq",
            "--out", out, *opts)
        if expected is None:
            expected = out
            if args.action == "bench" and args.dataset == "big":
                compare(out, ROOT / "04_Rezultati" / "Sekvencijalni" / "big.tsv")
        else:
            compare(out, expected)
    print("Provjera uspjesna. Svi TSV izlazi se podudaraju.")


if __name__ == "__main__":
    main()
