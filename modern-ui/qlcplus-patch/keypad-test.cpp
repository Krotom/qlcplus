// Runs qlcplus-patch/keypad-cases.txt against the native keypad parser (engine/src/keypadmath.h).
// The web parser runs the same file: dev/test-keypad.mjs.
//
//   g++ -std=c++17 -I engine/src modern-ui/qlcplus-patch/keypad-test.cpp -o keypad-test && ./keypad-test modern-ui/qlcplus-patch/keypad-cases.txt
//
// (run it from the QLC+ source folder; the path of the cases file is the only argument)
#include <algorithm>
#include <cstdio>
#include <fstream>
#include <iostream>
#include <map>
#include <sstream>
#include <string>
#include <vector>

#include "keypadmath.h"

static std::string trim(const std::string &s)
{
    size_t a = s.find_first_not_of(" \t\r\n");
    if (a == std::string::npos)
        return "";
    size_t b = s.find_last_not_of(" \t\r\n");
    return s.substr(a, b - a + 1);
}

static std::string lower(std::string s)
{
    for (char &c : s)
        if (c >= 'A' && c <= 'Z')
            c = char(c - 'A' + 'a');
    return s;
}

static std::vector<std::string> split(const std::string &s, const std::string &sep)
{
    std::vector<std::string> out;
    size_t pos = 0;
    while (true)
    {
        size_t at = s.find(sep, pos);
        if (at == std::string::npos)
        {
            out.push_back(s.substr(pos));
            break;
        }
        out.push_back(s.substr(pos, at - pos));
        pos = at + sep.size();
    }
    return out;
}

int main(int argc, char **argv)
{
    if (argc < 2)
    {
        std::cerr << "usage: keypad-test <keypad-cases.txt>\n";
        return 2;
    }
    std::ifstream in(argv[1]);
    if (!in)
    {
        std::cerr << "cannot open " << argv[1] << "\n";
        return 2;
    }

    std::vector<keypad::Fixture> fixtures;
    std::map<unsigned, int> current;
    int currentDefault = 0;
    unsigned universe = 1;
    std::vector<unsigned> lastTargets;
    int passed = 0;
    std::vector<std::string> failures;

    std::string line;
    int lineNo = 0;
    while (std::getline(in, line))
    {
        lineNo++;
        if (trim(line).empty() || line[0] == '#')
            continue;
        const std::string at = "line " + std::to_string(lineNo);

        if (line.rfind("fixtures:", 0) == 0)
        {
            fixtures.clear();
            int k = 1;
            for (const std::string &part : split(line.substr(9), "|"))
            {
                std::istringstream is(part);
                unsigned u, a, c;
                is >> u >> a >> c;
                fixtures.push_back({k++, u, a, c});
            }
        }
        else if (line.rfind("current:", 0) == 0)
        {
            current.clear();
            currentDefault = 0;
            std::istringstream is(line.substr(8));
            std::string p;
            while (is >> p)
            {
                size_t eq = p.find('=');
                const std::string key = p.substr(0, eq);
                const int value = std::stoi(p.substr(eq + 1));
                if (key == "*")
                    currentDefault = value;
                else
                    current[unsigned(std::stoul(key))] = value;
            }
        }
        else if (line.rfind("universe:", 0) == 0)
        {
            universe = unsigned(std::stoul(line.substr(9)));
        }
        else if (trim(line) == "reset")
        {
            lastTargets.clear();
        }
        else if (line.rfind("case:", 0) == 0 || line.rfind("longcase:", 0) == 0)
        {
            const bool isLong = line.rfind("longcase:", 0) == 0;
            const std::string body = line.substr(isLong ? 9 : 5);
            size_t arrow = body.rfind(" => ");
            size_t skip = 4;
            if (body.rfind("=>", 0) == 0)
            {
                arrow = 0;
                skip = 2;
            }
            std::string cmd = isLong ? std::string(600, 'A') : body.substr(0, arrow == std::string::npos ? 0 : arrow);
            if (!isLong && !cmd.empty() && cmd[0] == ' ')
                cmd.erase(0, 1);
            const std::string expectText = trim(body.substr(arrow + skip));
            const size_t hash = expectText.find(" ## ");
            const std::string expect = trim(hash == std::string::npos ? expectText : expectText.substr(0, hash));
            std::vector<std::string> wantNotes;
            if (hash != std::string::npos)
                for (const std::string &n : split(expectText.substr(hash + 4), " | "))
                    wantNotes.push_back(trim(n));

            const keypad::Result res = keypad::evaluate(cmd, universe, fixtures,
                [&](unsigned abs) { auto it = current.find(abs); return it == current.end() ? currentDefault : it->second; },
                lastTargets);

            std::string problem;
            if (expect.rfind("ERROR", 0) == 0)
            {
                const std::string want = lower(trim(expect.substr(5)));
                if (res.error.empty())
                    problem = "expected an error containing \"" + want + "\", got " + std::to_string(res.changes.size()) + " changes";
                else if (lower(res.error).find(want) == std::string::npos)
                    problem = "error \"" + res.error + "\" does not contain \"" + want + "\"";
                else if (!res.changes.empty())
                    problem = "an error must not write anything";
            }
            else if (!res.error.empty())
            {
                problem = "unexpected error \"" + res.error + "\"";
            }
            else
            {
                if (expect.rfind("COUNT", 0) == 0)
                {
                    const size_t n = size_t(std::stoul(expect.substr(5)));
                    if (res.changes.size() != n)
                        problem = "expected " + std::to_string(n) + " writes, got " + std::to_string(res.changes.size());
                }
                else
                {
                    std::vector<std::pair<unsigned, int>> want;
                    std::istringstream is(expect);
                    std::string p;
                    while (is >> p)
                    {
                        size_t eq = p.find('=');
                        want.push_back({unsigned(std::stoul(p.substr(0, eq))), std::stoi(p.substr(eq + 1))});
                    }
                    auto got = res.changes;
                    std::sort(want.begin(), want.end());
                    std::sort(got.begin(), got.end());
                    if (want != got)
                    {
                        std::string w, g;
                        for (auto &x : want) w += std::to_string(x.first) + "=" + std::to_string(x.second) + " ";
                        for (auto &x : got) g += std::to_string(x.first) + "=" + std::to_string(x.second) + " ";
                        problem = "expected " + w + ", got " + g;
                    }
                }
                for (const std::string &w : wantNotes)
                {
                    bool found = false;
                    for (const std::string &n : res.notes)
                        if (lower(n).find(lower(w)) != std::string::npos)
                            found = true;
                    if (problem.empty() && !found)
                        problem = "the notes lack \"" + w + "\"";
                }
                if (problem.empty())
                    lastTargets = res.targets;
            }

            if (problem.empty())
                passed++;
            else
                failures.push_back(at + ": " + (isLong ? std::string("(600 characters)") : "\"" + cmd + "\"") + ": " + problem);
        }
        else
        {
            failures.push_back(at + ": cannot read this line");
        }
    }

    std::cout << passed << " cases passed, " << failures.size() << " failed\n";
    for (const std::string &f : failures)
        std::cout << "  FAIL " << f << "\n";
    return failures.empty() ? 0 : 1;
}
