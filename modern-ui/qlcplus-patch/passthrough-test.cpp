// Standalone checks of mergePassthrough / parseChannelList / formatChannelList (the header Universe uses).
#include <cstdio>
#include <string>
#include "passthroughmath.h"

static int failures = 0;
#define EXPECT(got, want, ...) do { if ((got) != (want)) { failures++; std::printf("FAIL: "); std::printf(__VA_ARGS__); std::printf(" -> got %d, want %d\n", int(got), int(want)); } } while (0)

// helpers: parse a list and ask about a channel (1-based)
static bool g_set[512];
static bool parse(const char *text) { return parseChannelList(text, g_set); }
static bool has(int ch) { return g_set[ch - 1]; }
static int countSet() { int n = 0; for (int i = 0; i < 512; i++) n += g_set[i] ? 1 : 0; return n; }
static std::string roundTrip(const char *text) { bool s[512]; if (!parseChannelList(text, s)) return "INVALID"; return formatChannelList(s); }

int main()
{
    // highest value wins (mode 0): the classic merge
    EXPECT(mergePassthrough(0, true, 100, 200, false), 200, "htp: console higher");
    EXPECT(mergePassthrough(0, true, 200, 100, false), 200, "htp: qlc higher");
    EXPECT(mergePassthrough(0, true, 0, 0, false), 0, "htp: both idle");
    EXPECT(mergePassthrough(0, false, 100, 200, false), 200, "htp: ignores the channel list");

    // console on top (mode 1): the input replaces QLC+ on the owned channels, zero included
    EXPECT(mergePassthrough(1, true, 255, 0, false), 0, "top: console 0 beats QLC+ 255");
    EXPECT(mergePassthrough(1, true, 0, 77, false), 77, "top: console 77 over QLC+ 0");
    EXPECT(mergePassthrough(1, true, 100, 200, false), 200, "top: console above");
    EXPECT(mergePassthrough(1, true, 200, 100, false), 100, "top: console below still wins");
    EXPECT(mergePassthrough(1, false, 180, 0, false), 180, "top: channel not owned, QLC+ keeps it");
    EXPECT(mergePassthrough(1, false, 0, 90, false), 0, "top: channel not owned, console shows nothing");

    // console underneath (mode 2): QLC+ wins whenever it drives the channel
    EXPECT(mergePassthrough(2, true, 10, 255, false), 10, "below: QLC+ 10 beats console 255");
    EXPECT(mergePassthrough(2, true, 0, 255, false), 255, "below: QLC+ idle, console shows");
    EXPECT(mergePassthrough(2, true, 0, 0, false), 0, "below: both idle");

    // parked channels are above the console in every mode, even when parked at 0
    for (int mode = 0; mode <= 3; mode++)
        for (int owned = 0; owned < 2; owned++)
        {
            EXPECT(mergePassthrough(mode, owned, 0, 255, true), 0, "parked at 0, mode %d", mode);
            EXPECT(mergePassthrough(mode, owned, 90, 255, true), 90, "parked at 90, mode %d", mode);
            EXPECT(mergePassthrough(mode, owned, 255, 0, true), 255, "parked at 255, mode %d", mode);
        }

    // console on top, zero releases (mode 3)
    EXPECT(mergePassthrough(3, true, 255, 77, false), 77, "release: console 77 wins over QLC+ 255");
    EXPECT(mergePassthrough(3, true, 255, 1, false), 1, "release: console 1 already wins");
    EXPECT(mergePassthrough(3, true, 0, 77, false), 77, "release: console 77 over QLC+ 0");
    EXPECT(mergePassthrough(3, true, 255, 0, false), 255, "release: console 0 releases, QLC+ keeps 255");
    EXPECT(mergePassthrough(3, true, 0, 0, false), 0, "release: both idle");
    EXPECT(mergePassthrough(3, false, 180, 99, false), 180, "release: channel not owned, QLC+ keeps its value");
    EXPECT(mergePassthrough(3, false, 0, 99, false), 0, "release: channel not owned, console shows nothing");

    // console underneath, as described: the console cannot touch a channel QLC+ sets above 0,
    // but changes the channels QLC+ leaves at 0
    for (int q = 1; q < 256; q += 7)
        for (int c = 0; c < 256; c += 5)
            EXPECT(mergePassthrough(2, true, (unsigned char) q, (unsigned char) c, false), q, "underneath: QLC+ %d locks the channel against console %d", q, c);
    for (int c = 0; c < 256; c += 5)
        EXPECT(mergePassthrough(2, true, 0, (unsigned char) c, false), c, "underneath: QLC+ 0, console %d changes the channel", c);

    // an unknown mode behaves like the classic one
    EXPECT(mergePassthrough(9, true, 100, 200, false), 200, "unknown mode");

    // exhaustive: result is always one of the two inputs, never invented
    for (int mode = 0; mode <= 3; mode++)
        for (int owned = 0; owned < 2; owned++)
            for (int v = 0; v < 256; v += 5)
                for (int c = 0; c < 256; c += 5)
                    for (int parked = 0; parked < 2; parked++)
                    {
                        unsigned char r = mergePassthrough(mode, owned, (unsigned char) v, (unsigned char) c, parked);
                        if (r != v && r != c) { failures++; std::printf("FAIL: invented value %d (mode %d v %d c %d)\n", r, mode, v, c); }
                        if (parked && r != v) { failures++; std::printf("FAIL: parked changed (mode %d)\n", mode); }
                    }

    // channel lists: "," separates, "-" is through
    EXPECT(parse("1,5-12,512"), true, "list 1,5-12,512 parses");
    EXPECT(countSet(), 1 + 8 + 1, "1,5-12,512 holds 10 channels");
    EXPECT(has(1), true, "1 in list");
    EXPECT(has(2), false, "2 not in list");
    EXPECT(has(4), false, "4 not in list");
    EXPECT(has(5), true, "5 in list");
    EXPECT(has(12), true, "12 in list");
    EXPECT(has(13), false, "13 not in list");
    EXPECT(has(511), false, "511 not in list");
    EXPECT(has(512), true, "512 in list");

    EXPECT(parse("1-512"), true, "full range"); EXPECT(countSet(), 512, "full range holds 512");
    EXPECT(parse("7"), true, "single channel"); EXPECT(countSet(), 1, "single channel holds 1"); EXPECT(has(7), true, "7 in list");
    EXPECT(parse(" 3 , 10 - 12 "), true, "spaces ignored"); EXPECT(countSet(), 4, "spaces list holds 4");
    EXPECT(parse("12-5"), true, "reversed range"); EXPECT(countSet(), 8, "reversed range holds 8"); EXPECT(has(5), true, "reversed 5"); EXPECT(has(12), true, "reversed 12");
    EXPECT(parse("1,1,1-3,2"), true, "overlaps"); EXPECT(countSet(), 3, "overlaps hold 3");
    EXPECT(parse(""), true, "empty list is valid"); EXPECT(countSet(), 0, "empty list holds nothing");

    // a bad text is refused and leaves the previous set untouched
    EXPECT(parse("1,5-12,512"), true, "reload");
    const char *bad[] = { "0", "513", "1,0", "5-", "-5", "1,,2", "1,", ",1", "a", "1-2-3", "1;2", "1..5", "99999999999", "1 2" };
    for (const char *b : bad)
    {
        EXPECT(parse(b), false, "'%s' must be refused", b);
        EXPECT(countSet(), 10, "'%s' must leave the set untouched", b);
    }

    // formatting: shortest form, round trips
    if (roundTrip("1,5-12,512") != "1,5-12,512") { failures++; std::printf("FAIL: round trip 1,5-12,512 -> %s\n", roundTrip("1,5-12,512").c_str()); }
    if (roundTrip("12-5,1,512") != "1,5-12,512") { failures++; std::printf("FAIL: normalise -> %s\n", roundTrip("12-5,1,512").c_str()); }
    if (roundTrip("1-512") != "1-512") { failures++; std::printf("FAIL: full -> %s\n", roundTrip("1-512").c_str()); }
    if (roundTrip("1,2") != "1,2") { failures++; std::printf("FAIL: pair -> %s\n", roundTrip("1,2").c_str()); }
    if (roundTrip("1,2,3") != "1-3") { failures++; std::printf("FAIL: three -> %s\n", roundTrip("1,2,3").c_str()); }
    if (roundTrip("") != "") { failures++; std::printf("FAIL: empty -> %s\n", roundTrip("").c_str()); }
    if (roundTrip("5,5") != "5") { failures++; std::printf("FAIL: dup -> %s\n", roundTrip("5,5").c_str()); }

    std::printf(failures ? "%d FAILURES\n" : "all checks passed\n", failures);
    return failures ? 1 : 0;
}
