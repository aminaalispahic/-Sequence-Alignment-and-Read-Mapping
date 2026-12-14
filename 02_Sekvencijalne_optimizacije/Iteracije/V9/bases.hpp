#pragma once
#include <cstdint>
#include <string_view>
#include <vector>

namespace sw {

using Base = uint8_t;
constexpr uint8_t BASE_N = 4;
inline uint8_t enc(char c) {
    switch (c) { case 'A': return 0; case 'C': return 1; case 'G': return 2; case 'T': return 3; default: return BASE_N; }
}
inline char dec(uint8_t b) { return "ACGTN"[b > 4 ? 4 : b]; }
inline std::vector<uint8_t> encodeSeq(std::string_view s) {
    std::vector<uint8_t> v(s.size());
    for (size_t i = 0; i < s.size(); ++i) v[i] = enc(s[i]);
    return v;
}

// V8 koristi pogled na kodirane baze za poravnanje bez kopiranja prozora.
inline char decodeBase(Base b) { return dec(b); }
inline char decodeBase(char c) { return c; }

struct EncodedView {
    const Base* data;
    size_t length;

    size_t size() const { return length; }
    Base operator[](size_t i) const { return data[i]; }
};

}  // namespace sw
