/*
  Q Light Controller Plus
  selftest.h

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

#ifndef SELFTEST_H
#define SELFTEST_H

#include <QStringList>
#include <QRectF>
#include <QObject>

class QQuickView;
class QQuickItem;

/** Development aid: QLCPLUS_SELFTEST=<report file> makes the application load every QML file in the live
 *  engine and write all the errors to the report (see modern-ui/dev/qml-selftest.sh) */
class SelfTest : public QObject
{
    Q_OBJECT
public:
    SelfTest(QQuickView *view, QObject *parent = nullptr);

    static bool requested();
    void start();

private slots:
    void nextScreen();
    void nextFile();
    void nextCheck();

private:
    void audit(QQuickItem *item, const QRectF &window, int depth);

private:
    QQuickView *m_view;
    QStringList m_files;
    int m_step;
    QStringList m_checks;
    int m_checkIdx = 0;
};

#endif
