/*
  Q Light Controller Plus
  VCMuteChips.qml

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

import org.qlcplus.classes 1.0
import "."

/* The two output switches of a Virtual Console widget:
   M mutes it (no DMX, no functions started, input ignored),
   S solos it (everything that is not soloed is silenced). */
Row
{
    id: chipsRoot
    spacing: 2

    property VCWidget wObj: null
    property real chipSize: UISettings.iconSizeMedium * 0.6

    Rectangle
    {
        width: chipsRoot.chipSize
        height: width
        radius: UISettings.controlRadius
        color: wObj && wObj.muted ? UISettings.cutColor : (muteArea.containsMouse ? UISettings.bgControl : UISettings.bgStrong)
        border.width: 1
        border.color: wObj && wObj.muted ? UISettings.cutColor : UISettings.lineColor

        Text
        {
            anchors.centerIn: parent
            text: "M"
            font.family: UISettings.robotoFontName
            font.bold: true
            font.pixelSize: parent.height * 0.6
            color: wObj && wObj.muted ? UISettings.onFillColor : UISettings.fgLight
        }

        MouseArea
        {
            id: muteArea
            anchors.fill: parent
            hoverEnabled: true
            onClicked: if (wObj) wObj.muted = !wObj.muted
        }
    }

    Rectangle
    {
        width: chipsRoot.chipSize
        height: width
        radius: UISettings.controlRadius
        color: wObj && wObj.solo ? UISettings.soloColor : (soloArea.containsMouse ? UISettings.bgControl : UISettings.bgStrong)
        border.width: 1
        border.color: wObj && wObj.solo ? UISettings.soloColor : UISettings.lineColor

        Text
        {
            anchors.centerIn: parent
            text: "S"
            font.family: UISettings.robotoFontName
            font.bold: true
            font.pixelSize: parent.height * 0.6
            color: wObj && wObj.solo ? UISettings.onFillColor : UISettings.fgLight
        }

        MouseArea
        {
            id: soloArea
            anchors.fill: parent
            hoverEnabled: true
            onClicked: if (wObj) wObj.solo = !wObj.solo
        }
    }
}
