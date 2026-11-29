/*
  Q Light Controller Plus
  updatechecker.cpp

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

#include <QCryptographicHash>
#include <QRegularExpression>
#include <QSslSocket>
#include <QDesktopServices>
#include <QNetworkAccessManager>
#include <QNetworkReply>
#include <QNetworkRequest>
#include <QStandardPaths>
#include <QJsonDocument>
#include <QJsonObject>
#include <QJsonArray>
#include <QFileInfo>
#include <QSettings>
#include <QDateTime>
#include <QProcess>
#include <QDebug>
#include <QDir>
#include <QFile>

#include "updatechecker.h"

// set by CMake from modern-ui/VERSION; a build without it knows no version and takes any release
#ifndef QLCPLUS_MODERN_VERSION
#define QLCPLUS_MODERN_VERSION "0.0.0-dev"
#endif
#ifndef QLCPLUS_UPDATE_REPO_DEFAULT
#define QLCPLUS_UPDATE_REPO_DEFAULT "Krotom/qlcplus"
#endif

#define SETTINGS_AUTO       QStringLiteral("Updates/AutoCheck")
#define SETTINGS_LAST       QStringLiteral("Updates/LastCheck")
#define SETTINGS_SKIPPED    QStringLiteral("Updates/Skipped")
#define CHECK_INTERVAL_SEC  (24 * 60 * 60)
#define MAX_SUMS_SIZE       (64 * 1024)
#define MAX_RELEASE_SIZE    (1024 * 1024)

#if defined(Q_OS_WIN)
static const char *kPlatform = "windows";
#elif defined(Q_OS_MACOS)
static const char *kPlatform = "mac";
#else
static const char *kPlatform = "linux";
#endif

UpdateChecker::UpdateChecker(QObject *parent)
    : QObject(parent)
{
}

UpdateChecker::~UpdateChecker()
{
    cleanupDownload();
}

QString UpdateChecker::currentVersion() const
{
    return QStringLiteral(QLCPLUS_MODERN_VERSION);
}

QString UpdateChecker::repository() const
{
    const QString env = qEnvironmentVariable("QLCPLUS_UPDATE_REPO");
    // owner/name, nothing else, so that it can not change what the URL means
    static const QRegularExpression ok(QStringLiteral("^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$"));
    if (env.isEmpty() == false && ok.match(env).hasMatch())
        return env;
    return QStringLiteral(QLCPLUS_UPDATE_REPO_DEFAULT);
}

/** The GitHub API, or for tests a local server given in QLCPLUS_UPDATE_API (http only on the loopback address) */
static QString apiBase()
{
    const QString env = qEnvironmentVariable("QLCPLUS_UPDATE_API");
    if (env.isEmpty())
        return QStringLiteral("https://api.github.com");

    const QUrl u(env);
    const bool loopback = u.host() == QLatin1String("127.0.0.1") || u.host() == QLatin1String("localhost");
    if (u.scheme() == QLatin1String("https") || (u.scheme() == QLatin1String("http") && loopback))
        return env.endsWith('/') ? env.left(env.length() - 1) : env;

    qWarning() << "[UpdateChecker] ignoring QLCPLUS_UPDATE_API" << env;
    return QStringLiteral("https://api.github.com");
}

QUrl UpdateChecker::apiUrl() const
{
    return QUrl(apiBase() + QStringLiteral("/repos/") + repository() + QStringLiteral("/releases/latest"));
}

QNetworkAccessManager *UpdateChecker::network()
{
    if (m_network == nullptr)
        m_network = new QNetworkAccessManager(this);
    return m_network;
}

/** The files of a release come from the release downloads of the repository, over https. A test server of
 *  QLCPLUS_UPDATE_API serves its own downloads. */
bool UpdateChecker::trusted(const QString &url) const
{
    if (update::isTrustedDownload(url.toStdString(), repository().toStdString()))
        return true;
    return qEnvironmentVariableIsSet("QLCPLUS_UPDATE_API") && url.startsWith(apiBase() + QLatin1Char('/'));
}

/*********************************************************************
 * Settings and state
 *********************************************************************/

bool UpdateChecker::autoCheck() const
{
    return QSettings().value(SETTINGS_AUTO, true).toBool();
}

void UpdateChecker::setAutoCheck(bool enable)
{
    if (autoCheck() == enable)
        return;
    QSettings().setValue(SETTINGS_AUTO, enable);
    emit autoCheckChanged();
}

