#pragma once

// Windows, jedna procesorska grupa. Svaki zapis predstavlja jedno fizicko jezgro.
#ifndef NOMINMAX
#define NOMINMAX
#endif
#include <windows.h>
#include <algorithm>
#include <stdexcept>
#include <vector>

namespace cpu {
struct Core {
    unsigned efficiencyClass;
    DWORD_PTR availableMask;
};

inline std::vector<Core> detectCores() {
    if (GetActiveProcessorGroupCount() != 1)
        throw std::runtime_error("Podrzana je samo jedna procesorska grupa.");

    DWORD_PTR allowed, systemMask;
    if (!GetProcessAffinityMask(GetCurrentProcess(), &allowed, &systemMask))
        throw std::runtime_error("Ne mogu procitati afinitet procesa.");

    DWORD bytes = 0;
    if (GetLogicalProcessorInformationEx(RelationProcessorCore, nullptr, &bytes) ||
        GetLastError() != ERROR_INSUFFICIENT_BUFFER)
        throw std::runtime_error("Ne mogu odrediti velicinu podataka o jezgrama.");
    std::vector<BYTE> buffer(bytes);
    using Record = SYSTEM_LOGICAL_PROCESSOR_INFORMATION_EX;
    if (!GetLogicalProcessorInformationEx(RelationProcessorCore,
            reinterpret_cast<Record*>(buffer.data()), &bytes))
        throw std::runtime_error("Ne mogu procitati topologiju procesora.");

    std::vector<Core> cores;
    for (DWORD offset = 0; offset < bytes;) {
        const auto* record = reinterpret_cast<const Record*>(buffer.data() + offset);
        const auto& proc = record->Processor;
        cores.push_back({proc.EfficiencyClass, proc.GroupMask[0].Mask & allowed});
        offset += record->Size;
    }
    return cores;
}

// Klase uporedjujemo prije filtriranja jer proces mozda vidi samo dio jezgara.
inline unsigned performanceClass(const std::vector<Core>& cores) {
    if (cores.empty()) throw std::runtime_error("Nema podataka o jezgrama.");
    const auto [low, high] = std::minmax_element(cores.begin(), cores.end(),
        [](const Core& a, const Core& b) { return a.efficiencyClass < b.efficiencyClass; });
    if (low->efficiencyClass == high->efficiencyClass)
        throw std::runtime_error("Windows prijavljuje jednu klasu. P-jezgra se ne mogu izdvojiti.");
    return high->efficiencyClass;
}

// Ogranicenje procesa vrijedi i za OpenMP niti koje ce se tek kreirati.
inline DWORD_PTR restrictToPerformanceCores() {
    const auto cores = detectCores();
    const auto pClass = performanceClass(cores);
    DWORD_PTR mask = 0;
    for (const auto& core : cores)
        if (core.efficiencyClass == pClass) mask |= core.availableMask;
    if (!mask) throw std::runtime_error("Proces nema dostupnih P-jezgara.");

    HANDLE process = GetCurrentProcess();
    DWORD_PTR actual, systemMask;
    if (!SetProcessAffinityMask(process, mask) ||
        !GetProcessAffinityMask(process, &actual, &systemMask) || actual != mask)
        throw std::runtime_error("Ne mogu potvrditi afinitet procesa na P-jezgrima.");
    return actual;
}
} // namespace cpu
