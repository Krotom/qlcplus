/*
  Q Light Controller Plus
  updatemath.h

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

#ifndef UPDATEMATH_H
#define UPDATEMATH_H

#include <algorithm>
#include <string>
#include <vector>

/**
 * The decisions of the update check, in plain C++ (no Qt, no network) so that they can be tested on their own
 * (modern-ui/qlcplus-patch/updatemath-test.cpp). The application part is qmlui/updatechecker.cpp.
 *
 * Release tags look like  v5.3.1-modern.2  : the QLC+ version the work is based on (5.3.1) and the number of the
 * build on top of it (modern.2). A plain  v5.4.0  or  5.4  works as well, a suffix such as  -rc1  or  -beta  marks a
 * version that is older than the release of the same number.
 */
namespace update
{
    struct Version
    {
        bool valid = false;
        int part[4] = {0, 0, 0, 0}; ///< 5.3.1  ->  5, 3, 1, 0
        int build = 0;              ///< the N of "-modern.N"
        bool pre = false;           ///< "-rc1", "-beta", "-alpha": before the release with the same numbers
    };

    namespace detail
    {
        inline bool isDigit(char c)
        {
            return c >= '0' && c <= '9';
        }

        /** the number at s[pos...] (at most 6 digits), pos moves behind it; false when there is none */
        inline bool readNumber(const std::string &s, size_t &pos, int &out)
        {
            size_t start = pos;
            long v = 0;
            while (pos < s.size() && isDigit(s[pos]) && pos - start < 6)
            {
                v = v * 10 + (s[pos] - '0');
                pos++;
            }
            if (pos == start)
                return false;
            // a number that is longer than 6 digits is not a version
            if (pos < s.size() && isDigit(s[pos]))
                return false;
            out = int(v);
            return true;
        }

        inline std::string lower(std::string s)
        {
            for (char &c : s)
                if (c >= 'A' && c <= 'Z')
                    c = char(c - 'A' + 'a');
            return s;
        }
    } // namespace detail

    /** "v5.3.1-modern.2", "5.3.1", "5.4", "V5.4.0-rc1" ... ; anything else is not valid */
    inline Version parseVersion(const std::string &text)
    {
        using namespace detail;
        Version v;
        size_t pos = 0;
        if (pos < text.size() && (text[pos] == 'v' || text[pos] == 'V'))
            pos++;

        int count = 0;
        while (count < 4)
        {
            int n = 0;
            if (readNumber(text, pos, n) == false)
                return Version();
            v.part[count++] = n;
            if (pos < text.size() && text[pos] == '.' && pos + 1 < text.size() && isDigit(text[pos + 1]))
                pos++;
            else
                break;
        }
        if (count < 2)
            return Version();

        // what is left: nothing, or a suffix that starts with - or +
        if (pos < text.size())
        {
            if (text[pos] != '-' && text[pos] != '+')
                return Version();
            const std::string suffix = lower(text.substr(pos + 1));
            if (suffix.rfind("modern.", 0) == 0)
            {
                size_t p = 7;
                int n = 0;
                if (readNumber(suffix, p, n) == false || p != suffix.size())
                    return Version();
                v.build = n;
            }
            else if (suffix.rfind("rc", 0) == 0 || suffix.rfind("beta", 0) == 0 || suffix.rfind("alpha", 0) == 0
                     || suffix.rfind("pre", 0) == 0 || suffix.rfind("dev", 0) == 0)
            {
                v.pre = true;
            }
            else
            {
                return Version();
            }
        }

        v.valid = true;
        return v;
    }

    /** -1 when a is older than b, 0 when equal, 1 when newer; an invalid version is older than any valid one */
    inline int compare(const Version &a, const Version &b)
    {
        if (a.valid != b.valid)
            return a.valid ? 1 : -1;
        for (int i = 0; i < 4; i++)
            if (a.part[i] != b.part[i])
                return a.part[i] < b.part[i] ? -1 : 1;
        if (a.build != b.build)
            return a.build < b.build ? -1 : 1;
        if (a.pre != b.pre)
            return a.pre ? -1 : 1;
        return 0;
    }

    /** true when the candidate tag is a valid version newer than the current one */
    inline bool isNewer(const std::string &candidate, const std::string &current)
    {
        const Version c = parseVersion(candidate);
        return c.valid && compare(c, parseVersion(current)) > 0;
    }

    struct Asset
    {
        std::string name;
        std::string url;
        long long size = 0;
    };

    /** the file a release offers for this system: platform is "windows", "linux" or "mac"; nullptr when there is none */
    inline const Asset *pickInstallerAsset(const std::vector<Asset> &assets, const std::string &platform)
    {
        const char *suffix = platform == "windows" ? "_setup.exe" : platform == "linux" ? ".appimage" : platform == "mac" ? ".dmg" : "";
        if (*suffix == '\0')
            return nullptr;
        const std::string want = suffix;
        for (const Asset &a : assets)
        {
            const std::string n = detail::lower(a.name);
            if (n.size() > want.size() && n.compare(n.size() - want.size(), want.size(), want) == 0)
                return &a;
        }
        return nullptr;
    }

    /** the release assets are only taken from the release downloads of the repository (owner/name) over https */
    inline bool isTrustedDownload(const std::string &url, const std::string &repo)
    {
        const std::string prefix = "https://github.com/" + repo + "/releases/download/";
        if (url.size() <= prefix.size() || url.compare(0, prefix.size(), prefix) != 0)
            return false;
        // no way out of that folder, no spaces or control characters
        if (url.find("..") != std::string::npos || url.find('\\') != std::string::npos)
            return false;
        for (char c : url)
            if (static_cast<unsigned char>(c) <= 0x20 || static_cast<unsigned char>(c) == 0x7F)
                return false;
        return true;
    }

    /** 64 hexadecimal digits */
    inline bool isSha256(const std::string &s)
    {
        if (s.size() != 64)
            return false;
        for (char c : s)
            if (!((c >= '0' && c <= '9') || (c >= 'a' && c <= 'f') || (c >= 'A' && c <= 'F')))
                return false;
        return true;
    }

    /** the checksum of a file out of the lines of a SHA256SUMS file:  "<64 hex digits>  <file name>" (or " *name") */
    inline bool findChecksum(const std::string &text, const std::string &fileName, std::string &hexOut)
    {
        size_t pos = 0;
        while (pos <= text.size())
        {
            size_t eol = text.find('\n', pos);
            std::string line = text.substr(pos, eol == std::string::npos ? std::string::npos : eol - pos);
            pos = (eol == std::string::npos) ? text.size() + 1 : eol + 1;
            while (!line.empty() && (line.back() == '\r' || line.back() == ' '))
                line.pop_back();
            if (line.size() < 66)
                continue;
            const std::string hex = line.substr(0, 64);
            std::string rest = line.substr(64);
            if (isSha256(hex) == false)
                continue;
            size_t i = 0;
            while (i < rest.size() && rest[i] == ' ')
                i++;
            if (i == 0)
                continue; // the digits have to be followed by a space
            if (i < rest.size() && rest[i] == '*')
                i++;
            if (rest.substr(i) == fileName)
            {
                hexOut = detail::lower(hex);
                return true;
            }
        }
        return false;
    }
} // namespace update

#endif // UPDATEMATH_H
