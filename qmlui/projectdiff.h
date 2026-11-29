/*
  Q Light Controller Plus
  projectdiff.h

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

#ifndef PROJECTDIFF_H
#define PROJECTDIFF_H

#include <QStringList>
#include <QByteArray>

/**
 * Tells what changed between two versions of a project (or fixture definition, or input profile) from their XML,
 * in plain words, for the "your project has changes" questions: "Added Function "Chase 1" (Chaser)",
 * "Removed Fixture "MOVILED BEAM [2]"", "Changed Widget "Floor pad": Zone, 2 more settings".
 *
 * Elements are paired by their identity (ID, Name, Caption...), not by position, so moving things around in the
 * file is not a change. Nothing here touches the application: it only needs QtCore.
 */
namespace ProjectDiff
{
    /** What changed from \a before to \a after, one line each; empty when nothing did */
    QStringList describe(const QByteArray &before, const QByteArray &after);

    /** \a lines cut to \a maxLines, ending with "... and N more changes" when there were more */
    QStringList limited(const QStringList &lines, int maxLines);
}

#endif // PROJECTDIFF_H