bool UpdateChecker::checking() const { return m_checking; }
bool UpdateChecker::updateAvailable() const { return m_updateAvailable; }
QString UpdateChecker::latestVersion() const { return m_latestTag; }
QString UpdateChecker::releaseNotes() const { return m_notes; }
QString UpdateChecker::releaseUrl() const { return m_releaseUrl; }
bool UpdateChecker::downloading() const { return m_downloading; }
int UpdateChecker::downloadProgress() const { return m_progress; }
QString UpdateChecker::message() const { return m_message; }

bool UpdateChecker::canInstall() const
{
    return m_updateAvailable && m_haveInstaller && m_haveSums && QString::fromLatin1(kPlatform) == QLatin1String("windows");
}

void UpdateChecker::setMessage(const QString &text)
{
    if (m_message == text)
        return;
    m_message = text;
    emit messageChanged();
}

/*********************************************************************
 * The check
 *********************************************************************/

void UpdateChecker::startupCheck()
{
    if (autoCheck() == false || qEnvironmentVariableIsSet("QLCPLUS_NO_UPDATE_CHECK"))
        return;

    const QDateTime last = QDateTime::fromString(QSettings().value(SETTINGS_LAST).toString(), Qt::ISODate);
    if (last.isValid() && last.secsTo(QDateTime::currentDateTimeUtc()) >= 0 && last.secsTo(QDateTime::currentDateTimeUtc()) < CHECK_INTERVAL_SEC)
        return;

    if (m_checking)
        return;
    m_userRequested = false;
    checkNow();
    // checkNow() marks the check as asked for by the user; at start nothing is said unless there is something to say
    m_userRequested = false;
}

void UpdateChecker::checkNow()
{
    if (m_checking)
        return;

    m_userRequested = true;

    // https needs the TLS plugin of Qt (the tls folder next to the program); without it say so, instead of a
    // message of the network layer
    if (apiUrl().scheme() == QLatin1String("https") && QSslSocket::supportsSsl() == false)
    {
        const QString why = tr("This installation has no TLS support (the tls folder of Qt is missing next to the program).");
        setMessage(why + QLatin1Char(' ') + tr("Open the release page to look for a new version."));
        m_releaseUrl = QStringLiteral("https://github.com/") + repository() + QStringLiteral("/releases/latest");
        emit updateChanged(); // the release page is there to be opened
        emit checkFailed(why);
        return;
    }

    m_checking = true;
    emit checkingChanged();
    setMessage(tr("Looking for a new version..."));

    QNetworkRequest request(apiUrl());
    request.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("QLCPlus-Modern/") + currentVersion());
    request.setRawHeader("Accept", "application/vnd.github+json");
    request.setRawHeader("X-GitHub-Api-Version", "2022-11-28");
    request.setTransferTimeout(15000);
    request.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);

    m_reply = network()->get(request);
    connect(m_reply.data(), &QNetworkReply::finished, this, &UpdateChecker::slotReleaseReply);
}

