/*
  Q Light Controller Plus
  CustomScrollBar.qml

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

ScrollBar
{
    id: control
    active: true
    visible: size == 1.0 ? false : true
    orientation: Qt.Vertical

    background:
        Rectangle
        {
            color: "transparent"
        }

    contentItem:
        Rectangle
        {
            implicitWidth: UISettings.scrollBarWidth * 0.75
            implicitHeight: UISettings.scrollBarWidth * 0.75
            radius: Math.min(width, height) / 2
            color: control.pressed ? UISettings.highlight : (control.hovered ? UISettings.bgLighter : UISettings.bgLight)
            opacity: control.pressed || control.hovered ? 1.0 : 0.7
        }
}
