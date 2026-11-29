/*
  Q Light Controller Plus
  QLCPlusFader.qml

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
import QtQuick.Controls.Basic

import "."

Slider
{
    id: slider
    width: 32
    height: 100
    orientation: Qt.Vertical
    from: 0
    to: 255
    stepSize: 1.0
    wheelEnabled: true

    property Gradient handleGradient: defaultGradient
    property Gradient handleGradientHover: defaultGradientHover
    property color trackColor: defaultTrackColor
    property real scaleFactor: 1.0

    property color defaultTrackColor: UISettings.highlight
    property Gradient defaultGradient:
        Gradient
        {
            GradientStop { position: 0; color: "#D3DAE3" }
            GradientStop { position: 0.46; color: "#D3DAE3" }
            GradientStop { position: 0.47; color: "#0C0E11" }
            GradientStop { position: 0.53; color: "#0C0E11" }
            GradientStop { position: 0.54; color: "#D3DAE3" }
            GradientStop { position: 1.0; color: "#D3DAE3" }
        }

    property Gradient defaultGradientHover:
        Gradient
        {
            GradientStop { position: 0; color: "#FFFFFF" }
            GradientStop { position: 0.46; color: "#FFFFFF" }
            GradientStop { position: 0.47; color: "#3EA6FF" }
            GradientStop { position: 0.53; color: "#3EA6FF" }
            GradientStop { position: 0.54; color: "#FFFFFF" }
            GradientStop { position: 1.0; color: "#FFFFFF" }
        }

    background:
        Rectangle
        {
            y: slider.leftPadding
            x: slider.topPadding + slider.availableWidth / 2 - width / 2
            //implicitWidth: 5
            implicitHeight: slider.height
            width: 4
            height: slider.availableHeight
            radius: 2
            color: trackColor

            Rectangle
            {
                width: parent.width
                height: slider.visualPosition * parent.height
                color: UISettings.bgLight
                radius: 2
            }
        }

    handle:
        Rectangle
        {
            y: slider.leftPadding + slider.visualPosition * (slider.availableHeight - height)
            x: slider.topPadding + slider.availableWidth / 2 - width / 2
            // shrink to fit the available width, up to the default size
            implicitWidth: Math.min(UISettings.iconSizeDefault * slider.scaleFactor, slider.width)
            implicitHeight: implicitWidth * 0.75
            gradient: pressed ? handleGradientHover : handleGradient
            border.color: UISettings.lineColor
            border.width: 1
            radius: UISettings.controlRadius
        }
}
