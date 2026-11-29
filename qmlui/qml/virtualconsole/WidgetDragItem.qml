/*
  Q Light Controller Plus
  WidgetDragItem.qml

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
import "."

Rectangle
{
    x: 3
    id: widgetDragItem
    // when dragged, the item reduces to just the icon square so that it can
    // be centered on the mouse/finger position and dropped more intuitively
    width: reduced ? iconBox.width : parent.width
    height: reduced ? iconBox.height : UISettings.listItemHeight * 1.7
    color: "transparent"

    property string widgetName
    property string widgetType
    property string widgetIconName
    property bool reduced: Drag.active

    // one monochrome glyph per widget type
    function glyphFor(name)
    {
        switch (name)
        {
            case "frame": return FontAwesome.fa_window_maximize
            case "soloframe": return FontAwesome.fa_layer_group
            case "button": return FontAwesome.fa_hand_pointer
            case "buttonmatrix": return FontAwesome.fa_table_cells
            case "slider": return FontAwesome.fa_sliders
            case "sliders": return FontAwesome.fa_sliders
            case "knob": return FontAwesome.fa_gauge_high
            case "cuelist": return FontAwesome.fa_list_ol
            case "speed": return FontAwesome.fa_stopwatch
            case "xypad": return FontAwesome.fa_up_down_left_right
            case "animation": return FontAwesome.fa_wand_magic_sparkles
            case "label": return FontAwesome.fa_font
            case "audiotriggers": return FontAwesome.fa_wave_square
            case "clock": return FontAwesome.fa_clock
            default: return FontAwesome.fa_square
        }
    }

    // hover / press feedback of the list row
    Rectangle
    {
        anchors.fill: parent
        visible: !reduced && rowHover.hovered
        color: UISettings.bgControl
        radius: UISettings.controlRadius
    }
    HoverHandler { id: rowHover }

    Row
    {
        spacing: 8
        Rectangle
        {
            id: iconBox
            radius: UISettings.controlRadius
            height: UISettings.listItemHeight * 1.7 - 8
            width: height
            color: UISettings.bgMedium
            border.width: 1
            border.color: rowHover.hovered || reduced ? UISettings.highlight : UISettings.lineColor
            x: reduced ? 0 : 5
            y: reduced ? 0 : 4

            Text
            {
                anchors.centerIn: parent
                font.family: UISettings.fontAwesomeFontName
                font.pixelSize: parent.height * 0.5
                color: rowHover.hovered || reduced ? UISettings.highlight : UISettings.fgLight
                text: glyphFor(widgetIconName)
            }
        }

        RobotoText
        {
            height: widgetDragItem.height
            width: widgetDragItem.width - iconBox.width - 14
            label: widgetName
            fontSize: UISettings.textSizeDefault * 0.95
            wrapText: true
            textVAlign: Text.AlignVCenter
            visible: reduced ? false : true
        }
    }
}
