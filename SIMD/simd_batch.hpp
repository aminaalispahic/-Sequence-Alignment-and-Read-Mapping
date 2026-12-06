// simd_batch.hpp: Smith-Waterman za 16 readova odjednom (jedna SIMD traka = jedan read)
#pragma once
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <vector>
#include "align.hpp"
#include "mapper.hpp"

namespace sw {

constexpr int LANES = 16;               // AVX2: 256 bita / 16 bita = 16 traka (int16_t)
constexpr uint8_t NO_BASE = 255;        // oznaka: ćelija je izvan matrice

struct SwJob { const uint8_t* X; int n; const uint8_t* Y; int m; int diagOff; };

// Banded SW s tracebackom za do 16 poslova istovremeno. Svi poslovi imaju istu traku, a readovi mogu biti
// različite dužine: kraći read dobije oznaku NO_BASE u redovima iza svog kraja, pa su te ćelije 0.
// Računamo u koordinatama trake: b = j - (i + diagOff - band), b = 0..W-1.
// U tim koordinatama: dijagonala = P[b], gore = P[b+1], lijevo = C[b-1] -> isti oblik za svaki read.
inline void smithWatermanBandedBatch(const SwJob* jobs, int L, int band, const Scoring& sc, Alignment* out) {
    int n = 0;
    for (int l = 0; l < L; ++l) n = std::max(n, jobs[l].n);           // najduži read u paketu
    const int W = 2 * band + 1, K = n + W;
    thread_local std::vector<uint8_t> XI, YI, TI;
    thread_local std::vector<int16_t> bufP, bufC;
    XI.assign((size_t)n * LANES, NO_BASE);
    YI.assign((size_t)K * LANES, NO_BASE);
    TI.resize((size_t)(n + 1) * W * LANES);
    bufP.assign((size_t)(W + 2) * LANES, 0);
    bufC.assign((size_t)(W + 2) * LANES, 0);
    // 1) Preslaganje: baze 16 readova jedna do druge (SoA), da SIMD čita susjedne bajtove.
    for (int l = 0; l < L; ++l) {
        const SwJob& q = jobs[l];
        for (int i = 0; i < q.n; ++i) XI[(size_t)i * LANES + l] = q.X[i];
        for (int k = 0; k < K; ++k) {
            const int y = k + q.diagOff - band;                       // indeks u referentnom prozoru
            if (y >= 0 && y < q.m) YI[(size_t)k * LANES + l] = q.Y[y];
        }
    }
    // Pokazivače uzimamo JEDNOM. Na Windowsu (MinGW) je thread_local "emuliran":
    // svaki pristup thread_local varijabli je poziv funkcije, pa ga ne smijemo raditi u petlji.
    const uint8_t* const xBase = XI.data();
    const uint8_t* const yBase = YI.data();
    uint8_t* const tBase = TI.data();
    int16_t* P = bufP.data(); int16_t* C = bufC.data();
    const int16_t match = (int16_t)sc.match, mis = (int16_t)sc.mismatch, gap = (int16_t)sc.gap;
    int16_t best[LANES] = {}; int16_t bestI[LANES] = {}; int16_t bestB[LANES] = {};
    // 2) DP: za svaku ćeliju (i, b) računamo svih 16 readova jednom SIMD instrukcijom.
    for (int i = 1; i <= n; ++i) {
        const uint8_t* xr = xBase + (size_t)(i - 1) * LANES;
        for (int b = 0; b < W; ++b) {
            const uint8_t* yr = yBase + (size_t)(i - 1 + b) * LANES;
            const int16_t* diag = P + (size_t)(b + 1) * LANES;
            const int16_t* up   = P + (size_t)(b + 2) * LANES;
            const int16_t* left = C + (size_t)b * LANES;
            int16_t* h_out      = C + (size_t)(b + 1) * LANES;
            uint8_t* t_out      = tBase + ((size_t)i * W + b) * LANES;
            // Tijelo je napisano BEZ grananja (bez if i ?:), samo aritmetikom.
            // SIMD ne može da 16 traka ide različitim putem, pa umjesto "ako" računamo
            // obje mogućnosti i biramo maskom (0 ili 1). Tako svaki kompajler može vektorizovati.
            #pragma omp simd
            for (int l = 0; l < LANES; ++l) {
                const int16_t x = xr[l], y = yr[l];
                const int16_t ok = (int16_t)((y != NO_BASE) & (x != NO_BASE));   // 1 = ćelija postoji
                const int16_t eq = (int16_t)((x == y) & (x != BASE_N));     // 1 = slova se poklapaju
                const int16_t s  = (int16_t)(mis + eq * (match - mis));     // match ili mismatch
                const int16_t d  = (int16_t)(diag[l] + s);
                const int16_t u  = (int16_t)(up[l] - gap);
                const int16_t lf = (int16_t)(left[l] - gap);
                int16_t h = std::max(std::max(d, u), std::max(lf, (int16_t)0));
                h = (int16_t)(h * ok);                                      // izvan matrice -> 0
                h_out[l] = h;
                const int16_t isDiag = (int16_t)(h == d), isUp = (int16_t)(h == u);
                const int16_t nonStop = (int16_t)(h != 0);                  // h == 0 -> STOP (i izvan matrice)
                const int16_t dir = (int16_t)(3 - 2 * isDiag - isUp * (1 - isDiag));  // DIAG=1, UP=2, LEFT=3
                t_out[l] = (uint8_t)(dir * nonStop);                        // STOP = 0
                const int16_t better = (int16_t)(h > best[l]);              // 1 = novi najbolji
                best[l]  = std::max(best[l], h);
                bestI[l] = (int16_t)(bestI[l] + better * (i - bestI[l]));
                bestB[l] = (int16_t)(bestB[l] + better * (b - bestB[l]));
            }
        }
        std::swap(P, C);
    }
    // 3) Traceback: za svaki read posebno (kratko, nije vrijedno vektorizacije).
    for (int l = 0; l < L; ++l) {
        const SwJob& q = jobs[l];
        Alignment& r = out[l];
        r = Alignment{};
        const int bi = bestI[l], bj = bestI[l] + q.diagOff - band + bestB[l];
        r.score = best[l]; r.endX = bi; r.endY = bj;
        int i = bi, j = bj;
        while (i > 0 && j > 0) {
            const int b = j - (i + q.diagOff - band);
            if (b < 0 || b >= W) break;
            const uint8_t t = tBase[((size_t)i * W + b) * LANES + l];
            if (t == STOP) break;
            if (t == DIAG)    { r.a += dec(q.X[i-1]); r.b += dec(q.Y[j-1]); --i; --j; }
            else if (t == UP) { r.a += dec(q.X[i-1]); r.b += '-';           --i; }
            else              { r.a += '-';           r.b += dec(q.Y[j-1]); --j; }
        }
        r.startX = i; r.startY = j;
        std::reverse(r.a.begin(), r.a.end()); std::reverse(r.b.begin(), r.b.end());
        r.cigar = makeCigar(r.a, r.b);
    }
}

// Mapira do 16 readova. Readovi s tačno jednim kandidatom idu u SIMD SW (skoro svi),
// ostali (0 ili više kandidata) idu kroz običan mapRead.
inline void mapBatch(const ReadBatch& reads, size_t i0, int cnt, const KmerIndex& idx,
                     const std::vector<uint8_t>& ref, const MapParams& p, Stats& st, MapResult* res) {
    using clk = std::chrono::steady_clock;
    auto secs = [](clk::time_point a, clk::time_point b) { return std::chrono::duration<double>(b - a).count(); };
    thread_local std::vector<uint8_t> rc[LANES];
    SwJob jobs[LANES]; int who[LANES]; int64_t rsOf[LANES]; int strandOf[LANES]; int L = 0;
    const int band = p.band;
    for (int q = 0; q < cnt; ++q) {
        const size_t r = i0 + q;
        const uint8_t* read = reads.data(r); const int n = reads.len(r);
        auto t0 = clk::now();
        revCompEnc(read, n, rc[q]);
        const uint8_t* seqs[2] = {read, rc[q].data()};
        struct Cand { int64_t diag; int votes; int strand; };
        std::vector<Cand> cands; int bestVotes = 0;
        for (int s = 0; s < 2; ++s)
            for (auto& c : findCandidates(seqs[s], n, idx, p)) { cands.push_back({c.first, c.second, s}); bestVotes = std::max(bestVotes, c.second); }
        if (p.relVotes > 0) {
            const int thr = std::max(p.minVotes, (int)(p.relVotes * bestVotes));
            cands.erase(std::remove_if(cands.begin(), cands.end(), [&](const Cand& c) { return c.votes < thr; }), cands.end());
        }
        st.seedSec += secs(t0, clk::now());
        bool simd = band >= 0 && cands.size() == 1;
        if (simd) {
            const Cand& c = cands[0];
            const int64_t rs = std::max<int64_t>(0, c.diag - p.margin);
            const int64_t re = std::min<int64_t>((int64_t)ref.size(), c.diag + n + p.margin);
            simd = re > rs && band < n + (int)(re - rs);
            if (simd) {
                jobs[L] = {seqs[c.strand], n, ref.data() + rs, (int)(re - rs), (int)(c.diag - rs)};
                who[L] = q; rsOf[L] = rs; strandOf[L] = c.strand; ++L;
            }
        }
        if (!simd) res[q] = mapRead(read, n, idx, ref, p, st);       // rijedak slučaj: običan put
    }
    if (L == 0) return;
    auto t1 = clk::now();
    Alignment al[LANES];
    smithWatermanBandedBatch(jobs, L, band, p.sc, al);
    for (int l = 0; l < L; ++l) {
        const SwJob& q = jobs[l]; const Alignment& a = al[l];
        st.cells += (uint64_t)q.n * (uint64_t)std::min(q.m, 2 * band + 1); ++st.extensions;
        MapResult r; r.candidates = 1;
        if (a.score > 0 && a.score >= (int)(p.minScoreFrac * q.n * p.sc.match)) {
            std::string cig;
            if (a.startX > 0) cig += std::to_string(a.startX) + "S";
            cig += a.cigar;
            if (q.n > a.endX) cig += std::to_string(q.n - a.endX) + "S";
            r.status = "mapped"; r.strand = strandOf[l] == 0 ? '+' : '-';
            r.pos = rsOf[l] + a.startY; r.score = a.score; r.cigar = cig;
        }
        res[who[l]] = r;
    }
    st.extSec += secs(t1, clk::now());
}

}  // namespace sw
