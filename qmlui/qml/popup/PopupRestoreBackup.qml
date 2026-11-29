/*
  Q Light Controller Plus
  PopupRestoreBackup.qml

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
import QtQuick.Controls

import org.qlcplus.classes 1.0
import "."

/* The versions of the open project kept by the backup manager, with a one-step restore.
   Restoring loads the chosen version as the current project; the project file on disk
   is only replaced when the project is saved. */
CustomPopupDialog
{
    id: popupRoot
    width: Math.min(mainView.width * 0.85, UISettings.bigItemHeight * 18)
    title: qsTr("Restore a previous version")
    standardButtons: Dialog.Close

    property string projectFile: ""
    property var items: []
    property int selectedIndex: -1
    property bool confirming: false
    property string errorText: ""
    readonly property var current: (selectedIndex >= 0 && selectedIndex < items.length) ? items[selectedIndex] : null
    readonly property real rowHeight: Math.max(36, UISettings.listItemHeight * 1.4)

    function reload()
    {
        projectFile = qlcplus.fileName()
        items = projectFile ? backupManager.backups(projectFile) : []
        selectedIndex = items.length ? 0 : -1
        confirming = false
        errorText = ""
    }

    onAboutToShow: reload()

    contentItem:
        ColumnLayout
        {
            spacing: 8

            RobotoText
            {
                Layout.fillWidth: true
                wrapText: true
                height: UISettings.listItemHeight * 1.4
                label: popupRoot.projectFile
                       ? qsTr("Versions of this project kept before each save and when it was opened. Folder: %1").arg(backupManager.folderOf(popupRoot.projectFile))
                       : qsTr("Save the project first: its versions are kept in a folder next to the project file.")
                labelColor: UISettings.fgLight
                fontSize: UISettings.textSizeDefault * 0.85
            }

            // empty state
            Rectangle
            {
                Layout.fillWidth: true
                height: popupRoot.rowHeight * 2
                visible: popupRoot.projectFile !== "" && popupRoot.items.length === 0
                color: UISettings.bgStrong
                border.width: 1
                border.color: UISettings.lineColor
                radius: UISettings.controlRadius

                RobotoText
                {
                    anchors.centerIn: parent
                    label: qsTr("No older versions yet. A copy of the previous version is kept every time you save.")
                    labelColor: UISettings.fgMedium
                }
            }

            ListView
            {
                id: backupList
                Layout.fillWidth: true
                Layout.preferredHeight: Math.min(popupRoot.items.length, 8) * popupRoot.rowHeight
                visible: popupRoot.items.length > 0
                clip: true
                model: popupRoot.items
                boundsBehavior: Flickable.StopAtBounds
                ScrollBar.vertical: CustomScrollBar { }

                delegate:
                    Rectangle
                    {
                        width: backupList.width
                        height: popupRoot.rowHeight
                        color: index === popupRoot.selectedIndex
                               ? Qt.rgba(UISettings.highlight.r, UISettings.highlight.g, UISettings.highlight.b, 0.18)
                               : (rowArea.containsMouse ? UISettings.hoverFill : "transparent")
                        border.width: 0

                        // selected: accent edge on the left
                        Rectangle
                        {
                            width: 3
                            height: parent.height
                            color: UISettings.highlight
                            visible: index === popupRoot.selectedIndex
                        }

                        Rectangle
                        {
                            anchors.bottom: parent.bottom
                            width: parent.width
                            height: 1
                            color: UISettings.lineColor
                        }

                        RowLayout
                        {
                            anchors.fill: parent
                            anchors.leftMargin: 12
                            anchors.rightMargin: 8
                            spacing: 14

                            RobotoText
                            {
                                Layout.preferredWidth: UISettings.bigItemHeight * 3
                                label: modelData.dateText
                                fontBold: true
                            }

                            RobotoText
                            {
                                Layout.preferredWidth: UISettings.bigItemHeight * 2.2
                                label: modelData.ago
                                labelColor: UISettings.fgLight
                            }

                            RobotoText
                            {
                                Layout.fillWidth: true
                                label: (modelData.fixtures >= 0 ? qsTr("%1 fixtures").arg(modelData.fixtures) : "") +
                                       (modelData.functions >= 0 ? "  ·  " + qsTr("%1 functions").arg(modelData.functions) : "")
                                labelColor: UISettings.fgMedium
                            }

                            // second cue besides the text colour: the snapshot taken when the project was opened
                            Rectangle
                            {
                                visible: modelData.opened
                                radius: UISettings.controlRadius
                                color: "transparent"
                                border.width: 1
                                border.color: UISettings.fgMedium
                                implicitWidth: openedLabel.width + 12
                                implicitHeight: popupRoot.rowHeight * 0.55

                                RobotoText
                                {
                                    id: openedLabel
                                    anchors.centerIn: parent
                                    label: qsTr("when opened")
                                    labelColor: UISettings.fgLight
                                    fontSize: UISettings.textSizeDefault * 0.75
                                }
                            }

                            RobotoText
                            {
                                Layout.preferredWidth: UISettings.bigItemHeight * 1.4
                                label: modelData.sizeText
                                textHAlign: Text.AlignRight
                                labelColor: UISettings.fgMedium
                            }
                        }

                        MouseArea
                        {
                            id: rowArea
                            anchors.fill: parent
                            hoverEnabled: true
                            onClicked:
                            {
                                popupRoot.selectedIndex = index
                                popupRoot.confirming = false
                            }
                            onDoubleClicked:
                            {
                                popupRoot.selectedIndex = index
                                popupRoot.confirming = true
                            }
                        }
                    }
            }

            // one confirmation, naming the version
            Rectangle
            {
                Layout.fillWidth: true
                visible: popupRoot.confirming && popupRoot.current !== null
                color: UISettings.bgStrong
                border.width: 1
                border.color: UISettings.soloColor
                radius: UISettings.controlRadius
                implicitHeight: confirmText.implicitHeight + 24

                Text
                {
                    id: confirmText
                    x: 12
                    y: 12
                    width: parent.width - 24
                    wrapMode: Text.Wrap
                    color: UISettings.fgMain
                    font.family: UISettings.robotoFontName
                    font.pixelSize: UISettings.textSizeDefault
                    text: popupRoot.current
                          ? qsTr("Load the version of %1 (%2) as the open project? %3The file on disk is only replaced when you save.")
                                .arg(popupRoot.current.dateText).arg(popupRoot.current.ago)
                                .arg(qlcplus.docModified ? qsTr("Unsaved changes in the open project are lost. ") : "")
                          : ""
                }
            }

            RobotoText
            {
                Layout.fillWidth: true
                visible: popupRoot.errorText !== ""
                wrapText: true
                label: popupRoot.errorText
                labelColor: UISettings.cutColor
            }

            RowLayout
            {
                Layout.fillWidth: true
                spacing: 8

                GenericButton
                {
                    visible: !popupRoot.confirming
                    enabled: popupRoot.current !== null
                    width: UISettings.bigItemHeight * 3.2
                    label: qsTr("Restore this version")
                    bgColor: UISettings.highlight
                    hoverColor: UISettings.highlightPressed
                    fgColor: UISettings.onFillColor
                    onClicked: popupRoot.confirming = true
                }

                GenericButton
                {
                    visible: popupRoot.confirming
                    width: UISettings.bigItemHeight * 2
                    label: qsTr("Restore")
                    bgColor: UISettings.highlight
                    hoverColor: UISettings.highlightPressed
                    fgColor: UISettings.onFillColor
                    onClicked:
                    {
                        if (popupRoot.current && qlcplus.restoreBackup(popupRoot.current.path))
                            popupRoot.close()
                        else
                        {
                            popupRoot.confirming = false
                            popupRoot.errorText = qsTr("That version could not be loaded.")
                        }
                    }
                }

                GenericButton
                {
                    visible: popupRoot.confirming
                    width: UISettings.bigItemHeight * 2
                    label: qsTr("Cancel")
                    onClicked: popupRoot.confirming = false
                }

                Item { Layout.fillWidth: true }

                GenericButton
                {
                    visible: popupRoot.projectFile !== ""
                    width: UISettings.bigItemHeight * 3.2
                    label: qsTr("Open backups folder")
                    onClicked: backupManager.openFolder(popupRoot.projectFile)
                }
            }
        }
}
