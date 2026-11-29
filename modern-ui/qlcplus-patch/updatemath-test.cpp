// Tests of the update decisions (engine/src/updatemath.h): version parsing and comparing, the installer a release offers,
// which downloads are trusted, checksum files.
//
//   g++ -std=c++17 -Wall -Wextra -I engine/src modern-ui/qlcplus-patch/updatemath-test.cpp -o updatemath-test && ./updatemath-test
//
// (run it from the source folder)
#include <iostream>
#include <string>
#include <vector>

#include "updatemath.h"

static int failures = 0;
static int checks = 0;

static void check(bool ok, const std::string &what)
{
    checks++;
    if (ok)
        return;
    failures++;
    std::cout << "  FAIL " << what << "\n";
}

static void newer(const std::string &a, const std::string &b, bool expect)
{
    check(update::isNewer(a, b) == expect, "isNewer(\"" + a + "\", \"" + b + "\") should be " + (expect ? "true" : "false"));
}

int main()
{
    using namespace update;

    // ---- parsing
    check(parseVersion("v5.3.1-modern.2").valid, "v5.3.1-modern.2 is valid");
    check(parseVersion("v5.3.1-modern.2").build == 2, "build number 2");
    check(parseVersion("5.3.1").valid && parseVersion("5.3.1").part[2] == 1, "5.3.1");
    check(parseVersion("5.4").valid && parseVersion("5.4").part[2] == 0, "5.4 reads as 5.4.0");
    check(parseVersion("V5.4.0-rc1").pre, "rc1 is a pre release");
    check(parseVersion("5.3.1.2").part[3] == 2, "four numbers");
    check(parseVersion("5.3.1+modern.4").build == 4, "+ instead of -");
    check(parseVersion("v5.3.1-MODERN.7").build == 7, "upper case suffix");
    for (const char *bad : {"", "v", "5", "abc", "5.", "5..3", ".5.3", "5.3.1-", "5.3.1-modern", "5.3.1-modern.", "5.3.1-modern.x",
                            "5.3.1-modern.2x", "5.3.1x", "5.3.1 GIT", "5.3.1.2.3", "5.3.1-weird", "1234567.1", "5.-3", " 5.3", "5.3 "})
        check(parseVersion(bad).valid == false, std::string("\"") + bad + "\" is not a version");

    // ---- comparing
    newer("v5.3.1-modern.2", "v5.3.1-modern.1", true);
    newer("v5.3.1-modern.1", "v5.3.1-modern.1", false);
    newer("v5.3.1-modern.1", "v5.3.1-modern.2", false);
    newer("v5.4.0", "v5.3.1-modern.9", true);
    newer("v5.3.1-modern.1", "v5.3.1", true);
    newer("v5.3.1", "v5.3.1-modern.1", false);
    newer("v5.3.2", "v5.3.1-modern.9", true);
    newer("v5.10.0", "v5.9.0", true);      // numbers, not text
    newer("v6.0.0", "v5.99.99", true);
    newer("v5.3.1", "v5.3.1-rc1", true);    // the release is after its candidate
    newer("v5.3.1-rc1", "v5.3.1", false);
    newer("v5.3.1-rc1", "v5.3.0", true);
    newer("nonsense", "v5.3.1", false);     // a tag that is not a version is never an update
    newer("", "v5.3.1", false);
    newer("v5.3.2", "nonsense", true);      // a build that does not know its version takes any valid release
    check(compare(parseVersion("5.3"), parseVersion("5.3.0")) == 0, "5.3 equals 5.3.0");

    // ---- the installer of a release
    std::vector<Asset> assets = {
        {"QLC+_Modern_5.3.1-modern.2_portable.zip", "https://github.com/o/r/releases/download/v/a.zip", 1},
        {"QLC+_Modern_5.3.1-modern.2_Setup.exe", "https://github.com/o/r/releases/download/v/b.exe", 2},
        {"qlcplus-5.3.1-modern.2-x86_64.AppImage", "https://github.com/o/r/releases/download/v/c.AppImage", 3},
        {"QLC+_5.3.1-modern.2.dmg", "https://github.com/o/r/releases/download/v/d.dmg", 4},
        {"SHA256SUMS", "https://github.com/o/r/releases/download/v/sums", 5},
    };
    check(pickInstallerAsset(assets, "windows") && pickInstallerAsset(assets, "windows")->size == 2, "windows installer");
    check(pickInstallerAsset(assets, "linux") && pickInstallerAsset(assets, "linux")->size == 3, "linux AppImage");
    check(pickInstallerAsset(assets, "mac") && pickInstallerAsset(assets, "mac")->size == 4, "mac dmg");
    check(pickInstallerAsset(assets, "amiga") == nullptr, "unknown system");
    check(pickInstallerAsset({}, "windows") == nullptr, "no assets");
    check(pickInstallerAsset({{"setup.exe.txt", "u", 1}}, "windows") == nullptr, "only a name that ends right counts");

    // ---- trusted downloads
    const std::string repo = "Krotom/qlcplus";
    check(isTrustedDownload("https://github.com/Krotom/qlcplus/releases/download/v5.3.1-modern.2/a.exe", repo), "release download");
    check(!isTrustedDownload("http://github.com/Krotom/qlcplus/releases/download/v1/a.exe", repo), "http is refused");
    check(!isTrustedDownload("https://github.com/Krotom/other/releases/download/v1/a.exe", repo), "other repository");
    check(!isTrustedDownload("https://github.com.evil.example/Krotom/qlcplus/releases/download/v1/a.exe", repo), "look alike host");
    check(!isTrustedDownload("https://github.com/Krotom/qlcplus/releases/download/../../../evil/a.exe", repo), "path climbing");
    check(!isTrustedDownload("https://github.com/Krotom/qlcplus/releases/download/v1/a b.exe", repo), "space");
    check(!isTrustedDownload("https://github.com/Krotom/qlcplus/releases/download/v1/a\\b.exe", repo), "backslash");
    check(!isTrustedDownload("https://github.com/Krotom/qlcplus/releases/download/", repo), "nothing after the folder");
    check(!isTrustedDownload("", repo), "empty");

    // ---- checksums
    const std::string h1(64, 'a'), h2 = std::string(63, 'B') + "c";
    const std::string sums = h1 + "  one.exe\r\n" + h2 + " *two.zip\n\n# a comment\n" + h1 + "  QLC+_Modern_5.3.1_Setup.exe";
    std::string out;
    check(findChecksum(sums, "one.exe", out) && out == h1, "first line (CRLF)");
    check(findChecksum(sums, "two.zip", out) && out == std::string(63, 'b') + "c", "binary marker, lower case result");
    check(findChecksum(sums, "QLC+_Modern_5.3.1_Setup.exe", out) && out == h1, "last line without a newline");
    check(!findChecksum(sums, "three.exe", out), "unknown file");
    check(!findChecksum(sums, "one", out), "part of a name does not count");
    check(!findChecksum(h1 + "one.exe", "one.exe", out), "digits and name need a space between them");
    check(!findChecksum(std::string(63, 'a') + "  one.exe", "one.exe", out), "63 digits");
    check(!findChecksum(std::string(63, 'a') + "g  one.exe", "one.exe", out), "not hexadecimal");
    check(!findChecksum("", "one.exe", out), "empty text");
    check(isSha256(h1) && !isSha256("xyz"), "isSha256");

    std::cout << (checks - failures) << " of " << checks << " checks passed\n";
    return failures ? 1 : 0;
}
