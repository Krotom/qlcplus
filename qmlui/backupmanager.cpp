/*
  Q Light Controller Plus
  backupmanager.cpp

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

#include <QDesktopServices>
#include <QXmlStreamReader>
#include <QRegularExpression>
#include <QDateTime>
#include <QFileInfo>
#include <QLocale>
#include <QDebug>
#include <QUrl>
#include <QDir>
#include <QSet>

#ifdef Q_OS_WIN
#include <windows.h>
#endif

#include "backupmanager.h"

#define BACKUP_TIME_FORMAT "yyyyMMdd-HHmmss"
#define BACKUP_SUFFIX_OPENED "-opened"

BackupManager::BackupManager(QObject *parent)
    : QObject(parent)
{
}

/*********************************************************************
 * Paths
 *********************************************************************/

QString BackupManager::backupFolder(const QString &projectFile)
{
    const QFileInfo info(projectFile);
    return QDir(info.absolutePath()).filePath(QString("backups/%1").arg(info.completeBaseName()));
}

QString BackupManager::folderOf(const QString &projectFile) const
{
    return QDir::toNativeSeparators(backupFolder(projectFile));
}

void BackupManager::openFolder(const QString &projectFile)
{
    const QString folder = backupFolder(projectFile);
    QDir().mkpath(folder);
    QDesktopServices::openUrl(QUrl::fromLocalFile(folder));
}

/*********************************************************************
 * Safe write
 *********************************************************************/

bool BackupManager::verifyWorkspaceFile(const QString &fileName, QString *error)
{
    QFile file(fileName);
    if (!file.open(QIODevice::ReadOnly))
    {
        if (error)
            *error = file.errorString();
        return false;
    }

    QXmlStreamReader reader(&file);
    bool rootFound = false;
    bool engineFound = false;

    while (!reader.atEnd())
    {
        reader.readNext();
        if (reader.isStartElement())
        {
            if (!rootFound)
            {
                if (reader.name() != QLatin1String("Workspace"))
                {
                    if (error)
                        *error = QStringLiteral("the root element is not Workspace");
                    return false;
                }
                rootFound = true;
            }
            else if (reader.name() == QLatin1String("Engine"))
            {
                engineFound = true;
            }
        }
    }

    if (reader.hasError())
    {
        if (error)
            *error = reader.errorString();
        return false;
    }

    if (!rootFound || !engineFound)
    {
        if (error)
            *error = QStringLiteral("the project content is missing");
        return false;
    }

    return true;
}

bool BackupManager::replaceFile(const QString &temp, const QString &dest, QString *error)
{
#ifdef Q_OS_WIN
    const QString nativeTemp = QDir::toNativeSeparators(temp);
    const QString nativeDest = QDir::toNativeSeparators(dest);

    if (MoveFileExW(reinterpret_cast<LPCWSTR>(nativeTemp.utf16()), reinterpret_cast<LPCWSTR>(nativeDest.utf16()),
                    MOVEFILE_REPLACE_EXISTING | MOVEFILE_WRITE_THROUGH))
        return true;

    if (error)
        *error = QStringLiteral("Windows error %1").arg(quint32(GetLastError()));
    return false;
#else
    const QString aside = dest + QStringLiteral(".replaced");

    if (QFile::exists(dest))
    {
        QFile::remove(aside);
        if (!QFile::rename(dest, aside))
        {
            if (error)
                *error = QStringLiteral("cannot move the existing file aside");
            return false;
        }
    }

    if (!QFile::rename(temp, dest))
    {
        // put the old file back
        if (QFile::exists(aside))
            QFile::rename(aside, dest);
        if (error)
            *error = QStringLiteral("cannot rename the new file into place");
        return false;
    }

    QFile::remove(aside);
    return true;
#endif
}

/*********************************************************************
 * Rolling backups
 *********************************************************************/

bool BackupManager::backupBeforeSave(const QString &projectFile)
{
    return copyIfChanged(projectFile, false);
}

bool BackupManager::backupOpened(const QString &projectFile)
{
    return copyIfChanged(projectFile, true);
}

