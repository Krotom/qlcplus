/*
  Q Light Controller Plus
  selftest.cpp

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

#include <QCoreApplication>
#include <QQmlComponent>
#include <QDirIterator>
#include <QQmlContext>
#include <QQmlEngine>
#include <QQuickView>
#include <QQuickItem>
#include <QFont>
#include <QtQml>
#include <QFile>
#include <QMutex>
#include <QTimer>
#include <QSet>
#include <QQmlExpression>
#include <QTextStream>

#include "selftest.h"

/* Self test of the QML interface, run with QLCPLUS_SELFTEST=<report file>:
   1. goes through every screen (so that all of them are really loaded),
   2. compiles every .qml file of the resources (syntax errors, unknown types, missing imports),
   3. creates an instance of each one in the live engine (names that are not defined, wrong types, binding loops),
   4. writes every message printed meanwhile, tagged with the file that was being tested, to the report, then quits.
   A component that needs properties from its parent shows "required property" errors, they are ignored.
   QLCPLUS_SELFTEST_SKIP is a comma separated list of file names that crash when created on their own. */

static QFile *s_report = nullptr;
static QString s_current;
static QMutex s_lock;

static void selfTestHandler(QtMsgType type, const QMessageLogContext &, const QString &msg)
{
    if (s_report == nullptr)
        return;
    QMutexLocker locker(&s_lock);
    const char *level = type == QtDebugMsg ? "D" : type == QtInfoMsg ? "I" : type == QtWarningMsg ? "W" : "E";
    s_report->write(QString("[%1] <%2> %3\n").arg(level, s_current, msg).toUtf8());
    s_report->flush();
}

SelfTest::SelfTest(QQuickView *view, QObject *parent)
    : QObject(parent)
    , m_view(view)
    , m_step(0)
{
}

bool SelfTest::requested()
{
    return qEnvironmentVariableIsSet("QLCPLUS_SELFTEST");
}

void SelfTest::start()
{
    s_report = new QFile(qEnvironmentVariable("QLCPLUS_SELFTEST"));
    if (s_report->open(QIODevice::WriteOnly | QIODevice::Truncate) == false)
        return;
    qInstallMessageHandler(selfTestHandler);

    const QStringList skipList = qEnvironmentVariable("QLCPLUS_SELFTEST_SKIP").split(',', Qt::SkipEmptyParts);
    const QSet<QString> skip(skipList.begin(), skipList.end());
    QDirIterator it(":/", QStringList() << "*.qml", QDir::Files, QDirIterator::Subdirectories);
    while (it.hasNext())
    {
        QString path = it.next();
        if (skip.contains(QFileInfo(path).fileName()) == false)
            m_files << path;
    }
    m_files.sort();
    // QLCPLUS_SELFTEST_SIZE=1024x600: audit the layout at a size other than the saved one
    const QStringList size = qEnvironmentVariable("QLCPLUS_SELFTEST_SIZE").split('x');
    if (size.count() == 2)
    {
        m_view->setWindowState(Qt::WindowNoState);
        m_view->resize(size.at(0).toInt(), size.at(1).toInt());
    }
    s_current = "screens";
    qInfo() << "SELFTEST files:" << m_files.count();
    const QString checksFile = qEnvironmentVariable("QLCPLUS_SELFTEST_CHECKS");
    if (checksFile.isEmpty() == false)
    {
        QFile cf(checksFile);
        if (cf.open(QIODevice::ReadOnly))
            m_checks = QString::fromUtf8(cf.readAll()).split('\n');
    }
    QTimer::singleShot(2500, this, &SelfTest::nextScreen);
}

