/*
  Q Light Controller Plus
  PopupUpdate.qml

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

import QtQuick
import QtQuick.Layouts
import QtQuick.Controls.Basic

import org.qlcplus.classes 1.0
import "."

/* Software update: what version this is, what the latest release is, and what can be done about it.
   Opened from the Update chip of the top bar (a newer release was found) and from the Actions menu
   ("Check for updates..."). The work is done by updateChecker (UpdateChecker, qmlui/updatechecker.cpp). */
CustomPopupDialog
{
    id: popupRoot
    width: Math.min(mainView.width * 0.8, UISettings.bigItemHeight * 14)
    title: qsTr("Software update")
    standardButtons: Dialog.Close

    contentItem:
        ColumnLayout
        {
            spacing: 10

            RobotoText
            {
                Layout.fillWidth: true
                wrapText: true
                height: UISettings.listItemHeight * 1.5
                fontBold: true
                label: updateChecker.updateAvailable
                       ? qsTr("Version %1 is available").arg(updateChecker.latestVersion)
                       : qsTr("This is version %1").arg(updateChecker.currentVersion)
            }

            RobotoText
            {
                Layout.fillWidth: true
                wrapText: true
                height: UISettings.listItemHeight * 1.5
                labelColor: UISettings.fgMedium
                label: updateChecker.message
            }

            // what is new
            Rectangle
            {
                visible: updateChecker.updateAvailable && updateChecker.releaseNotes !== ""
                Layout.fillWidth: true
                Layout.preferredHeight: UISettings.bigItemHeight * 3
                color: UISettings.bgStrong
                border.color: UISettings.lineColor
                radius: UISettings.controlRadius
                clip: true

                Flickable
                {
                    anchors.fill: parent
                    anchors.margins: 8
                    contentHeight: notesText.height
                    boundsBehavior: Flickable.StopAtBounds

                    Text
                    {
                        id: notesText
                        width: parent.width
                        wrapMode: Text.Wrap
                        color: UISettings.fgMain
                        font.family: UISettings.robotoFontName
                        font.pixelSize: UISettings.textSizeDefault * 0.9
                        text: updateChecker.releaseNotes
                    }

                    ScrollBar.vertical: ScrollBar { }
                }
            }

            ProgressBar
            {
                visible: updateChecker.downloading
                Layout.fillWidth: true
                from: 0
                to: 100
                value: updateChecker.downloadProgress
            }

            RowLayout
            {
                Layout.fillWidth: true
                spacing: 6

                GenericButton
                {
                    visible: updateChecker.updateAvailable && !updateChecker.downloading
                    Layout.fillWidth: true
                    implicitHeight: UISettings.iconSizeDefault
                    label: updateChecker.canInstall ? qsTr("Download and install") : qsTr("Open the release page")
                    bgColor: UISettings.highlightPressed
                    hoverColor: UISettings.highlight
                    onClicked: updateChecker.canInstall ? updateChecker.downloadAndInstall() : updateChecker.openReleasePage()
                }

                // when the check could not be done (no TLS, no network), or there is nothing new: the page of the releases
                GenericButton
                {
                    visible: !updateChecker.updateAvailable && !updateChecker.checking && updateChecker.releaseUrl !== ""
                    Layout.fillWidth: true
                    implicitHeight: UISettings.iconSizeDefault
                    label: qsTr("Open the release page")
                    onClicked: updateChecker.openReleasePage()
                }

                GenericButton
                {
                    visible: updateChecker.downloading
                    Layout.fillWidth: true
                    implicitHeight: UISettings.iconSizeDefault
                    label: qsTr("Cancel the download")
                    onClicked: updateChecker.cancelDownload()
                }

                GenericButton
                {
                    visible: updateChecker.updateAvailable && !updateChecker.downloading
                    Layout.fillWidth: true
                    implicitHeight: UISettings.iconSizeDefault
                    label: qsTr("Skip this version")
                    onClicked:
                    {
                        updateChecker.skipThisVersion()
                        popupRoot.close()
                    }
                }

                GenericButton
                {
                    visible: !updateChecker.downloading
                    enabled: !updateChecker.checking
                    Layout.fillWidth: true
                    implicitHeight: UISettings.iconSizeDefault
                    label: qsTr("Check again")
                    onClicked: updateChecker.checkNow()
                }
            }

            RowLayout
            {
                Layout.fillWidth: true
                spacing: 8

                CustomCheckBox
                {
                    implicitHeight: UISettings.listItemHeight
                    implicitWidth: implicitHeight
                    checked: updateChecker.autoCheck
                    onToggled: updateChecker.autoCheck = checked
                }

                RobotoText
                {
                    Layout.fillWidth: true
                    wrapText: true
                    height: UISettings.listItemHeight
                    label: qsTr("Look for a new version once a day when QLC+ starts (only asks GitHub for the latest release, "
                                + "nothing about you or your projects is sent)")
                    fontSize: UISettings.textSizeDefault * 0.85
                    labelColor: UISettings.fgMedium
                }
            }
        }
}