bool BackupManager::copyIfChanged(const QString &projectFile, bool opened)
{
    if (projectFile.isEmpty() || projectFile.startsWith("content:"))
        return false;

    QFile source(projectFile);
    if (!source.exists())
        return false;

    const QString folder = backupFolder(projectFile);
    if (!QDir().mkpath(folder))
    {
        qWarning() << "[BackupManager] cannot create" << folder;
        return false;
    }

    const QByteArray content = (source.open(QIODevice::ReadOnly) ? source.readAll() : QByteArray());
    source.close();
    if (content.isEmpty())
        return false;

    // identical to the newest backup: nothing new to keep
    const QDir dir(folder);
    const QStringList existing = dir.entryList(QStringList() << "*.qxw", QDir::Files, QDir::Name | QDir::Reversed);
    if (!existing.isEmpty())
    {
        QFile newest(dir.filePath(existing.first()));
        if (newest.size() == content.size() && newest.open(QIODevice::ReadOnly) && newest.readAll() == content)
            return true;
    }

    QString name = QDateTime::currentDateTime().toString(BACKUP_TIME_FORMAT);
    QString path = dir.filePath(name + (opened ? BACKUP_SUFFIX_OPENED : "") + ".qxw");
    // two backups in the same second: do not overwrite one with the other
    for (int n = 2; QFile::exists(path); n++)
        path = dir.filePath(QString("%1%2-%3.qxw").arg(name).arg(opened ? BACKUP_SUFFIX_OPENED : "").arg(n));

    QFile target(path);
    if (!target.open(QIODevice::WriteOnly) || target.write(content) != content.size())
    {
        qWarning() << "[BackupManager] cannot write" << path << target.errorString();
        target.close();
        target.remove();
        return false;
    }
    target.close();

    qDebug() << "[BackupManager] backup" << path;
    prune(folder);
    return true;
}

void BackupManager::prune(const QString &folder)
{
    static const QRegularExpression nameRe("^(\\d{8})-(\\d{6})(-opened)?(-\\d+)?\\.qxw$");

    const QDir dir(folder);
    const QStringList all = dir.entryList(QStringList() << "*.qxw", QDir::Files, QDir::Name | QDir::Reversed);
    const QDate today = QDate::currentDate();

    QStringList backupNames;
    for (const QString &name : all)
    {
        if (nameRe.match(name).hasMatch())
            backupNames << name;   // files the user dropped in there are never touched
    }

    QSet<QString> daysSeen;
    for (int i = KeepNewest; i < backupNames.count(); i++)
    {
        const QString &name = backupNames.at(i);
        const QString day = nameRe.match(name).captured(1);
        const QDate date = QDate::fromString(day, "yyyyMMdd");

        const bool tooOld = !date.isValid() || date.daysTo(today) > KeepDailyDays;
        if (tooOld || daysSeen.contains(day))
        {
            qDebug() << "[BackupManager] prune" << name;
            QFile::remove(dir.filePath(name));
        }
        else
            daysSeen.insert(day);
    }
}

/*********************************************************************
 * The list for the restore dialog
 *********************************************************************/

QString BackupManager::agoText(const QDateTime &when)
{
    const qint64 secs = when.secsTo(QDateTime::currentDateTime());

    if (secs < 60)
        return tr("just now");
    if (secs < 3600)
        return tr("%n minute(s) ago", "", int(secs / 60));
    if (secs < 86400)
        return tr("%n hour(s) ago", "", int(secs / 3600));
    return tr("%n day(s) ago", "", int(secs / 86400));
}

QVariantList BackupManager::backups(const QString &projectFile)
{
    static const QRegularExpression nameRe("^(\\d{8}-\\d{6})(-opened)?(-\\d+)?\\.qxw$");

    QVariantList list;
    if (projectFile.isEmpty())
        return list;

    const QDir dir(backupFolder(projectFile));
    const QStringList names = dir.entryList(QStringList() << "*.qxw", QDir::Files, QDir::Name | QDir::Reversed);

    for (const QString &name : names)
    {
        const QRegularExpressionMatch m = nameRe.match(name);
        if (!m.hasMatch())
            continue;

        const QDateTime when = QDateTime::fromString(m.captured(1), BACKUP_TIME_FORMAT);
        const QString path = dir.filePath(name);

        // counting the entries is cheap (a project is a few hundred KB at most)
        int fixtures = -1, functions = -1;
        QFile file(path);
        if (file.open(QIODevice::ReadOnly))
        {
            const QByteArray content = file.readAll();
            fixtures = int(content.count("<Fixture>"));
            functions = int(content.count("<Function ID="));
        }

        QVariantMap item;
        item["path"] = path;
        item["name"] = name;
        item["dateTime"] = when.toString(Qt::ISODate);
        item["dateText"] = QLocale().toString(when, QLocale::ShortFormat);
        item["ago"] = agoText(when);
        item["size"] = file.size();
        item["sizeText"] = QLocale().formattedDataSize(file.size());
        item["fixtures"] = fixtures;
        item["functions"] = functions;
        item["opened"] = m.captured(2).isEmpty() == false;
        list << item;
    }

    return list;
}