void UpdateChecker::slotReleaseReply()
{
    QNetworkReply *reply = qobject_cast<QNetworkReply*>(sender());
    if (reply == nullptr)
        return;
    reply->deleteLater();
    const bool userRequested = m_userRequested;

    m_checking = false;
    emit checkingChanged();

    const int status = reply->attribute(QNetworkRequest::HttpStatusCodeAttribute).toInt();
    if (status == 404)
    {
        // no release has been published yet
        QSettings().setValue(SETTINGS_LAST, QDateTime::currentDateTimeUtc().toString(Qt::ISODate));
        setMessage(tr("No release has been published yet."));
        if (userRequested)
            emit upToDate();
        return;
    }

    if (reply->error() != QNetworkReply::NoError || status != 200)
    {
        qDebug() << "[UpdateChecker] check failed" << reply->errorString() << status;
        const QString why = reply->error() != QNetworkReply::NoError ? reply->errorString()
                                                                       : tr("GitHub answered with status %1").arg(status);
        setMessage(tr("The check did not work: %1").arg(why));
        if (userRequested)
            emit checkFailed(why);
        return;
    }

    const QByteArray body = reply->read(MAX_RELEASE_SIZE);
    QJsonParseError parseError;
    const QJsonDocument doc = QJsonDocument::fromJson(body, &parseError);
    if (parseError.error != QJsonParseError::NoError || doc.isObject() == false)
    {
        setMessage(tr("The answer of GitHub could not be read."));
        if (userRequested)
            emit checkFailed(tr("The answer of GitHub could not be read."));
        return;
    }

    const QJsonObject rel = doc.object();
    QSettings().setValue(SETTINGS_LAST, QDateTime::currentDateTimeUtc().toString(Qt::ISODate));

    const QString tag = rel.value(QStringLiteral("tag_name")).toString();
    const bool draft = rel.value(QStringLiteral("draft")).toBool();
    const bool prerelease = rel.value(QStringLiteral("prerelease")).toBool();

    QString url = rel.value(QStringLiteral("html_url")).toString();
    if (url.startsWith(QStringLiteral("https://github.com/") + repository() + QStringLiteral("/releases")) == false)
        url = QStringLiteral("https://github.com/") + repository() + QStringLiteral("/releases/latest");

    std::vector<update::Asset> assets;
    const QJsonArray arr = rel.value(QStringLiteral("assets")).toArray();
    for (const QJsonValue &v : arr)
    {
        const QJsonObject o = v.toObject();
        update::Asset a;
        a.name = o.value(QStringLiteral("name")).toString().toStdString();
        a.url = o.value(QStringLiteral("browser_download_url")).toString().toStdString();
        a.size = o.value(QStringLiteral("size")).toVariant().toLongLong();
        assets.push_back(a);
    }

    m_haveInstaller = false;
    m_haveSums = false;
    if (const update::Asset *a = update::pickInstallerAsset(assets, kPlatform))
    {
        m_installer = *a;
        m_haveInstaller = trusted(QString::fromStdString(a->url));
    }
    for (const update::Asset &a : assets)
    {
        if (a.name == "SHA256SUMS" || a.name == "SHA256SUMS.txt")
        {
            m_sums = a;
            m_haveSums = trusted(QString::fromStdString(a.url));
            break;
        }
    }

    const bool newer = draft == false && prerelease == false && update::isNewer(tag.toStdString(), currentVersion().toStdString());
    const bool skipped = QSettings().value(SETTINGS_SKIPPED).toString() == tag;

    m_latestTag = tag;
    m_notes = rel.value(QStringLiteral("body")).toString().left(4000);
    m_releaseUrl = url;
    m_updateAvailable = newer && (userRequested || skipped == false);
    emit updateChanged();

    if (m_updateAvailable)
    {
        setMessage(tr("Version %1 is available (this is %2).").arg(tag, currentVersion()));
        emit updateFound();
    }
    else
    {
        setMessage(newer ? tr("Version %1 is available, you chose to skip it.").arg(tag)
                         : tr("You have the latest version (%1).").arg(currentVersion()));
        if (userRequested)
            emit upToDate();
    }
}

void UpdateChecker::skipThisVersion()
{
    if (m_latestTag.isEmpty())
        return;
    QSettings().setValue(SETTINGS_SKIPPED, m_latestTag);
    m_updateAvailable = false;
    emit updateChanged();
}

void UpdateChecker::openReleasePage()
{
    if (m_releaseUrl.isEmpty())
        return;
    QDesktopServices::openUrl(QUrl(m_releaseUrl));
}

/*********************************************************************
 * Download and start the installer (Windows)
 *********************************************************************/

void UpdateChecker::downloadAndInstall()
{
    if (m_downloading)
        return;

    if (canInstall() == false)
    {
        openReleasePage();
        return;
    }

    // the installer is only ever run from a name that ends the way our installers do, in our own folder
    const QString name = QFileInfo(QString::fromStdString(m_installer.name)).fileName();
    if (name.endsWith(QLatin1String("_Setup.exe"), Qt::CaseInsensitive) == false)
    {
        failDownload(tr("The release has no installer this program trusts."));
        return;
    }

    m_downloading = true;
    m_progress = 0;
    emit downloadChanged();
    setMessage(tr("Fetching the checksum of the installer..."));

    // first the checksum file: nothing is downloaded that can not be checked afterwards
    QNetworkRequest request(QUrl(QString::fromStdString(m_sums.url)));
    request.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("QLCPlus-Modern/") + currentVersion());
    request.setTransferTimeout(20000);
    request.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);
    m_sumsReply = network()->get(request);
    connect(m_sumsReply.data(), &QNetworkReply::finished, this, &UpdateChecker::slotChecksumsReply);
}

void UpdateChecker::slotChecksumsReply()
{
    QNetworkReply *reply = qobject_cast<QNetworkReply*>(sender());
    if (reply == nullptr)
        return;
    reply->deleteLater();

    if (reply->error() != QNetworkReply::NoError)
    {
        failDownload(tr("The checksum file could not be fetched: %1").arg(reply->errorString()));
        return;
    }

    const QByteArray sums = reply->read(MAX_SUMS_SIZE);
    std::string hex;
    if (update::findChecksum(sums.toStdString(), m_installer.name, hex) == false)
    {
        failDownload(tr("The checksum file has no entry for the installer."));
        return;
    }
    m_expectedSha = QString::fromStdString(hex);

    startDownloadOfInstaller();
}

