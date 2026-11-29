/*
  Q Light Controller Plus
  PopupPassthrough.qml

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
import QtQuick.Controls
import QtQuick.Layouts

import org.qlcplus.classes 1.0
import "."

/* How the DMX that comes into a universe (a lighting console on the input of a USB-DMX interface)
   meets the values of QLC+ itself. Channels parked in Simple Desk are always above the input. */
CustomPopupDialog
{
    id: ptPopup
    title: qsTr("DMX input priority")
    standardButtons: Dialog.Ok
    width: Math.max(UISettings.bigItemHeight * 9, mainView.width / 3)

    property Universe universe: null
    onUniverseChanged: channelsEdit.text = universe ? universe.passthroughChannels : ""
    Component.onCompleted: channelsEdit.text = universe ? universe.passthroughChannels : ""

    // the list shows the two "on top" variants together: position -> mode number, and back
    readonly property var modeOrder: [0, 1, 3, 2]

    function descriptionFor(mode)
    {
        if (mode === 1)
            return qsTr("The input replaces what QLC+ sends on the channels below, zero included. Use it for the channels your console drives, so nothing in QLC+ can change them.")
        if (mode === 3)
            return qsTr("An input above 0 wins and QLC+ cannot touch that channel. An input of 0 releases the channel: QLC+ keeps it.")
        if (mode === 2)
            return qsTr("A channel QLC+ sets above 0 cannot be touched by the console. The console only changes the channels QLC+ leaves at 0.")
        return qsTr("On every channel the higher of the input and QLC+ wins. Neither can turn the other one down.")
    }

    contentItem:
        GridLayout
        {
            width: parent.width
            columns: 2
            columnSpacing: 8
            rowSpacing: 8

            RobotoText { label: qsTr("Priority") }

            CustomComboBox
            {
                id: modeBox
                Layout.fillWidth: true
                model: [
                    { mLabel: qsTr("Highest value wins"), mValue: 0 },
                    { mLabel: qsTr("Console on top"), mValue: 1 },
                    { mLabel: qsTr("Console on top, zero releases"), mValue: 3 },
                    { mLabel: qsTr("Console underneath"), mValue: 2 }
                ]
                currentIndex: ptPopup.universe ? Math.max(0, ptPopup.modeOrder.indexOf(ptPopup.universe.passthroughMode)) : 0
                onActivated: if (ptPopup.universe) ptPopup.universe.passthroughMode = ptPopup.modeOrder[currentIndex]
            }

            RobotoText
            {
                Layout.columnSpan: 2
                Layout.fillWidth: true
                wrapText: true
                height: UISettings.iconSizeDefault * 1.6
                fontSize: UISettings.textSizeDefault * 0.85
                labelColor: UISettings.fgMedium
                label: ptPopup.descriptionFor(ptPopup.modeOrder[modeBox.currentIndex])
            }

            RobotoText { label: qsTr("Console channels"); visible: ptPopup.modeOrder[modeBox.currentIndex] === 1 || ptPopup.modeOrder[modeBox.currentIndex] === 3 }

            CustomTextEdit
            {
                id: channelsEdit
                visible: ptPopup.modeOrder[modeBox.currentIndex] === 1 || ptPopup.modeOrder[modeBox.currentIndex] === 3
                Layout.fillWidth: true
                placeholderText: "1,5-12,512"
                // not a binding: the list must not be rewritten while it is being typed
                // applied while typing: a text that is not a channel list is ignored and the hint turns red
                property bool invalid: false
                onTextEdited:
                {
                    if (ptPopup.universe)
                        invalid = !ptPopup.universe.setPassthroughChannels(text)
                }
                // on Enter or when leaving the field, show the list the way it is stored (1,5-12,512)
                function tidy()
                {
                    if (ptPopup.universe && !invalid)
                        text = ptPopup.universe.passthroughChannels
                }
                onAccepted: tidy()
                onEditingFinished: tidy()
            }

            RobotoText
            {
                Layout.columnSpan: 2
                Layout.fillWidth: true
                visible: channelsEdit.visible
                wrapText: true
                height: UISettings.iconSizeDefault * 1.2
                fontSize: UISettings.textSizeDefault * 0.85
                labelColor: channelsEdit.invalid ? UISettings.cutColor : UISettings.fgMedium
                label: channelsEdit.invalid ? qsTr("Not a channel list. Use channel numbers 1 to 512 with , between items and - for through, like 1,5-12,512.")
                                            : qsTr("Channels the console controls, like 1,5-12,512 (comma separates, dash means through).")
            }

            RobotoText
            {
                Layout.columnSpan: 2
                Layout.fillWidth: true
                wrapText: true
                height: UISettings.iconSizeDefault * 1.2
                fontSize: UISettings.textSizeDefault * 0.85
                labelColor: UISettings.fgMedium
                label: qsTr("Channels parked in Simple Desk stay above the console in every mode.")
            }
        }
}
