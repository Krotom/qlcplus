/*
  Q Light Controller Plus
  updatechecker.h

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

#ifndef UPDATECHECKER_H
#define UPDATECHECKER_H

#include <QObject>
#include <QString>
#include <QUrl>
#include <QPointer>

#include "updatemath.h"

class QNetworkAccessManager;
class QNetworkReply;
class QFile;

/**
 * Looks at the latest release of the project on GitHub and tells the user when there is a newer one.
 *
 *  - once a day at start (the check can be turned off), and on request
 *  - the only request is "GET /repos/<repo>/releases/latest" on the GitHub API, which sends no personal data
 *    (the IP address and the user agent "QLCPlus-Modern/<version>" are what GitHub sees)
 *  - on Windows the installer of the release can be downloaded and started, after its SHA-256 checked against the
 *    SHA256SUMS file of the same release; elsewhere the release page is opened
 *  - nothing is ever installed without the user pressing the button, and the installer is started, not run silently
 *
 * The decisions (versions, which file, which downloads are trusted) are in engine/src/updatemath.h.
 */
class UpdateChecker : public QObject
{
    Q_OBJECT

    Q_PROPERTY(QString currentVersion READ currentVersion CONSTANT)
    Q_PROPERTY(QString repository READ repository CONSTANT)
    Q_PROPERTY(bool autoCheck READ autoCheck WRITE setAutoCheck NOTIFY autoCheckChanged)
    Q_PROPERTY(bool checking READ checking NOTIFY checkingChanged)
    Q_PROPERTY(bool updateAvailable READ updateAvailable NOTIFY updateChanged)
    Q_PROPERTY(QString latestVersion READ latestVersion NOTIFY updateChanged)
    Q_PROPERTY(QString releaseNotes READ releaseNotes NOTIFY updateChanged)
    Q_PROPERTY(QString releaseUrl READ releaseUrl NOTIFY updateChanged)
    Q_PROPERTY(bool canInstall READ canInstall NOTIFY updateChanged)
    Q_PROPERTY(bool downloading READ downloading NOTIFY downloadChanged)
    Q_PROPERTY(int downloadProgress READ downloadProgress NOTIFY downloadChanged)
    Q_PROPERTY(QString message READ message NOTIFY messageChanged)

public:
    explicit UpdateChecker(QObject *parent = nullptr);
    ~UpdateChecker();

    /** "5.4.0-modern.1": the version of this build */
    QString currentVersion() const;

    /** "owner/name" of the repository that is looked at */
    QString repository() const;

    bool autoCheck() const;
    void setAutoCheck(bool enable);

    bool checking() const;
    bool updateAvailable() const;
    QString latestVersion() const;
    QString releaseNotes() const;
    QString releaseUrl() const;

    /** True when the release has an installer for this system that can be downloaded and started from here */
    bool canInstall() const;

    bool downloading() const;
    int downloadProgress() const;

    /** What the last check or download says, for the dialog ("You have the latest version", an error ...) */
    QString message() const;

    /** At start: checks when it is turned on and the last check is more than a day old. Never shows an error. */
    Q_INVOKABLE void startupCheck();

    /** Asks GitHub now. The result comes as updateFound(), upToDate() or checkFailed() */
    Q_INVOKABLE void checkNow();

    /** The version that is on offer is not wanted: no announcement of it at start (a newer one is announced) */
    Q_INVOKABLE void skipThisVersion();

    /** Opens the release page in the browser */
    Q_INVOKABLE void openReleasePage();

    /** Windows: downloads the installer of the release, checks it, and starts it. The installer asks to close
     *  QLC+ if it is still running. */
    Q_INVOKABLE void downloadAndInstall();
    Q_INVOKABLE void cancelDownload();

signals:
    void autoCheckChanged();
    void checkingChanged();
    void updateChanged();
    void downloadChanged();
    void messageChanged();

    /** A newer release exists; announced = it was not skipped and was found by the check at start or on request */
    void updateFound();
    void upToDate();
    void checkFailed(const QString &reason);
    void installerStarted();

private slots:
    void slotReleaseReply();
    void slotDownloadReady();
    void slotDownloadProgress(qint64 received, qint64 total);
    void slotChecksumsReply();

private:
    void setMessage(const QString &text);
    void finishCheck(bool userRequested);
    void startDownloadOfInstaller();
    void failDownload(const QString &reason);
    void cleanupDownload();
    QUrl apiUrl() const;
    QNetworkAccessManager *network();
    bool trusted(const QString &url) const;

private:
    QNetworkAccessManager *m_network = nullptr;
    QPointer<QNetworkReply> m_reply;
    QPointer<QNetworkReply> m_downloadReply;
    QPointer<QNetworkReply> m_sumsReply;

    bool m_checking = false;
    bool m_userRequested = false;
    bool m_updateAvailable = false;
    QString m_latestTag;
    QString m_notes;
    QString m_releaseUrl;
    update::Asset m_installer;
    update::Asset m_sums;
    bool m_haveInstaller = false;
    bool m_haveSums = false;

    bool m_downloading = false;
    int m_progress = 0;
    QString m_message;
    QString m_downloadPath;
    QFile *m_downloadFile = nullptr;
    QString m_expectedSha;
};

#endif // UPDATECHECKER_H
