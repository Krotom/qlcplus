/*
  Q Light Controller Plus
  webaccessbase.h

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

#ifndef WEBACCESSBASE_H
#define WEBACCESSBASE_H

#include <QObject>
#include <QList>
#include <QString>
#include <QStringList>

#include "webaccessauth.h"

#if defined(Q_WS_X11) || defined(Q_OS_LINUX)
class WebAccessNetwork;
#endif

class VirtualConsole;
class SimpleDesk;
class Doc;

class QHttpServer;
class QHttpRequest;
class QHttpResponse;
class QHttpConnection;

class WebAccessBase : public QObject
{
    Q_OBJECT
public:
    virtual ~WebAccessBase();
    void closeServer();

protected:
    enum class CommonRequestResult
    {
        NotHandled,
        Handled,
        ContentReady
    };

    explicit WebAccessBase(Doc *doc, VirtualConsole *vcInstance, SimpleDesk *sdInstance,
                           int portNumber, bool enableAuth, const QString &passwdFile,
                           QObject *parent = nullptr);

    bool sendFile(QHttpResponse *response, QString filename, QString contentType) const;
    void sendWebSocketMessage(const QString &message) const;
    virtual QString webFilePath(const QString &relativePath) const;
    bool servePng(QHttpResponse *resp, const QString &reqUrl) const;
    bool serveWebFile(QHttpResponse *resp, const QString &reqUrl, const QString &contentType) const;
    bool authenticateRequest(const QHttpRequest *req, QHttpResponse *resp, WebAccessUser &user) const;
    bool acceptWebSocket(QHttpResponse *resp, const WebAccessUser &user);
    QByteArray extractProjectXml(const QHttpRequest *req) const;
    void sendProjectLoadingResponse(QHttpResponse *resp) const;
    void sendNotFound(QHttpResponse *resp) const;
    void sendHtmlResponse(QHttpResponse *resp, const QString &content) const;
    bool requireAuthLevel(QHttpResponse *resp, const WebAccessUser &user, WebAccessUserLevel level) const;
    bool handleCommonWebSocketCommand(QHttpConnection *conn, const WebAccessUser *user,
                                      const QStringList &cmdList, const QString &logTag,
                                      bool logWarning);
    /**
     * Read-only "info" API shared by both web servers (classic and QML UI).
     * Handles QLC+API calls about the project layout (fixtures, universes, groups) and appends the
     * reply payload to @a reply. Returns false if @a apiCmd is not one of them.
     * All universe numbers and DMX addresses in requests/replies are 1-based, like getChannelsValues.
     *
     *   getFixturesNumber                 -> count
     *   getFixturesList                   -> id|name|universe|address|channels|id|name|...
     *   getFixtureInfo|id                 -> id|name|manufacturer|model|mode|type|universe|address|channels
     *   getFixtureChannels|id             -> index|name|group|colour|index|name|...   (index is 1-based within the fixture)
     *   getFixtureForAddress|uni|address  -> fixtureId|channelIndex   (-1|0 when nothing is patched there)
     *   getUniversesNumber                -> count
     *   getUniversesList                  -> index|name|index|name|...
     *   getFixtureGroupsList              -> id|name|fixtureId,fixtureId,...|id|name|...
     */
    bool handleInfoApiCommand(const QString &apiCmd, const QStringList &cmdList, QString &reply) const;

    /**
     * Output safety calls, shared by both web servers. Appends the reply payload to @a reply,
     * returns false if @a apiCmd is not one of them.
     *
     *   getBlackout               -> 0|1
     *   setBlackout|0|1           -> 0|1   (the new state; also broadcast as QLC+API|getBlackout|state to every client)
     *   stopAllFunctions          -> ok    (stops every running function now)
     */
    bool handleControlApiCommand(const QString &apiCmd, const QStringList &cmdList, QString &reply);

    /**
     * The modern web interface (qlcplus-modern-ui) served by this server itself, on the same port as the websocket.
     * Its files are read from the folder named by the QLCPLUS_MODERN_UI environment variable, or else from
     * "modern-ui" in the web files folder next to the application. Without an index.html there, nothing of it is
     * served and the classic page stays at "/".
     *
     *   /, /desk.html, /assets/...   the files of the modern interface
     *   /__status                    {"upstream", "reachable"}: what the interface asks when its connection is lost
     *   /__fixtures                  the fixture patch of the open project as JSON (what the interface falls back to
     *                                when the websocket info calls are not available)
     *
     * Returns true when the request has been answered. The classic page and its files are served at /classic by the
     * callers, whatever the modern interface has.
     */
    bool handleModernUiRequest(const QHttpRequest *req, QHttpResponse *resp, const QString &reqUrl) const;

    /** The folder the modern interface is served from, empty if there is none */
    QString modernUiRoot() const;
    CommonRequestResult handleCommonHTTPRequest(const QHttpRequest *req, QHttpResponse *resp,
                                                const WebAccessUser &user, const QString &reqUrl,
                                                QString &content);
    virtual void handleAutostartProject(const QString &path);
    virtual void handleProjectLoad(const QByteArray &projectXml) = 0;
    virtual bool storeFixtureDefinition(const QString &fxName, const QByteArray &fixtureXML);

protected slots:
    void slotBlackoutChanged(bool state);
    virtual void slotHandleHTTPRequest(QHttpRequest *req, QHttpResponse *resp) = 0;
    virtual void slotHandleWebSocketRequest(QHttpConnection *conn, QString data) = 0;
    virtual void slotHandleWebSocketClose(QHttpConnection *conn) = 0;
    virtual void slotFunctionStarted(quint32 fid) = 0;
    virtual void slotFunctionStopped(quint32 fid) = 0;

protected:
    Doc *m_doc;
    VirtualConsole *m_vc;
    SimpleDesk *m_sd;
    WebAccessAuth *m_auth;
#if defined(Q_WS_X11) || defined(Q_OS_LINUX)
    WebAccessNetwork *m_netConfig;
#endif
    QHttpServer *m_httpServer;
    QList<QHttpConnection *> m_webSocketsList;
    bool m_pendingProjectLoaded;
};

#endif // WEBACCESSBASE_H
