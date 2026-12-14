import argparse
import hashlib
import os
import shutil
import subprocess
import tempfile
import time
from pathlib import Path
from statistics import median

root = Path(__file__).resolve().parent
reference = root.parent / "Optimizacije"
versions = [root / name for name in ("V8", "V9", "V10", "V11")] + [reference]


def digest(path):
    return hashlib.sha256(path.read_bytes()).digest()


def build(version, target, work):
    exe = work / (version.name + "_" + target + ".exe")
    subprocess.run(["g++", "-O2", "-std=c++17", "-fno-tree-vectorize", "-Wall",
                    "-Wextra", str(version / (target + ".cpp")), "-o", str(exe)], check=True)
    return exe


def verify_sources():
    for file in reference.iterdir():
        if file.suffix in (".cpp", ".hpp", ".py", ".md") or file.name == "Makefile":
            if digest(file) != digest(root / "V11" / file.name):
                raise ValueError(f"V11 se razlikuje od Optimizacije: {file.name}")


def run_mapper(command, work):
    # Windows ponekad privremeno zaključa tek kompajliranu izvršnu datoteku.
    for attempt in range(4):
        try:
            start = time.perf_counter()
            result = subprocess.run(command, cwd=work, stderr=subprocess.PIPE)
            elapsed = time.perf_counter() - start
        except PermissionError as error:
            if os.name != "nt" or attempt == 3:
                raise RuntimeError(f"Ne mogu pokrenuti {command[0]}") from error
            time.sleep(1)
            continue
        if result.returncode:
            raise RuntimeError(result.stderr.decode(errors="replace"))
        return elapsed


def check(work, rounds, datasets):
    programs = {}
    for version in versions:
        programs[version] = build(version, "mapper", work)
        if version in versions[1:4]:
            subprocess.run([build(version, "test_align", work)], check=True, cwd=work)
        print(version.name, "OK", flush=True)

    for ds in datasets:
        data = root.parents[1] / "data" / ds
        args = ["--ref", str(data / (ds + "_ref.fa")), "--reads", str(data / (ds + "_reads.fq")),
                "--k", "12", "--band", "12", "--rel-votes", "0.5"]
        times = {version: [] for version in versions}
        expected = None
        for i in range(rounds + 1):
            order = versions[i % len(versions):] + versions[:i % len(versions)]
            for version in order:
                out = work / f"{ds}_{i}_{version.name}.tsv"
                elapsed = run_mapper([programs[version], *args, "--out", str(out)], work)
                current = digest(out)
                out.unlink()
                if expected is None:
                    expected = current
                if current != expected:
                    raise ValueError(f"Razlicit TSV: {ds}, {version.name}, krug {i}")
                if i:
                    times[version].append(elapsed)
            print(ds, "zagrijavanje" if not i else f"krug {i}", "TSV OK", flush=True)
        for version, values in times.items():
            print(ds, version.name, f"medijan {median(values):.3f} s",
                  " ".join(f"{t:.3f}" for t in values), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Provjeri V8-V11 i izmjeri trajanje cijelog procesa.")
    parser.add_argument("--rounds", type=int, default=5)
    parser.add_argument("--datasets", nargs="+", choices=["big", "tesko", "ecoli_sim"],
                        default=["big", "tesko", "ecoli_sim"])
    options = parser.parse_args()
    if options.rounds < 1:
        parser.error("--rounds mora biti pozitivan")
    if os.name == "nt" and not shutil.which("g++"):
        os.environ["PATH"] = r"C:\msys64\ucrt64\bin" + os.pathsep + os.environ["PATH"]
    verify_sources()
    with tempfile.TemporaryDirectory(prefix="prs-", dir=root) as temp:
        check(Path(temp), options.rounds, options.datasets)
