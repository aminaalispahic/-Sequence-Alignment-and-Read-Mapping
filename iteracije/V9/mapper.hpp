// mapper.hpp: k-mer indeks, seeding, extension (Smith-Waterman) i izbor najboljeg mapiranja
//
// Raspored podataka (savjeti s Laba 1):
//  - Readovi su u SoA obliku (ReadBatch): sve baze jedna iza druge u jednom nizu + niz početaka.
//    Umjesto vector<string> razbacanih po memoriji -> sekvencijalan pristup, dobra lokalnost.
//  - Baze se kodiraju jednom (0..3, N=4); referenca također.
//  - Indeks je direktna tabela (CSR): lookup = 2 čitanja iz memorije umjesto binarne pretrage.
#pragma once
#include <algorithm>
#include <chrono>
#include <cstdint>
#include <string>
#include <string_view>
#include <utility>
#include <vector>
#include "align.hpp"

namespace sw {

// Reverse-complement nad tekstom (koristi gen_data).
inline std::string revComp(const std::string& s) {
    std::string r(s.rbegin(), s.rend());
    for (char& c : r) switch (c) { case 'A': c = 'T'; break; case 'C': c = 'G'; break;
                                   case 'G': c = 'C'; break; case 'T': c = 'A'; break; default: break; }
    return r;
}
// Reverse-complement nad kodiranim bazama: komplement od b je 3-b (A<->T, C<->G), N ostaje N.
inline void revCompEnc(const uint8_t* s, int n, std::vector<uint8_t>& out) {
    out.resize(n);
    for (int i = 0; i < n; ++i) { const uint8_t b = s[n - 1 - i]; out[i] = (b == BASE_N) ? BASE_N : (uint8_t)(3 - b); }
}

// ---------------------------------------------------------------------------
// SoA skup readova: read i = bases[start[i] .. start[i+1]).
// ---------------------------------------------------------------------------
struct ReadBatch {
    std::vector<uint8_t> bases;
    std::vector<uint32_t> start{0};
    std::vector<std::string> ids;      // treba samo za ispis/evaluaciju, ne u vrućoj petlji
    size_t size() const { return ids.size(); }
    const uint8_t* data(size_t i) const { return bases.data() + start[i]; }
    int len(size_t i) const { return (int)(start[i + 1] - start[i]); }
};
template <class Records>
inline ReadBatch makeBatch(const Records& recs) {
    ReadBatch b;
    size_t total = 0; for (const auto& r : recs) total += r.seq.size();
    b.bases.reserve(total); b.start.reserve(recs.size() + 1); b.ids.reserve(recs.size());
    for (const auto& r : recs) {
        for (char c : r.seq) b.bases.push_back(enc(c));
        b.start.push_back((uint32_t)b.bases.size());
        b.ids.push_back(r.id);
    }
    return b;
}

// ---------------------------------------------------------------------------
// Indeks: direktna tabela (CSR). offs[code]..offs[code+1] su pozicije k-mera `code` u `pos`.
// Gradi se counting sortom: brojanje -> prefiksna suma -> popunjavanje (O(N), bez std::sort).
// Memorija: 4^k * 4 B (k=12 -> 64 MB), zato k <= 13.
// ---------------------------------------------------------------------------
struct KmerIndex {
    int k = 12;
    std::vector<uint32_t> offs, pos;
    void build(const std::vector<uint8_t>& ref, int k_) {
        k = k_;
        const uint64_t K = 1ULL << (2 * k), mask = K - 1;
        offs.assign(K + 1, 0);
        uint64_t code = 0; int valid = 0;
        for (size_t i = 0; i < ref.size(); ++i) {                  // 1) brojanje
            const uint8_t c = ref[i];
            if (c == BASE_N) { valid = 0; code = 0; continue; }
            code = ((code << 2) | c) & mask;
            if (++valid >= k) ++offs[code + 1];
        }
        for (uint64_t c = 0; c < K; ++c) offs[c + 1] += offs[c];  // 2) prefiksna suma
        pos.resize(offs[K]);
        std::vector<uint32_t> fill(offs.begin(), offs.end() - 1);
        code = 0; valid = 0;
        for (size_t i = 0; i < ref.size(); ++i) {                  // 3) popunjavanje (pozicije ostaju sortirane)
            const uint8_t c = ref[i];
            if (c == BASE_N) { valid = 0; code = 0; continue; }
            code = ((code << 2) | c) & mask;
            if (++valid >= k) pos[fill[code]++] = (uint32_t)(i - k + 1);
        }
    }
    std::pair<const uint32_t*, const uint32_t*> lookup(uint64_t code) const {
        return {pos.data() + offs[code], pos.data() + offs[code + 1]};
    }
};

struct MapParams {
    int k = 12;
    int margin = 20;            // margina oko kandidata; ujedno tolerancija za pomak dijagonale (indeli)
    int minVotes = 2;           // minimalan broj seed pogodaka za kandidata
    int maxOcc = 500;           // k-mere s više pojavljivanja se preskaču (ponavljajuće regije)
    int maxCand = 5;            // najviše kandidata po lancu
    int stride = 1;             // razmak između seedova u readu
    double minScoreFrac = 0.5;  // minimalni skor = frac * dužina * match
    double relVotes = 0.5;      // zadrži kandidate s >= relVotes * (najbolji broj glasova); 0 = isključeno
    int band = 12;              // polu-širina trake za banded SW (-1 = cijeli prozor, tj. puni SW)
    Scoring sc;
};

struct MapResult {
    std::string status = "unmapped";   // mapped | ambiguous | unmapped
    char strand = '*';
    int64_t pos = -1;                  // 0-indeksirana pozicija na referenci
    int score = 0;
    std::string cigar = "*";
    int candidates = 0;
};

struct Stats {
    double seedSec = 0, extSec = 0;
    uint64_t cells = 0, extensions = 0, tracebacks = 0;
    SwWorkspace swWorkspace;
    uint64_t candidatesBeforeRelVotes = 0, candidatesAfterRelVotes = 0;
};

// Seeding: sve k-mere reada -> pozicije u indeksu -> glasanje po dijagonali (p - offset).
// k-mer se računa "rolling" (code zavisi od prethodnog) -> ta petlja se ne vektorizuje.
// Seeding je MEMORY BOUND (nasumični skokovi po indeksu od 64 MB). Zato tri prolaza sa software prefetchom:
// prvo se izračunaju svi k-meri i zatraže njihovi unosi, pa se tek onda čitaju. Procesor tako čeka na više
// keš promašaja istovremeno, a ne na jedan po jedan. Svi pomoćni nizovi se ponovo koriste (thread_local).
#if defined(__GNUC__) || defined(__clang__)
#define SW_PREFETCH(p) __builtin_prefetch(p)
#else
#define SW_PREFETCH(p) ((void)0)
#endif
inline const std::vector<std::pair<int64_t, int>>& findCandidates(const uint8_t* seq, int n, const KmerIndex& idx, const MapParams& p) {
    struct Cl { int64_t diag; int votes; int bestRun; };
    thread_local std::vector<uint32_t> codes, rs, re;
    thread_local std::vector<int> offs;
    thread_local std::vector<int64_t> diags;
    thread_local std::vector<Cl> cl;
    thread_local std::vector<std::pair<int64_t, int>> out;
    codes.clear(); offs.clear(); rs.clear(); re.clear(); diags.clear(); cl.clear(); out.clear();
    const int k = idx.k;
    const uint64_t mask = (1ULL << (2 * k)) - 1;
    uint64_t code = 0; int valid = 0;
    for (int i = 0; i < n; ++i) {                              // prolaz 1: k-meri + prefetch tabele
        const uint8_t c = seq[i];
        if (c == BASE_N) { valid = 0; code = 0; continue; }
        code = ((code << 2) | c) & mask;
        if (++valid < k) continue;
        const int off = i - k + 1;
        if (off % p.stride) continue;
        codes.push_back((uint32_t)code); offs.push_back(off);
        SW_PREFETCH(&idx.offs[code]);
    }
    for (uint32_t c : codes) {                                 // prolaz 2: opsezi + prefetch pozicija
        const uint32_t b = idx.offs[c], e = idx.offs[c + 1];
        rs.push_back(b); re.push_back(e);
        if (e > b) SW_PREFETCH(&idx.pos[b]);
    }
    for (size_t q = 0; q < codes.size(); ++q) {                // prolaz 3: dijagonale
        if ((int)(re[q] - rs[q]) > p.maxOcc) continue;
        for (uint32_t t = rs[q]; t < re[q]; ++t) diags.push_back((int64_t)idx.pos[t] - offs[q]);
    }
    std::sort(diags.begin(), diags.end());
    int64_t last = 0;
    for (size_t i = 0; i < diags.size();) {
        size_t j = i; while (j < diags.size() && diags[j] == diags[i]) ++j;
        const int cnt = (int)(j - i); const int64_t d = diags[i];
        if (cl.empty() || d - last > p.margin) cl.push_back({d, cnt, cnt});
        else { Cl& c = cl.back(); c.votes += cnt; if (cnt > c.bestRun) { c.bestRun = cnt; c.diag = d; } }
        last = d; i = j;
    }
    for (auto& c : cl) if (c.votes >= p.minVotes) out.push_back({c.diag, c.votes});
    std::sort(out.begin(), out.end(), [](auto& x, auto& y) { return x.second > y.second; });
    if ((int)out.size() > p.maxCand) out.resize(p.maxCand);
    return out;
}

struct CandidateWindow {
    EncodedView seq, region;
    int64_t refStart, diagonal;
    char strand;
    int score = 0;

