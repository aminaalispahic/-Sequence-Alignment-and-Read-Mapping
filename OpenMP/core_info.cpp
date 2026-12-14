// Iz foldera OpenMP na Windowsu: g++ -std=c++17 core_info.cpp -o core_info.exe
#include "../cpu_topology.hpp"
#include <iostream>

int main() try {
    const auto cores = cpu::detectCores();
    const auto pClass = cpu::performanceClass(cores);
    unsigned count = 0;
    for (size_t i = 0; i < cores.size(); ++i) {
        const auto& core = cores[i];
        const bool isP = core.efficiencyClass == pClass;
        std::cout << "Jezgro " << i << " | klasa " << core.efficiencyClass
                  << (isP ? " (P)" : "    ") << " | dostupni logicki procesori:";
        if (!core.availableMask) std::cout << " nema";
        else if (isP) ++count;
        for (unsigned bit = 0; bit < sizeof(DWORD_PTR) * 8; ++bit)
            if (core.availableMask & (DWORD_PTR{1} << bit)) std::cout << ' ' << bit;
        std::cout << '\n';
    }
    std::cout << "Dostupna fizicka P-jezgra: " << count << '\n';
    return count ? 0 : 1;
} catch (const std::exception& e) {
    std::cerr << e.what() << '\n';
    return 1;
}