/* Bugs that print nothing: walks the visible items of the screen and reports what is wrong with how it looks */
void SelfTest::audit(QQuickItem *item, const QRectF &window, int depth)
{
    static int visited = 0, texts = 0, images = 0, tooWide = 0;
    if (item && item->inherits("QQuickText")) { texts++; if (item->property("contentWidth").toReal() > item->width() + 1.5) tooWide++; }
    if (item && item->inherits("QQuickImage")) images++;
    if (depth == 0)
    {
        qInfo() << "AUDIT window" << window.size() << "visited so far" << visited << "texts" << texts << "images" << images << "wider than box" << tooWide;
        visited = 0;
    }
    visited++;
    if (item == nullptr || item->isVisible() == false || item->opacity() <= 0.01)
        return;

    const QString cls = item->metaObject()->className();
    QQmlContext *ctx = qmlContext(item);
    const QString where = QString("%1 %2 at %3,%4 %5x%6")
            .arg(cls.section('_', 0, 0), ctx ? ctx->nameForObject(item) : QString(),
                 QString::number(int(item->mapToScene(QPointF(0, 0)).x())),
                 QString::number(int(item->mapToScene(QPointF(0, 0)).y())),
                 QString::number(int(item->width())), QString::number(int(item->height())))
            + (ctx ? " (" + ctx->baseUrl().fileName() + ")" : QString());

    if (qIsNaN(item->width()) || qIsNaN(item->height()) || item->width() < 0 || item->height() < 0)
        qWarning().noquote() << "LAYOUT bad size:" << where;

    if (item->inherits("QQuickText") && item->width() > 0)
    {
        const QString text = item->property("text").toString();
        if (text.isEmpty() == false)
        {
            if (item->property("truncated").toBool())
                qWarning().noquote() << "LAYOUT text cut off:" << text.left(40) << "|" << where;
            else if (item->property("contentWidth").toReal() > item->width() + 1.5 &&
                     item->property("elide").toInt() == 0 && item->property("wrapMode").toInt() == 0)
                qWarning().noquote() << "LAYOUT text wider than its box:" << text.left(40) << "|" << where;
            if (item->property("contentHeight").toReal() > item->height() + 2 && item->height() > 0 && item->clip() == false)
                qWarning().noquote() << "LAYOUT text taller than its box:" << text.left(40) << "|" << where;
            const int px = item->property("font").value<QFont>().pixelSize();
            if (px > 0 && px < 9)
                qWarning().noquote() << "LAYOUT text too small (" << px << "px):" << text.left(40) << "|" << where;
        }
    }
    else if (item->inherits("QQuickText") && item->width() <= 0 && item->property("text").toString().isEmpty() == false &&
             item->property("contentWidth").toReal() > 0)
    {
        qWarning().noquote() << "LAYOUT text with no width:" << item->property("text").toString().left(40) << "|" << where;
    }

    if (item->inherits("QQuickImage") && item->width() > 0 && item->height() > 0)
    {
        // 3 = Image.Error
        if (item->property("status").toInt() == 3)
            qWarning().noquote() << "LAYOUT broken image:" << item->property("source").toString() << "|" << where;
    }

    // something on screen that is entirely outside of the window, and not inside a flickable or a clipped item
    if (depth > 0 && item->width() > 4 && item->height() > 4 && item->flags().testFlag(QQuickItem::ItemHasContents))
    {
        const QRectF r = item->mapRectToScene(QRectF(0, 0, item->width(), item->height()));
        if (r.right() > window.right() + 2 || r.bottom() > window.bottom() + 2)
        {
            bool clipped = false;
            for (QQuickItem *p = item->parentItem(); p; p = p->parentItem())
                if (p->clip() || p->inherits("QQuickFlickable"))
                {
                    clipped = true;
                    break;
                }
            if (clipped == false && r.left() < window.right() && r.top() < window.bottom())
                qWarning().noquote() << "LAYOUT sticks out of the window:" << where;
        }
    }

    const QList<QQuickItem *> children = item->childItems();
    for (QQuickItem *c : children)
        audit(c, window, depth + 1);
}

