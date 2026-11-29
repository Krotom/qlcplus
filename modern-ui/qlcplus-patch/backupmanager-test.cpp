// Standalone checks of BackupManager (the real source file, linked against Qt Core/Gui only).
#include <QCoreApplication>
#include <QDir>
#include <QFile>
#include <QDateTime>
#include <QTemporaryDir>
#include <QDebug>
#include "backupmanager.h"

static int failures = 0;
#define CHECK(cond, msg) do { if (!(cond)) { failures++; qWarning().noquote() << "FAIL:" << msg; } } while (0)

static void writeFile(const QString &path, const QByteArray &data)
{
    QFile f(path);
    f.open(QIODevice::WriteOnly);
    f.write(data);
}
static QByteArray readFile(const QString &path)
{
    QFile f(path);
    f.open(QIODevice::ReadOnly);
    return f.readAll();
}

static const QByteArray goodXml =
    "<?xml version=\"1.0\"?>\n<!DOCTYPE Workspace>\n<Workspace xmlns=\"http://www.qlcplus.org/Workspace\">\n"
    " <Creator><Name>QLC+</Name></Creator>\n <Engine>\n  <Fixture><ID>0</ID></Fixture>\n  <Fixture><ID>1</ID></Fixture>\n"
    "  <Function ID=\"0\" Type=\"Scene\"/>\n </Engine>\n</Workspace>\n";

