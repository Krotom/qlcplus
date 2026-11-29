/*
  Q Light Controller Plus
  keypadmath.h

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0.txt

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

#ifndef KEYPADMATH_H
#define KEYPADMATH_H

#include <algorithm>
#include <cmath>
#include <functional>
#include <string>
#include <utility>
#include <vector>

/**
 * The grammar of the DMX keypad, in plain C++ (no Qt) so that it can be tested on its own.
 *
 * This is a port of public/assets/js/keypad-parser.js of the modern web interface, rule by rule, and the two are
 * checked against the same cases (qlcplus-patch/keypad-cases.txt: dev/test-keypad.mjs for the web one,
 * qlcplus-patch/keypad-test.cpp for this one). Change one, change the other, run both.
 *
 *   5 AT 128                       channel 5 to 128
 *   1 THRU 8 AT FULL               channels 1-8 to 255
 *   1 THRU 8 AT 0 THRU 255         linear ramp across the range
 *   1 THRU 9 BY 2 AT 200           every second channel
 *   5 AT % 50                      "%" = percent of 255 (50 % -> 128);  "AT 50 %" is the same
 *   3 +% 20                        raise channel 3 by 20 % of its current value   (+  -  +%  -%)
 *   1 OF 1 THRU 8 AT % 50          channel 1 of fixtures 1-8 to 50 %
 *   1 AND 5 AND 9 AT FULL          AND picks specific channels (or fixtures)
 *   1 AND 2 AND 3 AT 50 AND 70     AND after AT lists values; the last value repeats
 *   AT ZERO                        with no channels typed: the channels of the last command that named some
 *
 * Rules that make it safe to type into:
 *  - a command is checked completely before anything is returned: an error means NOTHING changes
 *  - a command that names channels but gives no action ("5", "1 THRU 8") is refused, it never writes 0
 *  - a word that needs a number (AT THRU BY OF AND + - +% -% %) at the end or before another word is refused
 *  - two numbers in a row ("1 2") are refused: THRU, BY or AND has to be between them
 *  - channel and fixture numbers start at 1, channels go up to 512, BY needs 1 or more
 *  - a backwards range ("8 THRU 1") is read as "1 THRU 8"; a channel named twice is written once
 *  - values are limited to 0-255 (percent to 0-100) and the notes say so
 *  - limits on the input: 500 characters, numbers up to 9 digits, at most 8192 channel writes per command
 *
 * Absolute channels are 1 based over all universes: (universe - 1) * 512 + channel.
 */
namespace keypad
{
    constexpr int kMaxText = 500;
    constexpr int kMaxDigits = 9;
    constexpr size_t kMaxChanges = 8192;
    constexpr int kMaxChannel = 512;
    constexpr int kMaxList = 4096;

    /** A patched fixture: universe and address are 0 based, as in the project */
    struct Fixture
    {
        int n;              ///< its number in the keypad: 1, 2, 3 ... in the order the fixtures were added
        unsigned universe;
        unsigned address;
        unsigned channels;
    };

    struct Result
    {
        std::string error;                                   ///< not empty: refused, and nothing in changes
        std::vector<std::pair<unsigned, int>> changes;       ///< absolute channel (1 based), value 0-255
        std::vector<std::string> notes;                      ///< what was skipped or limited
        std::vector<unsigned> targets;                       ///< the channels this command named, for the next one
    };

    namespace detail
    {
        struct Range
        {
            long from = 0;
            long to = 0;
            long by = 1;
        };

        struct Selection
        {
            std::vector<Range> ranges;
        };

        struct Entry
        {
            double from = 0;
            double to = 0;
        };

        struct Target
        {
            unsigned abs;
            int pos;
        };

        inline double jsRound(double v)
        {
            return std::floor(v + 0.5);
        }

        inline int pctToDmx(long p)
        {
            return int(jsRound((double(std::min(100L, std::max(0L, p))) * 255.0) / 100.0));
        }

        inline int clamp255(double v)
        {
            return int(std::min(255.0, std::max(0.0, v)));
        }

        inline bool isSpace(char c)
        {
            return c == ' ' || c == '\t' || c == '\r' || c == '\n' || c == '\f' || c == '\v';
        }

