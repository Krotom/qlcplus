/*
  Q Light Controller Plus
  PopupShortcuts.qml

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

/* Every keyboard shortcut in one place, opened with F1 (and from the command palette).
   The keys are the ones of the code: MainView.qml, contextmanager.cpp, the Virtual Console,
   the Show Manager and the keypad. When a key is added, add it here. */
CustomPopupDialog
{
    id: popupRoot
    width: Math.min(mainView.width * 0.9, UISettings.bigItemHeight * 22)
    height: Math.min(mainView.height * 0.9, UISettings.bigItemHeight * 14)
    title: qsTr("Keyboard shortcuts")
    standardButtons: Dialog.Close

    readonly property var groups: [
        { name: qsTr("Everywhere"), rows: [
            [ ["Ctrl", "+", "1 … 5"], qsTr("Switch screen: Fixtures & Functions, Virtual Console, Simple Desk, Show Manager, Input/Output") ],
            [ ["Ctrl", "+", "PgUp", "/", "PgDn"], qsTr("Previous / next screen") ],
            [ ["Ctrl", "+", "K"], qsTr("Command palette: jump anywhere, run an action, start a function") ],
            [ ["Ctrl", "+", "B"], qsTr("Blackout on / off") ],
            [ ["Ctrl", "+", "."], qsTr("Stop all the running functions") ],
            [ ["F1"], qsTr("This list") ],
            [ ["F11"], qsTr("Full screen") ],
            [ ["Ctrl", "+", "N", "/", "O", "/", "S"], qsTr("New, open, save the project (Ctrl+Shift+S: save as)") ],
            [ ["Ctrl", "+", "Z", "/", "Ctrl", "+", "Y"], qsTr("Undo / redo (Ctrl+Shift+Z also redoes)") ] ] },
        { name: qsTr("Fixtures & Functions"), rows: [
            [ ["Ctrl", "+", "F"], qsTr("Go to the filter box of the list (Esc empties it)") ],
            [ ["Enter"], qsTr("Open the selected function in its editor") ],
            [ ["Space"], qsTr("Run / stop the selected functions (the preview)") ],
            [ ["Ctrl", "+", "A"], qsTr("Select all the fixtures of the 2D / 3D view") ],
            [ ["Ctrl", "+", "Tab"], qsTr("Next fixture group") ],
            [ ["Delete"], qsTr("Delete the selection") ] ] },
        { name: qsTr("Simple Desk keypad"), rows: [
            [ ["Enter"], qsTr("Run the command") ],
            [ ["↑", "/", "↓"], qsTr("Earlier / later command from the history (kept between sessions)") ],
            [ ["Esc"], qsTr("Leave the command box") ] ] },
        { name: qsTr("Virtual Console"), rows: [
            [ ["←", "↑", "→", "↓"], qsTr("Move the selected widgets (Shift: bigger steps)") ],
            [ ["Ctrl", "+", "C", "/", "X", "/", "V"], qsTr("Copy, cut, paste widgets") ],
            [ ["Delete"], qsTr("Delete the selected widgets") ],
            [ ["Esc"], qsTr("Clear the selection") ] ] },
        { name: qsTr("Show Manager"), rows: [
            [ ["Space"], qsTr("Play / pause the show") ],
            [ ["Home"], qsTr("Back to the start") ],
            [ ["Ctrl", "+", "Wheel"], qsTr("Zoom the timeline") ],
            [ ["Delete", "/", "Ctrl", "+", "C", "/", "V"], qsTr("Delete, copy, paste the selected items") ] ] }
    ]

    contentItem:
        Flickable
        {
            id: flick
            clip: true
            contentHeight: col.height
            boundsBehavior: Flickable.StopAtBounds
            ScrollBar.vertical: ScrollBar { }

            Column
            {
                id: col
                width: flick.width - 12
                spacing: 4

                Repeater
                {
                    model: popupRoot.groups

                    Column
                    {
                        width: col.width
                        spacing: 2

                        RobotoText
                        {
                            height: UISettings.listItemHeight * 1.3
                            fontBold: true
                            labelColor: UISettings.highlight
                            label: modelData.name
                        }

                        Repeater
                        {
                            model: modelData.rows

                            RowLayout
                            {
                                width: col.width
                                spacing: 12
                                height: Math.max(UISettings.listItemHeight, 28)

                                // the keys, one cap for each key of the combination
                                Row
                                {
                                    Layout.preferredWidth: UISettings.bigItemHeight * 5
                                    Layout.alignment: Qt.AlignVCenter
                                    spacing: 4

                                    Repeater
                                    {
                                        model: modelData[0]

                                        Item
                                        {
                                            readonly property bool plain: modelData === "+" || modelData === "/"
                                            width: plain ? sep.implicitWidth + 2 : Math.max(height, keyText.implicitWidth + 14)
                                            height: UISettings.listItemHeight * 0.85

                                            Text
                                            {
                                                id: sep
                                                visible: parent.plain
                                                anchors.centerIn: parent
                                                text: modelData
                                                color: UISettings.fgMedium
                                                font.family: UISettings.robotoFontName
                                                font.pixelSize: UISettings.textSizeDefault * 0.85
                                            }

                                            Rectangle
                                            {
                                                visible: !parent.plain
                                                anchors.fill: parent
                                                radius: 4
                                                color: UISettings.bgControl
                                                border.color: UISettings.lineColor

                                                Text
                                                {
                                                    id: keyText
                                                    anchors.centerIn: parent
                                                    text: parent.visible ? modelData : ""
                                                    color: UISettings.fgMain
                                                    font.family: UISettings.robotoFontName
                                                    font.pixelSize: UISettings.textSizeDefault * 0.85
                                                    font.bold: true
                                                }
                                            }
                                        }
                                    }
                                }

                                RobotoText
                                {
                                    Layout.fillWidth: true
                                    Layout.alignment: Qt.AlignVCenter
                                    wrapText: true
                                    height: parent.height
                                    label: modelData[1]
                                    fontSize: UISettings.textSizeDefault * 0.95
                                }
                            }
                        }
                    }
                }
            }
        }
}
