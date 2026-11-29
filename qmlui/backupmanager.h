/*
  Q Light Controller Plus
  backupmanager.h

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

#ifndef BACKUPMANAGER_H
#define BACKUPMANAGER_H

#include <QObject>
#include <QVariantList>
#include <QString>

/**
 * Protects the show file.
 *
 *  - safe write helpers: a freshly written project is verified (well-formed XML with the Workspace root)
 *    and only then swapped in for the real file, in one atomic step where the OS allows it;
 *  - rolling backups: the previous version of a project is copied to
 *    <project folder>/backups/<project name>/<yyyyMMdd-HHmmss>.qxw before a save replaces it, and once when the
 *    project is opened (<...>-opened.qxw). The newest 30 are kept, plus one per day for the 14 days before that;
 *  - the list of backups for the restore dialog.
 */
class BackupManager : public QObject
{
    Q_OBJECT

public:
    explicit BackupManager(QObject *parent = nullptr);

    /** Number of newest backups that are always kept */
    static constexpr int KeepNewest = 30;
    /** Older backups: one per day is kept for this many days */
    static constexpr int KeepDailyDays = 14;

    /** The folder holding the backups of $projectFile */
    static QString backupFolder(const QString &projectFile);

    /** Copy the current content of $projectFile into its backup folder, unless it is the same as the newest backup */
    bool backupBeforeSave(const QString &projectFile);

    /** Same, for a project that has just been opened: the "as it was when opened" snapshot */
    bool backupOpened(const QString &projectFile);

    /** true when $fileName is a complete, well-formed workspace file */
    static bool verifyWorkspaceFile(const QString &fileName, QString *error = nullptr);

    /** Replace $dest with $temp. On Windows this is a single MoveFileEx call, elsewhere the old file is
     *  set aside and put back if the rename fails: the destination is never left missing. */
    static bool replaceFile(const QString &temp, const QString &dest, QString *error = nullptr);

    /** The backups of $projectFile, newest first, as maps for QML:
     *  path, name, dateTime (ISO), dateText, ago, size, sizeText, fixtures, functions, opened */
    Q_INVOKABLE QVariantList backups(const QString &projectFile);

    /** Open the backup folder of $projectFile in the file manager */
    Q_INVOKABLE void openFolder(const QString &projectFile);

    Q_INVOKABLE QString folderOf(const QString &projectFile) const;

private:
    bool copyIfChanged(const QString &projectFile, bool opened);
    void prune(const QString &folder);
    static QString agoText(const QDateTime &when);
};

#endif // BACKUPMANAGER_H
