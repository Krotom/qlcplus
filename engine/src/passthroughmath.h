/*
  Q Light Controller Plus
  passthroughmath.h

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

#ifndef PASSTHROUGHMATH_H
#define PASSTHROUGHMATH_H

#include <string>

/**
 * How the DMX that comes into a universe (passthrough) meets the value QLC+ itself has for a channel.
 * Pure functions, so that they can be tested on their own.
 *
 * "owned" tells if the channel is one of the channels the console controls (see parseChannelList).
 *
 *   mode 0  highest value wins (the classic behaviour)
 *   mode 1  console on top: the input replaces the value of QLC+ on the owned channels
 *   mode 2  console underneath: QLC+ wins when it drives the channel (value above 0), the input fills the rest;
 *           the input can only change the channels QLC+ leaves at 0 (the owned list is not used)
 *   mode 3  console on top, zero releases: on the owned channels an input above 0 wins and QLC+ cannot touch the
 *           channel; an input of 0 releases it, QLC+ keeps its value
 *
 * A parked channel (Simple Desk override) keeps its own value in every mode.
 */
inline unsigned char mergePassthrough(int mode, bool owned, unsigned char value, unsigned char console, bool parked)
{
    if (parked)
        return value;

    switch (mode)
    {
        case 1:
            return owned ? console : value;

        case 2:
            return value != 0 ? value : console;

        case 3:
            return (owned && console != 0) ? console : value;

        case 0:
        default:
            return value < console ? console : value;
    }
}

/**
 * Parse a channel list such as "1,5-12,512": "," separates items, "-" means "through", channels are 1-based.
 * Spaces are ignored and a reversed range ("12-5") is accepted. Fills set[0..size-1] (0-based) and returns
 * true; returns false, leaving set untouched, on anything that is not a channel (0, 513, "a", "5-", "1,,2"...).
 * An empty text is a valid, empty list.
 */
inline bool parseChannelList(const std::string &text, bool *set, int size = 512)
{
    bool parsed[512] = { false };
    if (size < 1 || size > 512)
        return false;

    size_t pos = 0;
    const size_t len = text.size();
    auto skipSpaces = [&]() { while (pos < len && (text[pos] == ' ' || text[pos] == '	')) pos++; };

    skipSpaces();
    while (pos < len)
    {
        // one item: N or N-M
        int numbers[2] = { 0, 0 };
        int count = 0;
        while (true)
        {
            skipSpaces();
            size_t start = pos;
            long n = 0;
            while (pos < len && text[pos] >= '0' && text[pos] <= '9')
            {
                n = n * 10 + (text[pos] - '0');
                if (n > 100000)
                    return false;
                pos++;
            }
            if (pos == start || n < 1 || n > size)
                return false;
            numbers[count++] = int(n);
            skipSpaces();
            if (pos < len && text[pos] >= '0' && text[pos] <= '9')   // "1 2" is not a channel
                return false;
            if (count < 2 && pos < len && text[pos] == '-')
            {
                pos++;
                continue;
            }
            break;
        }

        int from = numbers[0];
        int to = count == 2 ? numbers[1] : numbers[0];
        if (to < from)
        {
            int t = from;
            from = to;
            to = t;
        }
        for (int c = from; c <= to; c++)
            parsed[c - 1] = true;

        if (pos < len)
        {
            if (text[pos] != ',')
                return false;
            pos++;
            skipSpaces();
            if (pos == len)   // trailing comma
                return false;
        }
    }

    for (int i = 0; i < size; i++)
        set[i] = parsed[i];
    return true;
}

/** The shortest text parseChannelList turns back into the same set, for example "1,5-12,512"; "" for none */
inline std::string formatChannelList(const bool *set, int size = 512)
{
    std::string out;
    int i = 0;
    while (i < size)
    {
        if (!set[i])
        {
            i++;
            continue;
        }
        int j = i;
        while (j + 1 < size && set[j + 1])
            j++;
        if (!out.empty())
            out += ',';
        out += std::to_string(i + 1);
        if (j > i)
            out += (j == i + 1 ? "," : "-") + std::to_string(j + 1);
        i = j + 1;
    }
    return out;
}

#endif // PASSTHROUGHMATH_H