        /** The same split as the web parser: the words are cut out of the text, whatever is left stays in pieces */
        inline std::vector<std::string> tokenize(const std::string &textIn)
        {
            // ASCII upper case only; everything else stays as it is (and ends up as an unknown word)
            std::string text;
            text.reserve(textIn.size());
            for (char c : textIn)
                text.push_back((c >= 'a' && c <= 'z') ? char(c - 'a' + 'A') : c);

            // "ENTER" is the key of the same name
            std::string cleaned;
            for (size_t i = 0; i < text.size();)
            {
                if (text.compare(i, 5, "ENTER") == 0)
                {
                    cleaned.push_back(' ');
                    i += 5;
                }
                else
                {
                    cleaned.push_back(text[i]);
                    i++;
                }
            }

            static const char *words[] = {"AT", "THRU", "FULL", "ZERO", "BY", "OF", "AND", "+%", "-%", "%"};
            std::string spaced;
            for (size_t i = 0; i < cleaned.size();)
            {
                bool matched = false;
                for (const char *w : words)
                {
                    const size_t len = std::char_traits<char>::length(w);
                    if (cleaned.compare(i, len, w) == 0)
                    {
                        spaced += ' ';
                        spaced += w;
                        spaced += ' ';
                        i += len;
                        matched = true;
                        break;
                    }
                }
                if (matched)
                    continue;

                const char c = cleaned[i];
                if (c == 'A' || c == 'T' || c == 'B' || c == '+' || c == '-')
                {
                    spaced += ' ';
                    spaced += c;
                    spaced += ' ';
                }
                else
                {
                    spaced += c;
                }
                i++;
            }

            std::vector<std::string> tokens;
            std::string cur;
            for (char c : spaced)
            {
                if (isSpace(c))
                {
                    if (cur.empty() == false)
                        tokens.push_back(cur);
                    cur.clear();
                }
                else
                {
                    cur.push_back(c);
                }
            }
            if (cur.empty() == false)
                tokens.push_back(cur);
            return tokens;
        }

        inline bool isKnown(const std::string &t)
        {
            static const char *known[] = {"AT", "A", "THRU", "T", "FULL", "ZERO", "BY", "B", "OF", "AND", "+", "-", "+%", "-%", "%"};
            for (const char *k : known)
                if (t == k)
                    return true;
            return false;
        }

        inline bool isNumber(const std::string &t)
        {
            if (t.empty())
                return false;
            for (char c : t)
                if (c < '0' || c > '9')
                    return false;
            return true;
        }

        /** at most 20 bytes of a word for a message, without cutting a UTF-8 character in two */
        inline std::string shortWord(const std::string &t)
        {
            size_t len = std::min<size_t>(t.size(), 20);
            while (len > 0 && len < t.size() && (static_cast<unsigned char>(t[len]) & 0xC0) == 0x80)
                len--;
            return t.substr(0, len);
        }

        inline size_t codePoints(const std::string &s)
        {
            size_t n = 0;
            for (char c : s)
                if ((static_cast<unsigned char>(c) & 0xC0) != 0x80)
                    n++;
            return n;
        }

        inline std::string join(const std::vector<std::string> &list, const std::string &sep)
        {
            std::string out;
            for (size_t i = 0; i < list.size(); i++)
            {
                if (i)
                    out += sep;
                out += list[i];
            }
            return out;
        }
    } // namespace detail

