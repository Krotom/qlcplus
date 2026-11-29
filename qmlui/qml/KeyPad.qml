/*
  Q Light Controller Plus
  KeyPad.qml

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

import QtQuick
import QtQuick.Layouts

import "TimeUtils.js" as TimeUtils

import "."

Rectangle
{
    id: keyPadRoot
    width: UISettings.bigItemHeight * 2.5
    // the DMX keypad has a seventh row (OF / AND / %): squeeze the rows so it fits the same height
    property real minItemHeight: showDMXcontrol ? UISettings.iconSizeDefault * 6 / 7 : UISettings.iconSizeDefault
    implicitHeight: minItemHeight * keyPadGrid.rows
    height: keyPadGrid.height
    color: "transparent"

    property bool showDMXcontrol: true
    property bool showTapButton: false

    /** The commands typed before, the latest first: Up and Down in the command box walk through them */
    property var history: []
    property int historyIndex: -1

    function recall(step)
    {
        if (!history || history.length === 0)
            return
        var idx = Math.max(-1, Math.min(history.length - 1, historyIndex + step))
        historyIndex = idx
        commandBox.text = idx >= 0 ? history[idx] : ""
        commandBox.cursorPosition = commandBox.text.length
    }

    property alias commandString: commandBox.text
    property real itemHeight: Math.max(minItemHeight, keyPadRoot.height / keyPadGrid.rows) - 3

    //needed for bpm tapping
    property double tapTimeValue: 0
    property int tapCount: 0
    property double lastTap: 0
    property var tapHistory: []

    onVisibleChanged: if (visible) commandBox.selectAndFocus()

    signal executeCommand(string cmd)
    onExecuteCommand: historyIndex = -1
    signal escapePressed()
    signal tapTimeChanged(int time)

    Timer
    {
        id: tapTimer
        repeat: true
        running: false
        interval: 500

        onTriggered:
        {
            if (tapButton.border.color == UISettings.lineColor)
                tapButton.border.color = UISettings.liveColor
            else
                tapButton.border.color = UISettings.lineColor
        }
    }

    GridLayout
    {
        id: keyPadGrid
        width: parent.width
        columns: showDMXcontrol ? 4 : 3
        rows: showDMXcontrol ? 7 : 6
        rowSpacing: 3
        columnSpacing: 3

        // row 1
        CustomTextEdit
        {
            id: commandBox
            property int span: showTapButton ? keyPadGrid.columns - 1 : keyPadGrid.columns
            Layout.columnSpan: span
            Layout.fillWidth: true
            implicitHeight: itemHeight
            color: UISettings.fgLight
            onAccepted: keyPadRoot.executeCommand(keyPadRoot.commandString)
            Keys.onEscapePressed: keyPadRoot.escapePressed()
            Keys.onUpPressed: keyPadRoot.recall(1)
            Keys.onDownPressed: keyPadRoot.recall(-1)
        }

        GenericButton
        {
            id: tapButton
            visible: showTapButton
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: qsTr("Tap")

            onClicked: (mouseButton) =>
            {
                /* right click resets the current TAP time */
                if (mouseButton === Qt.RightButton)
                {
                    tapTimer.stop()
                    tapButton.border.color = UISettings.lineColor
                    lastTap = 0
                    tapHistory = []
                }
                else
                {
                    var currTime = new Date().getTime()

                    if (lastTap != 0 && currTime - lastTap < 1500)
                    {
                        var newTime = currTime - lastTap

                        tapHistory.push(newTime)

                        tapTimeValue = TimeUtils.calculateBPMByTapIntervals(tapHistory)

                        keyPadRoot.tapTimeChanged(tapTimeValue)
                        tapTimer.interval = tapTimeValue
                        tapTimer.restart()
                    }
                    else
                    {
                        lastTap = 0
                        tapHistory = []
                    }
                    lastTap = currTime
                }
            }
        }

        // row 2
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "7"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "8"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "9"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "AT"
            onClicked: commandBox.appendText(" AT ")
        }

        // row 3
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "4"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "5"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "6"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "THRU"
            onClicked: commandBox.appendText(" THRU ")
        }

        // row 4
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "1"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "2"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "3"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "FULL"
            onClicked: commandBox.appendText(" FULL ")
        }

        // row 5
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: showDMXcontrol ? "-%" : "-"
            repetition: true
            onClicked:
            {
                if (showDMXcontrol)
                    commandBox.appendText(" -% ")
                else
                    commandBox.text = parseInt(commandBox.text) - 1
            }
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "0"
            onClicked: commandBox.appendText(label)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: showDMXcontrol ? "+%" : "+"
            repetition: true
            onClicked:
            {
                if (showDMXcontrol)
                    commandBox.appendText(" +% ")
                else
                    commandBox.text = parseInt(commandBox.text) + 1
            }
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "ZERO"
            onClicked: commandBox.appendText(" ZERO ")
        }

        // row 6, same keys as the keypad of the web interface
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "%"
            onClicked: commandBox.appendText(" % ")
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "OF"
            onClicked: commandBox.appendText(" OF ")
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "BY"
            onClicked: commandBox.appendText(" BY ")
        }
        GenericButton
        {
            visible: showDMXcontrol
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "AND"
            onClicked: commandBox.appendText(" AND ")
        }

        // row 7
        GenericButton
        {
            Layout.columnSpan: showDMXcontrol ? 3 : 2
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "ENTER"
            bgColor: UISettings.highlightPressed
            hoverColor: UISettings.highlight
            pressedColor: UISettings.bgControl
            border.color: UISettings.highlight
            onClicked: keyPadRoot.executeCommand(keyPadRoot.commandString)
        }
        GenericButton
        {
            Layout.fillWidth: true
            implicitHeight: itemHeight
            label: "CLR"
            onClicked: keyPadRoot.commandString = ""
        }
    }
}
