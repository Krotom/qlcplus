// The native half of the differential fuzz test of the keypad parsers (see dev/fuzz-keypad.mjs): reads one command per
// line and writes the answer lines in the format the web side writes. Each command is answered twice, without and with
// remembered channels.
//
//   node dev/fuzz-keypad.mjs gen 30000 work/fuzz-commands.txt work/fuzz-web.txt
//   g++ -std=c++17 -I engine/src modern-ui/qlcplus-patch/keypad-fuzz.cpp -o keypad-fuzz
//   ./keypad-fuzz work/fuzz-commands.txt work/fuzz-native.txt
//   node dev/fuzz-keypad.mjs check work/fuzz-web.txt work/fuzz-native.txt
//
// (the commands file has to be called fuzz-commands.txt and sit next to the web answers)
#include <fstream>
#include <iostream>
#include <string>
#include <vector>

#include "keypadmath.h"

static std::string answer(const std::string &cmd, bool useLast)
{
    static const std::vector<keypad::Fixture> fixtures = {
        {1, 0, 0, 8}, {2, 0, 8, 8}, {3, 1, 0, 16}, {4, 0, 16, 4}, {5, 2, 500, 12}};
    static const std::vector<unsigned> last = {1, 2, 3, 600, 1030};
    const keypad::Result r = keypad::evaluate(cmd, 2, fixtures,
                                              [](unsigned abs) { return int((abs * 37) % 256); },
                                              useLast ? last : std::vector<unsigned>());
    if (r.error.empty() == false)
        return "E " + r.error;

    std::string out = "C ";
    for (size_t i = 0; i < r.changes.size(); i++)
        out += (i ? "," : "") + std::to_string(r.changes[i].first) + "=" + std::to_string(r.changes[i].second);
    out += " | ";
    for (size_t i = 0; i < r.notes.size(); i++)
        out += (i ? " ; " : "") + r.notes[i];
    out += " | ";
    for (size_t i = 0; i < r.targets.size(); i++)
        out += (i ? "," : "") + std::to_string(r.targets[i]);
    return out;
}

int main(int argc, char **argv)
{
    if (argc < 3)
    {
        std::cerr << "usage: keypad-fuzz <commands> <answers>\n";
        return 2;
    }
    std::ifstream in(argv[1], std::ios::binary);
    std::ofstream out(argv[2], std::ios::binary);
    std::string line;
    std::vector<std::string> cmds;
    while (std::getline(in, line))
        cmds.push_back(line);
    if (cmds.empty() == false && cmds.back().empty())
        cmds.pop_back(); // the file ends with a newline

    for (const std::string &cmd : cmds)
        for (bool useLast : {false, true})
            out << answer(cmd, useLast) << "\n";
    return 0;
}
