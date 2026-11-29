/*
  Q Light Controller Plus
  keypadparser.h

  Copyright (c) Massimo Callegari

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

#ifndef KEYPADPARSER_H
#define KEYPADPARSER_H

#include <functional>
#include <vector>
#include <QStringList>
#include <QPair>

#include "scenevalue.h"

class KeyPadParser final
{
public:
    KeyPadParser();

    enum KeyPadCommands
    {
        CommandNone,
        CommandAT,
        CommandTHRU,
        CommandFULL,
        CommandZERO,
        CommandBY,
        CommandPlus,
        CommandPlusPercent,
        CommandMinus,
        CommandMinusPercent
    };

    /** Parse a string command from the UI Keypad.
     *  @param doc: reference to the project document
     *  @param command: the command as string
     *  @param uniData: universe data to compute percentage increase/decrease
     *
     *  @return a list of SceneValues
     */
    QList<SceneValue> parseCommand(Doc *doc, QString command, QByteArray &uniData);

    /** Parse a command with the extended grammar of the modern web keypad, on top of the one of
     *  parseCommand(): "%" (percent of 255: 5 AT % 50), "OF" (channels of fixtures: 1 THRU 3 OF 2 AT FULL,
     *  fixture numbers follow the order the fixtures were added in), "AND" (1 THRU 4 AND 9 AND 12 THRU 14)
     *  and value lists (1 AND 2 AND 3 AT 50 AND 70: the last value repeats).
     *  A command that is incomplete or unclear is refused as a whole and changes nothing (e.g. "5" or "5 AT").
     *  The rules are in keypadmath.h and are tested against the same cases as the web keypad.
     *  @param doc: reference to the project document
     *  @param command: the command as string
     *  @param universe: universe (0 based) of the plain channel numbers; OF uses the fixtures own universe
     *  @param current: gives the current value of an absolute channel (universe << 9 | channel), for + - +% -%
     *  @param changes: absolute channel (universe << 9 | channel, 0 based) and new value
     *  @param notes: things that were skipped (a fixture that does not exist, channels it does not have)
     *  @param error: what is wrong when false is returned
     *
     *  @return true when the command was understood
     */
    bool evaluate(Doc *doc, const QString &command, quint32 universe,
                  std::function<uchar(quint32)> current,
                  QList<QPair<quint32, uchar>> &changes,
                  QStringList &notes, QString &error);

    /** Forget the channels the last command named (what "AT FULL" alone applies to) */
    void clearSelection();

private:
    QVector<quint16> m_channels;
    std::vector<unsigned> m_lastTargets; // absolute channels (1 based) of the last evaluate() command that named some
};

#endif // KEYPADPARSER_H