void SelfTest::nextScreen()
{
    // 5 screens, then back to the first
    if (m_step < 6)
    {
        s_current = QString("screen%1").arg(m_step);
        audit(m_view->rootObject() ? qobject_cast<QQuickItem *>(m_view->rootObject()) : nullptr,
              QRectF(0, 0, m_view->width(), m_view->height()), 0);
        QMetaObject::invokeMethod(m_view->rootObject(), "cycleScreen", Q_ARG(QVariant, 1));
        m_step++;
        QTimer::singleShot(900, this, &SelfTest::nextScreen);
        return;
    }
    // behaviour checks next, then every file
    m_checkIdx = 0;
    QTimer::singleShot(100, this, &SelfTest::nextCheck);
}

void SelfTest::nextFile()
{
    if (m_step >= m_files.count())
    {
        s_current = "end";
        qInfo() << "SELFTEST DONE";
        s_report->flush();
        QCoreApplication::exit(0);
        return;
    }

    const QString path = m_files.at(m_step++);
    s_current = path.mid(1);
    qInfo() << "SELFTEST create" << path;

    QQmlEngine *eng = m_view->engine();
    QQmlComponent *comp = new QQmlComponent(eng, QUrl("qrc" + path), QQmlComponent::PreferSynchronous, this);
    if (comp->isError())
    {
        qCritical().noquote() << "COMPILE" << comp->errorString().trimmed();
        delete comp;
        QTimer::singleShot(0, this, &SelfTest::nextFile);
        return;
    }

    QObject *obj = comp->create(m_view->rootContext());
    if (obj == nullptr)
    {
        // singletons and components with required properties land here
        const QString err = comp->errorString().trimmed();
        if (err.contains("equired property") == false && err.contains("ingleton") == false)
            qCritical().noquote() << "CREATE" << err;
    }
    else
    {
        QQuickItem *item = qobject_cast<QQuickItem *>(obj);
        if (item)
            item->setParentItem(m_view->contentItem());
        else
            obj->setParent(m_view->rootObject());
    }

    // let the bindings run and the first frame be polished, then throw the instance away
    QTimer::singleShot(60, this, [this, obj, comp]()
    {
        if (obj)
            delete obj;
        delete comp;
        QTimer::singleShot(10, this, &SelfTest::nextFile);
    });
}

/* Behaviour checks: QLCPLUS_SELFTEST_CHECKS=<file>, one check per line:
 *   name | javascript expression | expected result as JSON      (the expression is evaluated in the context of the interface,
 *                                                                with qlcplus, ioManager, simpleDesk ... and the functions of the main view)
 *   do | javascript statement                                     (run, nothing compared)
 *   wait <ms>                                                     (let the engine run)
 * A line starting with # is a comment. A wrong result is reported as an error. */
void SelfTest::nextCheck()
{
    while (m_checkIdx < m_checks.count())
    {
        const QString line = m_checks.at(m_checkIdx++).trimmed();
        if (line.isEmpty() || line.startsWith('#'))
            continue;

        if (line.startsWith("wait "))
        {
            QTimer::singleShot(line.mid(5).toInt(), this, &SelfTest::nextCheck);
            return;
        }

        const QStringList parts = line.split('|');
        const QString name = parts.value(0).trimmed();
        const QString expr = parts.value(1).trimmed();
        const QString expected = parts.mid(2).join('|').trimmed();
        s_current = "check";

        QQmlExpression e(m_view->rootContext(), m_view->rootObject(),
                         expected.isEmpty() ? expr : "JSON.stringify((function() { return (" + expr + ") })())");
        const QVariant result = e.evaluate();
        if (e.hasError())
        {
            qCritical().noquote() << "CHECK FAIL" << name << ": error" << e.error().toString();
            continue;
        }
        if (expected.isEmpty())
            continue;

        if (result.toString() == expected)
            qInfo().noquote() << "CHECK PASS" << name;
        else
            qCritical().noquote() << "CHECK FAIL" << name << ": got" << result.toString() << "expected" << expected;
    }

    m_step = 0;
    QTimer::singleShot(100, this, &SelfTest::nextFile);
}
