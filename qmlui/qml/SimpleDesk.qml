/*
  Q Light Controller Plus
  SimpleDesk.qml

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
import QtQuick.Controls

import org.qlcplus.classes 1.0
import "."

Rectangle
{
    id: sDeskContainer
    anchors.fill: parent
    color: "transparent"

    property string contextName: "SDESK"
    property bool dmxValues: true
    property real maxValue: 255

    ChannelToolLoader
    {
        id: channelToolLoader
        z: 2

        onValueChanged:
            function (fixtureID, channelIndex, value)
            {
                simpleDesk.setValue(fixtureID, channelIndex, value)
            }
    }

    SplitView
    {
        anchors.fill: parent
        orientation: Qt.Vertical
        z: 1

        handle: Rectangle
        {
            implicitHeight: screenPixelDensity * UISettings.scalingFactor * 0.7
            color: SplitHandle.hovered || SplitHandle.pressed ? UISettings.highlight : UISettings.lineColor
        }

        // Top view (faders)
        Rectangle
        {
            SplitView.minimumHeight: sDeskContainer.height * 0.2
            SplitView.preferredHeight: sDeskContainer.height * 0.6
            SplitView.maximumHeight: sDeskContainer.height * 0.8

            color: "transparent"

            Rectangle
            {
                id: viewToolbar
                width: parent.width
                height: UISettings.iconSizeDefault
                z: 10
                color: UISettings.bgStrong

                Rectangle { y: parent.height - 1; width: parent.width; height: 1; color: UISettings.lineColor }

                RowLayout
                {
                    anchors.fill: parent
                    anchors.leftMargin: 8
                    anchors.rightMargin: 8
                    spacing: 6

                    RobotoText
                    {
                        label: qsTr("Universe")
                        labelColor: UISettings.fgMedium
                    }

                    CustomComboBox
                    {
                        id: viewUniverseCombo
                        implicitWidth: UISettings.bigItemHeight * 2
                        padding: 0
                        model: simpleDesk.universesListModel
                        currValue: simpleDesk.universeFilter
                        onValueChanged: (value) => simpleDesk.universeFilter = value
                    }

                    // universe reset button
                    IconButton
                    {
                        height: UISettings.iconSizeDefault * 0.8
                        width: height
                        faSource: FontAwesome.fa_rotate_left
                        faColor: UISettings.fgLight
                        tooltip: qsTr("Release every overridden channel of this universe")
                        onClicked:
                        {
                            simpleDesk.resetUniverse(viewUniverseCombo.currentIndex)
                        }
                    }

                    Rectangle { Layout.fillWidth: true; color: "transparent" }

                    // DMX/Percentage button
                    DMXPercentageButton
                    {
                        height: parent.height - 2
                        dmxMode: dmxValues
                        onClicked:
                        {
                            if (dmxValues)
                            {
                                dmxValues = false
                                maxValue = 100
                            }
                            else
                            {
                                maxValue = 255
                                dmxValues = true
                            }
                        }
                    }
                }
            }

            // The actual channel list view
            ListView
            {
                id: channelView
                y: viewToolbar.height
                height: parent.height - y
                width: parent.width
                orientation: ListView.Horizontal
                model: simpleDesk.channelList
                boundsBehavior: Flickable.StopAtBounds
                highlightFollowsCurrentItem: false
                currentIndex: -1

                // Set once the saved scroll position has been restored, so that
                // scrolling caused by the restore itself is not saved back
                property bool scrollRestored: false

                // Restore the channel the view was scrolled to before the last
                // context change. Positioning by index is reliable even while the
                // ListView is still laying out its delegates (unlike setting
                // contentX, which gets clamped when contentWidth isn't known yet).
                Component.onCompleted:
                {
                    if (UISettings.simpleDeskScrollIndex > 0)
                        positionViewAtIndex(UISettings.simpleDeskScrollIndex, ListView.Beginning)
                    scrollRestored = true
                }

                // Persist the first visible channel so it can be restored when
                // coming back to the Simple Desk context
                onContentXChanged:
                {
                    if (scrollRestored)
                    {
                        let firstIdx = indexAt(contentX, 0)
                        if (firstIdx >= 0)
                            UISettings.simpleDeskScrollIndex = firstIdx
                    }
                }

                function scrollToItem(chIdx)
                {
                    console.log("[scrollToItem] chIdx: " + chIdx)
                    positionViewAtIndex(chIdx, ListView.Beginning)
                    currentIndex = chIdx
                }

                delegate:
                    Rectangle
                    {
                        id: chRoot
                        implicitWidth: UISettings.iconSizeDefault
                        height: channelView.height - sbar.height
                        color: {
                            if (isOverride)
                            {
                                return Qt.rgba(UISettings.soloColor.r, UISettings.soloColor.g, UISettings.soloColor.b, 0.13)
                            }
                            else
                            {
                                switch (chDisplay)
                                {
                                    case SimpleDesk.None: return "transparent"
                                    case SimpleDesk.Odd: return UISettings.bgFixtureOdd
                                    case SimpleDesk.Even: return UISettings.bgFixtureEven
                                }
                            }
                        }
                        border.width: 1
                        border.color: UISettings.borderColorDark

                        // overridden channel: an amber cap on the strip, the value and the reset button turn amber too
                        Rectangle
                        {
                            visible: chRoot.isOverride
                            z: 5
                            width: parent.width
                            height: 3
                            color: UISettings.soloColor
                        }

                        property Fixture fixtureObj: model.cRef
                        property int chDisplay: model.chDisplay
                        property bool isOverride: model.isOverride

                        ColumnLayout
                        {
                            width: parent.width - 2
                            height: parent.height

                            // channel icon
                            IconButton
                            {
                                width: UISettings.iconSizeMedium
                                Layout.alignment: Qt.AlignHCenter
                                height: width
                                border.width: 0
                                tooltip: fixtureObj ? fixtureManager.channelName(fixtureObj.id, model.chIndex) : ""
                                imgSource: fixtureObj ? fixtureManager.channelIcon(fixtureObj.id, model.chIndex) : ""
                                visible: fixtureObj ? true : false
                                focusPolicy: Qt.ClickFocus

                                onClicked:
                                {
                                    if (fixtureObj)
                                        channelToolLoader.loadChannelTool(this, fixtureObj.id, model.chIndex, model.chValue)
                                }

                                Keys.onPressed: (event) => {
                                    if (event.key === Qt.Key_Escape)
                                        channelToolLoader.visible = false
                                }
                            }

                            // channel fader
                            QLCPlusFader
                            {
                                padding: 0
                                width: parent.width * 0.95
                                Layout.alignment: Qt.AlignHCenter
                                Layout.fillHeight: true
                                focusPolicy: Qt.NoFocus
                                from: 0
                                to: 255
                                value: model.chValue
                                onMoved:
                                {
                                    model.isOverride = true
                                    model.chValue = valueAt(position)
                                    simpleDesk.setValue(fixtureObj ? fixtureObj.id : -1, fixtureObj ? model.chIndex : index, model.chValue)
                                }
                            }

                            // channel value
                            CustomSpinBox
                            {
                                id: chValueSpin
                                implicitWidth: UISettings.iconSizeDefault
                                height: UISettings.listItemHeight * 0.75
                                from: 0
                                to: maxValue
                                suffix: dmxValues ? "" : "%"
                                showControls: false
                                padding: 0
                                horizontalAlignment: Qt.AlignHCenter
                                font.bold: chRoot.isOverride
                                value: dmxValues ? model.chValue : (model.chValue / 255.0) * 100.0
                                onValueModified:
                                {
                                    model.isOverride = true
                                    model.chValue = value * (dmxValues ? 1.0 : 2.55)
                                    simpleDesk.setValue(fixtureObj ? fixtureObj.id : -1, fixtureObj ? model.chIndex : index, model.chValue)
                                }
                            }

                            // DMX address
                            RobotoText
                            {
                                Layout.alignment: Qt.AlignHCenter
                                height: UISettings.listItemHeight * 0.75
                                // Item.focusPolicy exists only from Qt 6.7
                                Component.onCompleted: if ("focusPolicy" in this) focusPolicy = Qt.NoFocus
                                fontSize: UISettings.textSizeDefault
                                labelColor: chRoot.isOverride ? UISettings.soloColor : UISettings.fgLight
                                fontBold: true
                                label: index + 1
                            }

                            // channel reset button
                            IconButton
                            {
                                width: parent.width * 0.8
                                Layout.alignment: Qt.AlignHCenter
                                height: UISettings.listItemHeight
                                faSource: FontAwesome.fa_rotate_left
                                faColor: chRoot.isOverride ? UISettings.soloColor : UISettings.fgMedium
                                bgColor: "transparent"
                                border.width: 0
                                enabled: chRoot.isOverride
                                tooltip: qsTr("Release the channel")
                                focusPolicy: Qt.NoFocus
                                onClicked:
                                {
                                    var channel = index - (fixtureObj ? fixtureObj.address : 0)
                                    simpleDesk.unsetDumpValue(fixtureObj ? fixtureObj.id : -1, channel)
                                    simpleDesk.resetChannel(index)
                                }
                            }
                        }
                    }

                ScrollBar.horizontal:
                    CustomScrollBar {
                        id: sbar
                        orientation: Qt.Horizontal
                    }
            }
        } // Rectangle

        // Bottom view (fixture list, keypad history, keypad)
        Rectangle
        {
            color: "transparent"
            SplitView.fillHeight: true

            Column
            {
                width: parent.width / 2
                height: parent.height

                Rectangle
                {
                    id: fixtureHeader
                    z: 2
                    width: parent.width
                    height: UISettings.iconSizeDefault * 0.85
                    color: UISettings.bgMedium

                    Rectangle { width: 3; height: parent.height * 0.5; anchors.verticalCenter: parent.verticalCenter; color: UISettings.highlight }
                    RobotoText
                    {
                        x: 12
                        height: parent.height
                        fontBold: true
                        label: qsTr("Fixture List")
                    }
                }

                ListView
                {
                    id: fixtureList
                    z: 1
                    height: parent.height - fixtureHeader.height
                    width: parent.width
                    boundsBehavior: Flickable.StopAtBounds
                    model: simpleDesk.fixtureList
                    currentIndex: -1

                    delegate:
                        Rectangle
                        {
                            id: fixtureDelegate
                            width: fixtureList.width
                            height: UISettings.rowHeight
                            color: fixtureList.currentIndex == index ? UISettings.selectionFill : (fxHover.hovered ? UISettings.hoverFill : "transparent")

                            HoverHandler { id: fxHover }

                            Rectangle
                            {
                                visible: fixtureList.currentIndex == index
                                width: 3
                                height: parent.height
                                color: UISettings.highlight
                            }

                            property Fixture fixtureObj: modelData

                            IconTextEntry
                            {
                                width: parent.width
                                height: UISettings.rowHeight

                                tLabel: fixtureObj.name
                                iSrc: fixtureObj.iconResource(true)

                                MouseArea
                                {
                                    id: fxiMa
                                    anchors.fill: parent

                                    onClicked:
                                    {
                                        fixtureList.currentIndex = index
                                        channelView.scrollToItem(fixtureObj.address)
                                    }
                                }
                            }

                            RobotoText
                            {
                                x: parent.width - width
                                height: UISettings.rowHeight
                                rightMargin: 10
                                labelColor: UISettings.fgMedium
                                label: (fixtureObj.address + 1) + " - " + (fixtureObj.address + fixtureObj.channels)
                            }
                        }
                }
            }

            Column
            {
                x: parent.width / 2
                width: parent.width / 2
                height: parent.height

                Rectangle
                {
                    id: historyHeader
                    z: 2
                    width: parent.width - keypad.width
                    height: UISettings.iconSizeDefault * 0.85
                    color: UISettings.bgMedium

                    Rectangle { width: 3; height: parent.height * 0.5; anchors.verticalCenter: parent.verticalCenter; color: UISettings.highlight }
                    RobotoText
                    {
                        x: 12
                        height: parent.height
                        fontBold: true
                        label: qsTr("Commands history")
                    }

                    RobotoText
                    {
                        anchors.right: parent.right
                        anchors.rightMargin: 8
                        height: parent.height
                        width: parent.width - 190
                        wrapText: true
                        fontSize: UISettings.textSizeDefault * 0.75
                        textHAlign: Text.AlignRight
                        label: simpleDesk.keypadFeedback
                        labelColor: simpleDesk.keypadFeedbackError ? UISettings.cutColor : UISettings.fgMedium
                    }

                    Rectangle
                    {
                        x: parent.width - 1
                        width: 1
                        height: parent.height
                        color: UISettings.lineColor
                    }
                }

                ListView
                {
                    id: keypadHistory
                    z: 1
                    height: parent.height - historyHeader.height
                    width: parent.width - keypad.width
                    boundsBehavior: Flickable.StopAtBounds
                    model: simpleDesk.commandHistory

                    delegate:
                        RobotoText
                        {
                            label: modelData
                            width: keypadHistory.width

                            Rectangle
                            {
                                y: parent.height - 1
                                width: parent.width
                                height: 1
                                color: UISettings.lineColor
                            }

                            MouseArea
                            {
                                anchors.fill: parent
                                onDoubleClicked: keypad.commandString = modelData
                            }
                        }

                    Rectangle
                    {
                        x: parent.width - 1
                        width: 1
                        height: parent.height
                        color: UISettings.lineColor
                    }
                }
            }

            KeyPad
            {
                id: keypad
                history: simpleDesk.commandHistory
                x: parent.width - width
                height: parent.height

                onExecuteCommand: (cmd) =>
                {
                    if (simpleDesk.sendKeypadCommand(cmd))
                        keypad.commandString = ""
                }
            }
        }
    }
}
