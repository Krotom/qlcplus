/*
  Q Light Controller Plus
  QLCPlusKnob.qml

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
import QtQuick.Controls
import QtQuick.Controls.Basic

import "CanvasDrawFunctions.js" as DrawFuncs
import "."

Dial
{
    id: control
    implicitHeight: 50
    implicitWidth: 50
    height: implicitHeight
    width: implicitWidth
    clip: true

    from: 0
    to: 255
    stepSize: 1.0
    wheelEnabled: false

    property bool drawOuterLevel: true
    property real knobSize: Math.min(width, height)

    /** Base color of the knob body. When set to a non-gray color, the dial
     *  body is tinted accordingly (used e.g. for R/G/B knobs) */
    property color knobColor: "#808080"

    /** Draw the current value in the middle of the knob */
    property bool showValue: false

    /** Color of the level progress arc */
    property color levelColor: UISettings.highlight

    onPositionChanged: kCanvas.requestPaint()
    onHeightChanged: kCanvas.requestPaint()
    onWidthChanged: kCanvas.requestPaint()
    onKnobColorChanged: kCanvas.requestPaint()
    onLevelColorChanged: kCanvas.requestPaint()

    MouseArea
    {
        anchors.fill: parent
        acceptedButtons: Qt.NoButton

        onWheel: (wheel) =>
        {
            if (!control.enabled)
                return

            var previousValue = control.value
            var rawSteps = wheel.angleDelta.y / 120.0
            if (rawSteps === 0 && wheel.pixelDelta.y !== 0)
                rawSteps = wheel.pixelDelta.y > 0 ? 1 : -1

            var steps = rawSteps > 0 ? Math.ceil(rawSteps) : Math.floor(rawSteps)
            if (steps > 0)
            {
                for (var i = 0; i < steps; i++)
                    control.increase()
            }
            else if (steps < 0)
            {
                for (var j = 0; j < -steps; j++)
                    control.decrease()
            }

            if (control.value !== previousValue)
                control.moved()

            // Keep wheel control local to the knob and avoid page Flickable scrolling.
            wheel.accepted = true
        }
    }

    background: Canvas {
        id: kCanvas
        width: control.knobSize
        height: control.knobSize
        anchors.centerIn: parent
        antialiasing: true
        contextType: "2d"

        onPaint:
        {
            if (!context)
                return

            var startAngle = 90 + 40
            var arcWidth = 4
            // flat: a neutral knob follows the theme, a tinted one (R/G/B knobs) keeps its colour
            var neutral = (Math.abs(control.knobColor.r - control.knobColor.g) < 0.02 && Math.abs(control.knobColor.g - control.knobColor.b) < 0.02)
            var bodyColor = neutral ? UISettings.bgControl : Qt.darker(control.knobColor, 1.6)
            var capColor = neutral ? UISettings.bgMedium : Qt.darker(control.knobColor, 2.2)

            context.globalAlpha = 1.0
            context.clearRect(0, 0, width, height)

            context.beginPath()
            context.fillStyle = bodyColor.toString()
            context.arc(width / 2, height / 2, (width * 0.5) - arcWidth, 0, 2 * Math.PI)
            context.fill()
            context.closePath()

            context.beginPath()
            context.fillStyle = capColor.toString()
            context.arc(width / 2, height / 2, (width * 0.35), 0, 2 * Math.PI)
            context.fill()
            context.closePath()

            if (drawOuterLevel)
            {
                // the empty part of the travel
                context.beginPath()
                context.strokeStyle = UISettings.bgStrong.toString()
                context.lineWidth = arcWidth
                context.arc(width / 2, height / 2, (width / 2) - (arcWidth / 2),
                            DrawFuncs.degToRad(startAngle),
                            DrawFuncs.degToRad(startAngle + 280))
                context.stroke()
                context.closePath()

                context.beginPath()
                context.strokeStyle = control.levelColor.toString()
                context.lineWidth = arcWidth
                context.arc(width / 2, height / 2, (width / 2) - (arcWidth / 2),
                            DrawFuncs.degToRad(startAngle),
                            DrawFuncs.degToRad(startAngle + (control.position * 280)))
                context.stroke()
                context.closePath()
            }
        }
    }

    Text
    {
        visible: control.showValue
        anchors.centerIn: parent
        font.family: UISettings.robotoFontName
        font.pixelSize: control.knobSize * 0.24
        font.bold: true
        color: UISettings.fgMain
        text: Math.round(control.value)
    }

    handle: Rectangle {
        id: handleItem
        x: background.x + background.width / 2 - handle.width / 2
        y: background.y + background.height / 2 - handle.height / 2
        width: control.knobSize / 7
        height: width
        color: control.pressed ? UISettings.highlight : UISettings.fgMain
        border.width: 1
        border.color: UISettings.bgStrong
        radius: height / 2
        antialiasing: true
        opacity: control.enabled ? 1 : 0.3
        transform: [
            Translate {
                y: -Math.min(control.background.width, control.background.height) * 0.35 + handleItem.height / 2
            },
            Rotation {
                angle: control.angle
                origin.x: handleItem.width / 2
                origin.y: handleItem.height / 2
            }
        ]
    }
}
