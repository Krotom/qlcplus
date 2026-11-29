/*
  Q Light Controller Plus
  StatusChip.qml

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
import QtQuick.Controls.Basic

import "."

/* A flat status / quick action chip of the top bar: glyph, optional label, optional counter.
   `active` fills it with `activeColor` (live = green, cut = red...), so a state is never carried by colour alone:
   the label and the glyph stay on it. */
Rectangle
{
    id: chipRoot
    implicitHeight: UISettings.iconSizeDefault * 0.78
    implicitWidth: chipRow.implicitWidth + 16
    radius: UISettings.controlRadius
    color: active ? activeColor : (chipMouse.containsMouse && clickable ? UISettings.bgControl : UISettings.bgMedium)
    border.width: chipMouse.activeFocus ? 2 : 1
    border.color: chipMouse.activeFocus ? UISettings.highlight : (active ? activeColor : UISettings.lineColor)
    opacity: chipRoot.enabled ? 1.0 : 0.45

    property string faSource: ""
    property string label: ""
    property string tooltip: ""
    property bool showLabel: true
    property bool active: false
    property bool clickable: true
    property int badge: 0
    property color activeColor: UISettings.highlight
    property color idleColor: UISettings.fgLight
    property color dotColor: "transparent"

    signal clicked

    Row
    {
        id: chipRow
        anchors.centerIn: parent
        spacing: 6

        Rectangle
        {
            visible: chipRoot.dotColor.a > 0
            anchors.verticalCenter: parent.verticalCenter
            width: UISettings.iconSizeDefault * 0.2
            height: width
            radius: width / 2
            color: chipRoot.dotColor
        }

        Text
        {
            visible: chipRoot.faSource !== ""
            anchors.verticalCenter: parent.verticalCenter
            font.family: UISettings.fontAwesomeFontName
            font.pixelSize: UISettings.textSizeDefault
            color: chipRoot.active ? UISettings.onFillColor : chipRoot.idleColor
            text: chipRoot.faSource
        }

        Text
        {
            visible: chipRoot.showLabel && chipRoot.label !== ""
            anchors.verticalCenter: parent.verticalCenter
            font.family: UISettings.robotoFontName
            font.pixelSize: UISettings.textSizeDefault * 0.85
            font.bold: true
            color: chipRoot.active ? UISettings.onFillColor : chipRoot.idleColor
            text: chipRoot.label
        }

        Rectangle
        {
            visible: chipRoot.badge > 0
            anchors.verticalCenter: parent.verticalCenter
            width: Math.max(height, badgeText.implicitWidth + 8)
            height: UISettings.iconSizeDefault * 0.42
            radius: height / 2
            color: chipRoot.active ? UISettings.onFillColor : UISettings.highlight

            Text
            {
                id: badgeText
                anchors.centerIn: parent
                font.family: UISettings.robotoFontName
                font.pixelSize: parent.height * 0.72
                font.bold: true
                color: chipRoot.active ? chipRoot.activeColor : UISettings.onFillColor
                text: chipRoot.badge
            }
        }
    }

    MouseArea
    {
        id: chipMouse
        anchors.fill: parent
        hoverEnabled: true
        enabled: chipRoot.clickable
        focusPolicy: Qt.TabFocus
        onClicked: chipRoot.clicked()
        Keys.onReturnPressed: chipRoot.clicked()
        Keys.onSpacePressed: chipRoot.clicked()
    }

    ToolTip
    {
        visible: chipMouse.containsMouse && chipRoot.tooltip !== ""
        text: chipRoot.tooltip
        delay: 700
        timeout: 5000
        background: Rectangle { color: UISettings.bgMedium; border.width: 1; border.color: UISettings.lineColor; radius: UISettings.controlRadius }
        contentItem: Text { text: chipRoot.tooltip; color: UISettings.fgMain; font.family: UISettings.robotoFontName; font.pixelSize: UISettings.textSizeDefault * 0.9 }
    }
}