int main(int argc, char **argv)
{
    QCoreApplication app(argc, argv);
    QTemporaryDir tmp;
    const QString dir = tmp.path();

    // ---- verifyWorkspaceFile
    QString err;
    writeFile(dir + "/good.qxw", goodXml);
    CHECK(BackupManager::verifyWorkspaceFile(dir + "/good.qxw", &err), "a complete project must verify");

    writeFile(dir + "/truncated.qxw", goodXml.left(goodXml.size() / 2));
    CHECK(!BackupManager::verifyWorkspaceFile(dir + "/truncated.qxw", &err), "a truncated project must not verify");
    qInfo().noquote() << "  truncated ->" << err;

    writeFile(dir + "/empty.qxw", QByteArray());
    CHECK(!BackupManager::verifyWorkspaceFile(dir + "/empty.qxw", &err), "an empty file must not verify");

    writeFile(dir + "/wrongroot.qxw", "<?xml version=\"1.0\"?><Something><Engine/></Something>");
    CHECK(!BackupManager::verifyWorkspaceFile(dir + "/wrongroot.qxw", &err), "wrong root element must not verify");

    writeFile(dir + "/noengine.qxw", "<?xml version=\"1.0\"?><Workspace><Creator/></Workspace>");
    CHECK(!BackupManager::verifyWorkspaceFile(dir + "/noengine.qxw", &err), "a workspace without Engine must not verify");
    CHECK(!BackupManager::verifyWorkspaceFile(dir + "/missing.qxw", &err), "a missing file must not verify");

    // ---- replaceFile: the destination is replaced in one step, or left alone
    writeFile(dir + "/project.qxw", "OLD");
    writeFile(dir + "/project.qxw.tmp", "NEW");
    CHECK(BackupManager::replaceFile(dir + "/project.qxw.tmp", dir + "/project.qxw", &err), "replace should succeed");
    CHECK(readFile(dir + "/project.qxw") == "NEW", "destination holds the new content");
    CHECK(!QFile::exists(dir + "/project.qxw.tmp"), "the temp file is gone");
    CHECK(!BackupManager::replaceFile(dir + "/nothere.tmp", dir + "/project.qxw", &err), "replace with a missing temp fails");
    CHECK(readFile(dir + "/project.qxw") == "NEW", "a failed replace leaves the destination untouched");

    // ---- backups
    BackupManager mgr;
    const QString project = dir + "/show.qxw";
    writeFile(project, goodXml);
    CHECK(mgr.backupOpened(project), "backup when opened");
    const QString folder = BackupManager::backupFolder(project);
    QStringList names = QDir(folder).entryList(QStringList() << "*.qxw", QDir::Files);
    CHECK(names.count() == 1 && names.first().contains("-opened"), "one '-opened' backup after opening");

    CHECK(mgr.backupBeforeSave(project), "backup before save");
    names = QDir(folder).entryList(QStringList() << "*.qxw", QDir::Files);
    CHECK(names.count() == 1, "identical content is not backed up twice");

    writeFile(project, goodXml + "<!-- edit 1 -->");
    CHECK(mgr.backupBeforeSave(project), "changed content backed up");
    names = QDir(folder).entryList(QStringList() << "*.qxw", QDir::Files);
    CHECK(names.count() == 2, "second backup created for changed content");

    writeFile(project, goodXml + "<!-- edit 2 -->");
    CHECK(mgr.backupBeforeSave(project), "third content backed up (same second handled)");
    names = QDir(folder).entryList(QStringList() << "*.qxw", QDir::Files);
    CHECK(names.count() == 3, "three distinct backups, none overwritten");

    QVariantList list = mgr.backups(project);
    CHECK(list.count() == 3, "the restore list shows three backups");
    if (list.count() == 3)
    {
        const QVariantMap first = list.first().toMap();
        CHECK(first["fixtures"].toInt() == 2 && first["functions"].toInt() == 1, "fixture and function counts read from the backup");
        CHECK(!first["dateText"].toString().isEmpty() && !first["ago"].toString().isEmpty() && !first["sizeText"].toString().isEmpty(), "list entries carry date, age and size");
    }

    // ---- pruning: 45 backups on the last 45 days (one per day) + 10 extra from today
    const QString proj2 = dir + "/prune.qxw";
    writeFile(proj2, goodXml);
    const QString folder2 = BackupManager::backupFolder(proj2);
    QDir().mkpath(folder2);
    QDate today = QDate::currentDate();
    int created = 0;
    for (int d = 0; d < 45; d++)
        for (int k = 0; k < (d == 0 ? 12 : 1); k++)
        {
            const QString name = today.addDays(-d).toString("yyyyMMdd") + QString("-%1%2%3.qxw").arg(10 + k % 12).arg("00").arg(QString("%1").arg(k, 2, 10, QChar('0')));
            writeFile(folder2 + "/" + name, QByteArray("x") + QByteArray::number(created++));
        }
    writeFile(folder2 + "/my-own-notes.qxw", "mine");           // not a backup name: never touched
    writeFile(proj2, goodXml + "<!-- trigger -->");              // a new save triggers prune
    CHECK(mgr.backupBeforeSave(proj2), "backup that triggers the pruning");
    QStringList kept = QDir(folder2).entryList(QStringList() << "*.qxw", QDir::Files, QDir::Name | QDir::Reversed);
    qInfo().noquote() << "  kept after pruning:" << kept.count() << "files";
    CHECK(kept.contains("my-own-notes.qxw"), "a file that is not a backup is left alone");
    int backupsKept = kept.count() - 1;
    CHECK(backupsKept >= BackupManager::KeepNewest && backupsKept <= BackupManager::KeepNewest + BackupManager::KeepDailyDays,
          QString("kept %1 backups, expected between 30 and 44").arg(backupsKept).toUtf8().constData());
    // nothing older than 14 days beyond the newest 30
    for (const QString &n : kept)
    {
        if (n == "my-own-notes.qxw") continue;
        QDate d = QDate::fromString(n.left(8), "yyyyMMdd");
        if (d.daysTo(today) > 14 + 10)
            CHECK(kept.indexOf(n) < BackupManager::KeepNewest, "an old backup survived pruning: " + n);
    }
    // the newest backups are the ones that are kept
    kept.removeAll("my-own-notes.qxw");
    CHECK(kept.first().startsWith(today.toString("yyyyMMdd")), "the newest backup survives");

    qInfo() << (failures ? "FAILURES" : "all checks passed") << failures;
    return failures ? 1 : 0;
}