    /**
     * @param text the command as typed
     * @param universe the universe (1 based) that plain channel numbers belong to
     * @param fixtures the patched fixtures
     * @param current gives the current value of an absolute channel, for + - +% -%
     * @param lastTargets the targets the previous command left, for a command with no channels typed
     */
    inline Result evaluate(const std::string &text, unsigned universe, const std::vector<Fixture> &fixtures,
                           const std::function<int(unsigned)> &current, const std::vector<unsigned> &lastTargets)
    {
        using namespace detail;
        Result res;

        auto fail = [&res](const std::string &message) -> Result &
        {
            res.error = message;
            res.changes.clear();
            res.targets.clear();
            return res;
        };

        if (codePoints(text) > size_t(kMaxText))
            return fail("The command is too long.");

        const std::vector<std::string> tokens = tokenize(text);
        if (tokens.empty())
            return fail("Type a command first.");

        auto note = [&res](const std::string &s)
        {
            if (std::find(res.notes.begin(), res.notes.end(), s) == res.notes.end())
                res.notes.push_back(s);
        };

        enum Group { GroupChan, GroupFix, GroupValue };
        Group group = GroupChan;
        std::string last = "NONE";
        std::string expect;       // a word that still needs its number
        bool acted = false;       // AT, FULL, ZERO or a + - step was typed
        bool prevNum = false;     // the previous token was a number
        Selection ch, fix;
        double fromVal = 0, toVal = 0;
        std::vector<Entry> values;
        bool usedOf = false;
        bool haveVal = false;
        bool pending = false;     // a "%" came before the number
        bool haveLastNum = false; // the number just read, for a trailing "%"
        std::string lastNumSlot;
        long lastNumRaw = 0;

        auto isPlain = [](const std::string &l) { return l == "AT" || l == "THRU" || l == "FULL" || l == "ZERO"; };
        auto pct = [&note](long raw) -> int
        {
            if (raw > 100)
                note("percent above 100 was limited to 100");
            return pctToDmx(raw);
        };
        auto conv = [&pending, &pct](long raw) -> double
        {
            if (pending == false)
                return double(raw);
            pending = false;
            return double(pct(raw));
        };

        for (const std::string &t : tokens)
        {
            const bool wasHave = haveLastNum;
            const std::string wasSlot = lastNumSlot;
            const long wasRaw = lastNumRaw;
            haveLastNum = false;
            const bool isNum = isNumber(t);

            if (isNum == false)
            {
                if (isKnown(t) == false)
                    return fail("Unknown word \"" + shortWord(t) + "\".");

                if (expect.empty() == false)
                {
                    const bool ok = (expect == "AT" && (t == "FULL" || t == "ZERO" || t == "%"))
                                    || (expect == "THRU" && group == GroupValue && t == "%")
                                    || ((expect == "+" || expect == "-") && t == "%");
                    if (ok == false)
                        return fail(expect + " needs a number after it.");
                }
                prevNum = false;

                Selection &cur = (group == GroupFix) ? fix : ch;

                if (t == "AT" || t == "A")
                {
                    group = GroupValue; last = "AT"; expect = "AT"; acted = true;
                }
                else if (t == "THRU" || t == "T")
                {
                    if (group == GroupValue)
                    {
                        if (last != "AT" || haveVal == false)
                            return fail("THRU needs a value before it: AT 0 THRU 255.");
                    }
                    else if (cur.ranges.empty())
                    {
                        return fail("Put a number before THRU.");
                    }
                    last = "THRU"; expect = "THRU";
                }
                else if (t == "FULL")
                {
                    group = GroupValue; fromVal = toVal = 255; last = "FULL"; haveVal = true; acted = true; expect.clear();
                }
                else if (t == "ZERO")
                {
                    group = GroupValue; fromVal = toVal = 0; last = "ZERO"; haveVal = true; acted = true; expect.clear();
                }
                else if (t == "BY" || t == "B")
                {
                    if (group == GroupValue)
                        return fail("BY goes with channels or fixtures: 1 THRU 9 BY 2.");
                    if (cur.ranges.empty())
                        return fail("Put a number before BY.");
                    last = "BY"; expect = "BY";
                }
                else if (t == "OF")
                {
                    if (usedOf)
                        return fail("OF can only be used once.");
                    if (group == GroupValue)
                        return fail("OF comes before AT: 1 OF 2 AT 50.");
                    group = GroupFix; last = "OF"; expect = "OF"; usedOf = true;
                }
                else if (t == "AND")
                {
                    if (group == GroupValue)
                    {
                        // value list: "AT 50 AND 70 AND FULL"
                        if (isPlain(last) == false)
                            return fail("AND between values works with plain values only, not with + - or %-steps.");
                        if (haveVal == false)
                            return fail("Put a value before AND, e.g. \"AT 50 AND 70\".");
                        Entry e;
                        if (last == "FULL") { e.from = 255; e.to = 255; }
                        else if (last == "ZERO") { e.from = 0; e.to = 0; }
                        else { e.from = fromVal; e.to = toVal; }
                        values.push_back(e);
                        fromVal = toVal = 0; pending = false; haveVal = false; last = "AT"; expect = "AT";
                        continue;
                    }
                    if (cur.ranges.empty())
                        return fail(std::string("Put a ") + (group == GroupFix ? "fixture" : "channel") + " number before AND.");
                    last = "AND"; expect = "AND";
                }
                else if (t == "+" || t == "-" || t == "+%" || t == "-%")
                {
                    group = GroupValue;
                    last = (t == "+") ? "PLUS" : (t == "-") ? "MINUS" : (t == "+%") ? "PLUSPERCENT" : "MINUSPERCENT";
                    expect = t;
                    acted = true;
                }
                else if (t == "%")
                {
                    if (group != GroupValue)
                        return fail("Use % with a value: AT % 50.");
                    if (wasHave)
                    {
                        // a % after the number: "AT 50 %"
                        if (last == "AT" && wasSlot == "at")
                            fromVal = toVal = pct(wasRaw);
                        else if (last == "THRU" && wasSlot == "to")
                            toVal = pct(wasRaw);
                        else if (last == "PLUS" || last == "MINUS")
                            toVal = pct(wasRaw);
                        else
                            return fail("Put % before the number: AT % 50.");
                    }
                    else if (last == "PLUS" || last == "MINUS")
                    {
                        // "+ %" is "+%"
                        last = (last == "PLUS") ? "PLUSPERCENT" : "MINUSPERCENT";
                        expect = (last == "PLUSPERCENT") ? "+%" : "-%";
                    }
                    else
                    {
                        pending = true; expect = "%"; // "AT % 50"
                    }
                }
                continue;
            }

            // ---- a number
            if (t.size() > size_t(kMaxDigits))
                return fail("A number is too large.");
            const long n = std::stol(t);
            const bool adjacent = prevNum;
            prevNum = true;
            expect.clear();

            if (adjacent)
                return fail(group == GroupValue ? "Put AND between values." : "Put THRU, BY or AND between the numbers.");

            if (group == GroupValue)
            {
                if (last == "FULL" || last == "ZERO")
                    return fail(last + " takes no number.");
                haveVal = true;
                haveLastNum = true; lastNumSlot.clear(); lastNumRaw = n;
                if (last == "AT")
                {
                    fromVal = toVal = conv(n); lastNumSlot = "at";
                }
                else if (last == "THRU")
                {
                    toVal = conv(n); lastNumSlot = "to";
                }
                else
                {
                    toVal = double(n); // PLUS, MINUS, PLUSPERCENT, MINUSPERCENT
                }
                continue;
            }

            Selection &sel = (group == GroupFix) ? fix : ch;
            const char *what = (group == GroupFix) ? "Fixtures" : "Channels";
            if (last == "BY")
            {
                if (n < 1)
                    return fail("BY needs 1 or more.");
                sel.ranges.back().by = n;
            }
            else if (last == "THRU")
            {
                if (n < 1)
                    return fail(std::string(what) + " start at 1.");
                sel.ranges.back().to = n;
            }
            else
            {
                if (n < 1)
                    return fail(std::string(what) + " start at 1.");
                if (sel.ranges.empty() == false && last != "AND")
                    return fail("Put AND between the numbers.");
                Range r;
                r.from = n; r.to = n; r.by = 1;
                sel.ranges.push_back(r);
            }
        }

        if (expect.empty() == false)
            return fail(expect + " needs a number after it.");
        if (acted == false)
            return fail("Say what to do: add AT <value>, FULL or ZERO.");

        if (values.empty() == false)
        {
            // finish the value list; it has to be plain values all the way
            if (isPlain(last) == false)
                return fail("AND between values works with plain values only, not with + - or %-steps.");
            if (haveVal == false)
                return fail("Put a value after AND, e.g. \"AT 50 AND 70\".");
            Entry e;
            if (last == "FULL") { e.from = 255; e.to = 255; }
            else if (last == "ZERO") { e.from = 0; e.to = 0; }
            else { e.from = fromVal; e.to = toVal; }
            values.push_back(e);
        }
        auto valueFor = [&values](int pos) -> const Entry &
        {
            return values[size_t(std::min(pos, int(values.size()) - 1))];
        };

        // a range with its ends the right way round, limited to what can exist, in the order typed without duplicates
        auto expand = [](const Selection &sel, long cap)
        {
            std::vector<long> out;
            for (const Range &r : sel.ranges)
            {
                const long a = std::min(r.from, r.to);
                const long b = std::min(std::max(r.from, r.to), cap);
                for (long n = a; n <= b; n += r.by)
                    if (std::find(out.begin(), out.end(), n) == out.end())
                        out.push_back(n);
            }
            return out;
        };
        auto above = [](const Selection &sel, long limit)
        {
            for (const Range &r : sel.ranges)
                if (std::max(r.from, r.to) > limit)
                    return true;
            return false;
        };

        std::vector<std::vector<Target>> groups; // one entry per ramp step

        if (fix.ranges.empty() == false)
        {
            if (ch.ranges.empty())
                return fail("Name a channel before OF, e.g. \"1 OF 1 THRU 8 AT % 50\".");
            if (fixtures.empty())
                return fail("No fixtures known yet. Define fixtures in QLC+, then load the workspace in the Fixtures panel.");
            if (above(ch, kMaxChannel))
                note("channels above 512 do not exist");
            const std::vector<long> chans = expand(ch, kMaxChannel);
            std::vector<long> missing;
            for (long n : expand(fix, kMaxList))
            {
                const Fixture *f = nullptr;
                for (const Fixture &x : fixtures)
                    if (x.n == n)
                    {
                        f = &x;
                        break;
                    }
                if (f == nullptr)
                {
                    missing.push_back(n);
                    continue;
                }
                std::vector<Target> grp;
                for (size_t pos = 0; pos < chans.size(); pos++)
                {
                    const long c = chans[pos];
                    if (c >= 1 && c <= long(f->channels))
                        grp.push_back({f->universe * kMaxChannel + f->address + unsigned(c), int(pos)});
                }
                if (grp.size() < chans.size())
                    note("fixture " + std::to_string(n) + " has only " + std::to_string(f->channels) + " channels");
                groups.push_back(grp);
            }
            if (missing.empty() == false)
            {
                if (missing.size() == 1)
                {
                    note("fixture " + std::to_string(missing[0]) + " does not exist");
                }
                else
                {
                    std::string list;
                    for (size_t i = 0; i < missing.size() && i < 3; i++)
                        list += (i ? ", " : "") + std::to_string(missing[i]);
                    note("fixtures " + list + (missing.size() > 3 ? " ..." : "") + " do not exist");
                }
            }
            if (groups.empty())
                return fail(res.notes.empty() ? std::string("No matching fixtures.") : join(res.notes, "; "));
        }
        else if (ch.ranges.empty() == false)
        {
            if (above(ch, kMaxChannel))
                note("channels above 512 do not exist");
            const std::vector<long> chans = expand(ch, kMaxChannel);
            std::vector<Target> all;
            for (size_t pos = 0; pos < chans.size(); pos++)
                all.push_back({(universe - 1) * kMaxChannel + unsigned(chans[pos]), int(pos)});
            if (all.empty())
                return fail("There are no channels in 1-512.");
            // with a value list the channels are one group (each gets its own value); otherwise every channel is a ramp step of its own
            if (values.empty() == false)
            {
                groups.push_back(all);
            }
            else
            {
                for (const Target &x : all)
                    groups.push_back({{x.abs, 0}});
            }
        }
        else
        {
            // no channels typed: the channels of the last command that named some
            if (lastTargets.empty())
                return fail("Nothing selected yet.");
            std::vector<Target> all;
            for (size_t pos = 0; pos < lastTargets.size(); pos++)
                all.push_back({lastTargets[pos], int(pos)});
            if (values.empty() == false)
            {
                groups.push_back(all);
            }
            else
            {
                for (const Target &x : all)
                    groups.push_back({{x.abs, 0}});
            }
        }

        std::vector<unsigned> targets;
        for (const std::vector<Target> &g : groups)
            for (const Target &x : g)
                targets.push_back(x.abs);
        if (targets.size() > kMaxChanges)
            return fail("That is more than " + std::to_string(kMaxChanges) + " channels.");
        if (targets.empty())
            return fail(res.notes.empty() ? std::string("Nothing to do.") : join(res.notes, "; "));

        const int span = int(groups.size()) - 1;
        const double delta = (toVal != fromVal && span > 0) ? (toVal - fromVal) / span : 0;

        for (size_t i = 0; i < groups.size(); i++)
        {
            const double v = fromVal + delta * double(i);
            for (const Target &x : groups[i])
            {
                const double cur = current ? double(current(x.abs)) : 0.0;
                double val;
                if (values.empty() == false)
                {
                    const Entry &e = valueFor(x.pos);
                    val = jsRound(e.from + ((e.to != e.from && span > 0) ? ((e.to - e.from) / span) * double(i) : 0));
                }
                else if (last == "PLUS")
                    val = cur + toVal;
                else if (last == "MINUS")
                    val = cur - toVal;
                else if (last == "PLUSPERCENT")
                    val = jsRound(cur * (1 + toVal / 100));
                else if (last == "MINUSPERCENT")
                    val = jsRound(cur - cur * (toVal / 100));
                else if (last == "ZERO")
                    val = 0;
                else if (last == "FULL")
                    val = 255;
                else
                    val = jsRound(v);

                if (val > 255)
                    note("values above 255 were limited to 255");
                res.changes.push_back({x.abs, clamp255(val)});
            }
        }

        res.targets = targets;
        return res;
    }
} // namespace keypad

#endif // KEYPADMATH_H