void UpdateChecker::startDownloadOfInstaller()
{
    const QString name = QFileInfo(QString::fromStdString(m_installer.name)).fileName();
    const QString dirPath = QStandardPaths::writableLocation(QStandardPaths::TempLocation) + QStringLiteral("/qlcplus-update");
    QDir().mkpath(dirPath);
    m_downloadPath = dirPath + QLatin1Char('/') + name;
    QFile::remove(m_downloadPath);

    m_downloadFile = new QFile(m_downloadPath, this);
    if (m_downloadFile->open(QIODevice::WriteOnly) == false)
    {
        failDownload(tr("The installer can not be saved in %1").arg(dirPath));
        return;
    }

    setMessage(tr("Downloading %1...").arg(name));

    QNetworkRequest request(QUrl(QString::fromStdString(m_installer.url)));
    request.setHeader(QNetworkRequest::UserAgentHeader, QStringLiteral("QLCPlus-Modern/") + currentVersion());
    request.setAttribute(QNetworkRequest::RedirectPolicyAttribute, QNetworkRequest::NoLessSafeRedirectPolicy);
    request.setTransferTimeout(60000); // 60 seconds without a single byte
    m_downloadReply = network()->get(request);
    connect(m_downloadReply.data(), &QNetworkReply::readyRead, this, [this]()
    {
        if (m_downloadReply && m_downloadFile)
            m_downloadFile->write(m_downloadReply->readAll());
    });
    connect(m_downloadReply.data(), &QNetworkReply::downloadProgress, this, &UpdateChecker::slotDownloadProgress);
    connect(m_downloadReply.data(), &QNetworkReply::finished, this, &UpdateChecker::slotDownloadReady);
}

void UpdateChecker::slotDownloadProgress(qint64 received, qint64 total)
{
    const qint64 expected = total > 0 ? total : m_installer.size;
    const qint64 raw = expected > 0 ? received * 100 / expected : 0;
    const int percent = int(qMin<qint64>(100, qMax<qint64>(0, raw)));
    if (percent == m_progress)
        return;
    m_progress = percent;
    emit downloadChanged();
}

void UpdateChecker::slotDownloadReady()
{
    QNetworkReply *reply = qobject_cast<QNetworkReply*>(sender());
    if (reply == nullptr)
        return;
    reply->deleteLater();

    if (m_downloadFile)
    {
        m_downloadFile->write(reply->readAll());
        m_downloadFile->close();
    }

    if (reply->error() != QNetworkReply::NoError)
    {
        failDownload(reply->error() == QNetworkReply::OperationCanceledError ? tr("The download was cancelled.")
                                                                           : tr("The download failed: %1").arg(reply->errorString()));
        return;
    }

    // the size and the checksum have to be those of the release
    const qint64 size = QFileInfo(m_downloadPath).size();
    if (m_installer.size > 0 && size != m_installer.size)
    {
        failDownload(tr("The installer has the wrong size (%1 instead of %2 bytes).").arg(size).arg(m_installer.size));
        return;
    }

    QFile f(m_downloadPath);
    QCryptographicHash hash(QCryptographicHash::Sha256);
    if (f.open(QIODevice::ReadOnly) == false || hash.addData(&f) == false)
    {
        failDownload(tr("The installer can not be read back to check it."));
        return;
    }
    f.close();

    if (QString::fromLatin1(hash.result().toHex()).compare(m_expectedSha, Qt::CaseInsensitive) != 0)
    {
        failDownload(tr("The checksum of the installer does not match the release. It was not started."));
        return;
    }

    const QString path = m_downloadPath;
    cleanupDownload();
    m_downloading = false;
    m_progress = 100;
    emit downloadChanged();

    if (QProcess::startDetached(path, QStringList()) == false)
    {
        setMessage(tr("The installer was downloaded and checked, but could not be started: %1").arg(path));
        return;
    }

    setMessage(tr("The installer is open. Save your project and close QLC+, then continue in the installer."));
    emit installerStarted();
}

void UpdateChecker::cancelDownload()
{
    if (m_sumsReply)
        m_sumsReply->abort();
    if (m_downloadReply)
        m_downloadReply->abort();
    if (m_downloading && m_downloadReply.isNull() && m_sumsReply.isNull())
        failDownload(tr("The download was cancelled."));
}

void UpdateChecker::failDownload(const QString &reason)
{
    if (m_downloadFile)
    {
        m_downloadFile->close();
        QFile::remove(m_downloadPath);
    }
    cleanupDownload();
    m_downloading = false;
    m_progress = 0;
    emit downloadChanged();
    setMessage(reason);
    emit checkFailed(reason);
}

void UpdateChecker::cleanupDownload()
{
    if (m_downloadFile)
    {
        m_downloadFile->close();
        delete m_downloadFile;
        m_downloadFile = nullptr;
    }
}