    uint64_t cells() const { return (uint64_t)seq.size() * region.size(); }
};

inline int scoreCandidate(const CandidateWindow& candidate, const MapParams& p, Stats& st) {
    ++st.extensions;
    if (p.band >= 0)
        return smithWatermanScoreBanded(candidate.seq, candidate.region, candidate.diagonal,
                                       p.band, p.sc, st.swWorkspace, st.cells);
    st.cells += candidate.cells();
    return smithWatermanScore(candidate.seq, candidate.region, p.sc, st.swWorkspace);
}

inline Alignment tracebackCandidate(const CandidateWindow& candidate, const MapParams& p, Stats& st) {
    ++st.extensions;
    ++st.tracebacks;
    if (p.band >= 0)
        return smithWatermanBanded(candidate.seq, candidate.region, candidate.diagonal,
                                  p.band, p.sc, st.swWorkspace, st.cells);
    st.cells += candidate.cells();
    return smithWaterman(candidate.seq, candidate.region, p.sc, st.swWorkspace);
}

inline MapResult selectBestCandidate(std::vector<CandidateWindow>& windows, int ncand,
                                     size_t readLength, const MapParams& p, Stats& st) {
    MapResult result;
    result.candidates = ncand;
    if (windows.empty()) return result;

    const int minScore = (int)(p.minScoreFrac * readLength * p.sc.match);
    if (windows.size() > 1) {
        for (auto& window : windows) window.score = scoreCandidate(window, p, st);
        windows.erase(std::remove_if(windows.begin(), windows.end(),
            [](const CandidateWindow& window) { return window.score <= 0; }), windows.end());
        if (windows.empty()) return result;

        // Sortiraj sve pozitivne skorove istim redoslijedom i kriterijem kao V4.
        std::sort(windows.begin(), windows.end(),
            [](const CandidateWindow& x, const CandidateWindow& y) { return x.score > y.score; });
        if (windows.front().score < minScore) return result;
    }

    const auto& best = windows.front();
    const Alignment alignment = tracebackCandidate(best, p, st);
    if (alignment.score <= 0 || alignment.score < minScore) return result;

    result.status = "mapped";
    result.strand = best.strand;
    result.pos = best.refStart + alignment.startY;
    result.score = alignment.score;
    result.cigar.clear();
    if (alignment.startX > 0) result.cigar += std::to_string(alignment.startX) + "S";
    result.cigar += alignment.cigar;
    if ((int)best.seq.size() > alignment.endX)
        result.cigar += std::to_string((int)best.seq.size() - alignment.endX) + "S";

    for (size_t i = 1; i < windows.size() && windows[i].score == result.score; ++i) {
        const auto& tied = windows[i];
        if (tied.strand != result.strand) {
            result.status = "ambiguous";
            break;
        }
        const Alignment alternative = tracebackCandidate(tied, p, st);
        const int64_t position = tied.refStart + alternative.startY;
        if (std::llabs(position - result.pos) > p.margin) {
            result.status = "ambiguous";
            break;
        }
    }
    return result;
}

inline MapResult mapRead(const uint8_t* read, int n, const KmerIndex& idx, const std::vector<uint8_t>& ref,
                         const MapParams& p, Stats& st) {
    using clk = std::chrono::steady_clock;
    auto secs = [](clk::time_point a, clk::time_point b) { return std::chrono::duration<double>(b - a).count(); };
    thread_local std::vector<uint8_t> rc;
    revCompEnc(read, n, rc);
    const uint8_t* seqs[2] = {read, rc.data()};

    // --- seeding za oba lanca ---
    auto t0 = clk::now();
    struct Cand { int64_t diag; int votes; int strand; };
    std::vector<Cand> cands; int bestVotes = 0;
    for (int s = 0; s < 2; ++s)
        for (auto& c : findCandidates(seqs[s], n, idx, p)) { cands.push_back({c.first, c.second, s}); bestVotes = std::max(bestVotes, c.second); }
    // Nasumičan k-mer pogodak često da 2-3 glasa (susjedni k-meri se preklapaju), a pravi ~n-k.
    // Relativni prag izbaci lažne kandidate prije skupog poravnanja.
    st.candidatesBeforeRelVotes += cands.size();
    if (p.relVotes > 0) {
        const int thr = std::max(p.minVotes, (int)(p.relVotes * bestVotes));
        cands.erase(std::remove_if(cands.begin(), cands.end(), [&](const Cand& c) { return c.votes < thr; }), cands.end());
    }
    auto t1 = clk::now(); st.seedSec += secs(t0, t1);

    // V9 zadrzava poravnanje i izbor kandidata iz V8.
    st.candidatesAfterRelVotes += cands.size();
    std::vector<CandidateWindow> windows;
    for (const auto& c : cands) {
        const int64_t rs = std::max<int64_t>(0, c.diag - p.margin);
        const int64_t re = std::min<int64_t>((int64_t)ref.size(), c.diag + n + p.margin);
        if (re <= rs) continue;
        const EncodedView seq{seqs[c.strand], static_cast<size_t>(n)};
        const EncodedView region{ref.data() + rs, static_cast<size_t>(re - rs)};
        windows.push_back({seq, region, rs, c.diag - rs, c.strand == 0 ? '+' : '-'});
    }
    auto result = selectBestCandidate(windows, static_cast<int>(cands.size()), n, p, st);
    st.extSec += secs(t1, clk::now());
    return result;
}

}  // namespace sw
