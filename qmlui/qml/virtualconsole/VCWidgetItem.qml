/*
  Q Light Controller Plus
  VCWidgetItem.qml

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

import org.qlcplus.classes 1.0
import "."

Rectangle
{
    id: wRoot
    x: wObj ? wObj.geometry.x : 0
    y: wObj ? wObj.geometry.y : 0
    width: wObj ? wObj.geometry.width : 100
    height: wObj ? wObj.geometry.height : 100
    color: wObj ? wObj.backgroundColor : "darkgray"
    border.width: 1
    border.color: UISettings.lineColor
    z: wObj ? wObj.zIndex : 0
    visible: wObj ? wObj.isVisible : true

    property VCWidget wObj: null
    property bool isSelected: false

    /* Output mute / solo controls. Widgets that send nothing (labels) turn them off */
    property bool muteSupported: true
    property bool showMuteChips: true
    property real minimumSize: UISettings.iconSizeMedium * 0.7
    property int handleSize: Math.max(10, Math.min(UISettings.iconSizeMedium * 0.45, Math.min(height / 2.5, width / 2.5)))

    Drag.source: wRoot
    Drag.keys: [ "vcwidget" ]
    Drag.active: dragMouseArea.drag.active

    onIsSelectedChanged:
    {
        if (wObj)
            wObj.isEditing = isSelected
    }

    function setCommonProperties(obj)
    {
        if (obj === null)
            return;

        wObj = obj
        if (wObj.isEditing)
        {
            isSelected = true
            virtualConsole.setWidgetSelection(wObj.id, wRoot, isSelected, true)
        }
    }

    function setBgImageMargins(m)
    {
        bgImage.anchors.margins = m
    }

    function restoreGeometryBindings()
    {
        x = Qt.binding(function() { return wObj ? wObj.geometry.x : 0 })
        y = Qt.binding(function() { return wObj ? wObj.geometry.y : 0 })
        width = Qt.binding(function() { return wObj ? wObj.geometry.width : 100 })
        height = Qt.binding(function() { return wObj ? wObj.geometry.height : 100 })
    }

    function updateGeometry(d)
    {
        d.target = null

        if (virtualConsole.snapping)
        {
            var snappingSize = virtualConsole.snappingSize
            x = Math.round(x / snappingSize) * snappingSize
            y = Math.round(y / snappingSize) * snappingSize
            width = Math.round(width / snappingSize) * snappingSize
            height = Math.round(height / snappingSize) * snappingSize
        }

        if (height < minimumSize)
            height = minimumSize
        if (width < minimumSize)
            width = minimumSize

        wObj.geometry = Qt.rect(x, y, width, height)

        restoreGeometryBindings()
    }

    Image
    {
        id: bgImage
        anchors.fill: parent
        source: wObj && wObj.backgroundImage !== "" ? "file:///" + wObj.backgroundImage : ""
        sourceSize: Qt.size(width, height)
        fillMode: Image.PreserveAspectFit
    }

    HoverHandler { id: widgetHover }

    // output mute / solo: hatch over a silenced widget, M / S buttons on hover (or always, when pinned)
    Item
    {
        id: muteLayer
        anchors.fill: parent
        z: 150
        visible: muteSupported && wObj && virtualConsole && !virtualConsole.editMode

        Rectangle
        {
            anchors.fill: parent
            visible: wObj && wObj.silenced
            color: "#A00C0E11"
            border.width: 2
            border.color: wObj && wObj.muted ? UISettings.cutColor : UISettings.lineColor
        }

        Canvas
        {
            anchors.fill: parent
            visible: wObj && wObj.silenced
            property color stripe: wObj && wObj.muted ? UISettings.cutColor : UISettings.fgMedium
            onStripeChanged: requestPaint()
            onWidthChanged: requestPaint()
            onHeightChanged: requestPaint()
            onVisibleChanged: if (visible) requestPaint()
            onPaint:
            {
                var ctx = getContext("2d")
                ctx.reset()
                ctx.globalAlpha = 0.28
                ctx.strokeStyle = stripe
                ctx.lineWidth = 2
                var step = 14
                ctx.beginPath()
                for (var i = -height; i < width; i += step)
                {
                    ctx.moveTo(i, height)
                    ctx.lineTo(i + height, 0)
                }
                ctx.stroke()
            }
        }

        VCMuteChips
        {
            anchors.top: parent.top
            anchors.right: parent.right
            anchors.margins: 3
            wObj: wRoot.wObj
            visible: showMuteChips && (widgetHover.hovered || (wObj && (wObj.muted || wObj.solo)) || UISettings.vcMuteControlsPinned)
        }
    }

    // resize area
    Rectangle
    {
        id: resizeLayer
        anchors.fill: parent
        color: "transparent"
        border.width: isSelected ? 2 : 1
        border.color: isSelected ? UISettings.highlight : UISettings.lineColor
        // this must be above the widget root but
        // underneath the widget children (if any)
        z: isSelected ? 99 : 1
        visible: virtualConsole && virtualConsole.editMode && wObj && wObj.allowResize

        // mouse area to select and move the widget
        MouseArea
        {
            id: dragMouseArea
            anchors.fill: parent
            drag.threshold: 10

            property bool dragRemapped: false
            // the item parent before and during a drag operation
            property Item dragOriginalParent: null
            property Item dragParent: null

            function finishDrag(drop)
            {
                if (dragRemapped == false)
                    return

                // A drag/drop sequence is always performed within a parent frame,
                // so the new geometry will be calculated by virtualConsole.moveWidget,
                // invoked by VCFrameItem DropArea
                if (drop)
                    wRoot.Drag.drop()

                // if no frame accepted the drop, put the item back where it was.
                // The widget geometry has not been changed during the drag
                if (wRoot.parent === dragParent)
                    wRoot.parent = dragOriginalParent

                // dragging assigned x and y, so bind them to the widget geometry again
                wRoot.restoreGeometryBindings()

                drag.target = null
                dragRemapped = false
                dragOriginalParent = null
                dragParent = null
            }

            onPressed: (mouse) =>
            {
                if (virtualConsole.editMode)
                {
                    isSelected = !isSelected
                    virtualConsole.enableFlicking(false)
                    virtualConsole.setWidgetSelection(wObj.id, wRoot, isSelected, mouse.modifiers & Qt.ControlModifier)
                }

                // a locked layout can be selected but not moved
                drag.target = virtualConsole.layoutLocked ? null : wRoot
                dragRemapped = false
            }

            onPositionChanged: (mouse) =>
            {
                if (drag.active && drag.target !== null && dragRemapped == false)
                {
                    // Move the item on top of the page contents while dragging, so it can be
                    // dropped into any frame. Use the Flickable contents, so that the item
                    // scrolls with the page. The widget geometry is left untouched until
                    // the item is dropped
                    var pageItem = virtualConsole.currentPageItem()
                    if (pageItem === null)
                        return
                    dragParent = pageItem.contentItem ? pageItem.contentItem : pageItem
                    dragOriginalParent = wRoot.parent
                    var remappedPos = wRoot.mapToItem(dragParent, 0, 0)
                    wRoot.parent = dragParent
                    wRoot.x = remappedPos.x
                    wRoot.y = remappedPos.y
                    dragRemapped = true
                    if (isSelected == false)
                    {
                        isSelected = true
                        virtualConsole.setWidgetSelection(wObj.id, wRoot, isSelected, mouse.modifiers & Qt.ControlModifier)
                    }
                }
            }

            onReleased: (mouse) =>
            {
                finishDrag(true)
                drag.target = null
                virtualConsole.enableFlicking(true)
            }

            onCanceled:
            {
                finishDrag(false)
                drag.target = null
                virtualConsole.enableFlicking(true)
            }
        }

        // size and position of the selected widget
        Rectangle
        {
            visible: isSelected && virtualConsole && virtualConsole.editMode
            x: 0
            y: parent.height + 3
            width: sizeTag.paintedWidth + 10
            height: sizeTag.paintedHeight + 4
            color: UISettings.highlight
            radius: 2
            z: 98

            Text
            {
                id: sizeTag
                anchors.centerIn: parent
                font.family: UISettings.robotoFontName
                font.pixelSize: Math.max(9, UISettings.textSizeDefault * 0.6)
                color: UISettings.onFillColor
                text: Math.round(wRoot.width) + " \u00D7 " + Math.round(wRoot.height) + "  @ " + Math.round(wRoot.x) + ", " + Math.round(wRoot.y)
            }
        }

        // top-left corner
        Rectangle
        {
            id: tlHandle
            color: UISettings.highlight
            border.width: 1
            border.color: UISettings.fgMain
            radius: 2
            width: handleSize
            height: width
            visible: isSelected && wObj && wObj.allowResize && !virtualConsole.layoutLocked

            MouseArea
            {
                anchors.fill: parent
                cursorShape: Qt.SizeFDiagCursor

                onPressed:
                {
                    drag.target = tlHandle
                    drag.threshold = 0
                }
                onPositionChanged:
                {
                    if (drag.target == null)
                        return;
                    drag.maximumX = wRoot.width - minimumSize
                    drag.maximumY = wRoot.height - minimumSize
                    wRoot.x += tlHandle.x
                    wRoot.width -= tlHandle.x
                    wRoot.height -= tlHandle.y
                    wRoot.y += tlHandle.y
                }
                onReleased: wRoot.updateGeometry(drag)
            }
        }
        // top-right corner
        Rectangle
        {
            id: trHandle
            color: UISettings.highlight
            border.width: 1
            border.color: UISettings.fgMain
            radius: 2
            width: handleSize
            height: width
            x: parent.width - handleSize
            visible: isSelected && wObj && wObj.allowResize && !virtualConsole.layoutLocked

            MouseArea
            {
                anchors.fill: parent
                cursorShape: Qt.SizeBDiagCursor

                onPressed:
                {
                    drag.target = trHandle
                    drag.threshold = 0
                }
                onPositionChanged:
                {
                    if (drag.target == null)
                        return;
                    drag.minimumX = minimumSize - handleSize
                    drag.maximumY = wRoot.height - minimumSize
                    wRoot.width = trHandle.x + trHandle.width
                    wRoot.height -= trHandle.y
                    wRoot.y += trHandle.y
                }
                onReleased: wRoot.updateGeometry(drag)
            }
        }
        // bottom-right corner
        Rectangle
        {
            id: brHandle
            color: UISettings.highlight
            border.width: 1
            border.color: UISettings.fgMain
            radius: 2
            width: handleSize
            height: width
            x: parent.width - handleSize
            y: parent.height - handleSize
            visible: isSelected && wObj && wObj.allowResize && !virtualConsole.layoutLocked

            MouseArea
            {
                anchors.fill: parent
                cursorShape: Qt.SizeFDiagCursor
                onPressed:
                {
                    drag.target = brHandle
                    drag.threshold = 0
                }
                onPositionChanged:
                {
                    if (drag.target == null)
                        return;
                    drag.minimumX = minimumSize - handleSize
                    drag.minimumY = minimumSize - handleSize
                    wRoot.width = brHandle.x + brHandle.width
                    wRoot.height = brHandle.y + brHandle.height
                }
                onReleased: wRoot.updateGeometry(drag)
            }
        }
        // bottom-left corner
        Rectangle
        {
            id: blHandle
            color: UISettings.highlight
            border.width: 1
            border.color: UISettings.fgMain
            radius: 2
            width: handleSize
            height: width
            y: parent.height - handleSize
            visible: isSelected && wObj && wObj.allowResize && !virtualConsole.layoutLocked

            MouseArea
            {
                anchors.fill: parent
                cursorShape: Qt.SizeBDiagCursor

                onPressed:
                {
                    drag.target = blHandle
                    drag.threshold = 0
                }
                onPositionChanged:
                {
                    if (drag.target == null)
                        return;
                    drag.minimumY = minimumSize - handleSize
                    drag.maximumX = wRoot.width - minimumSize
                    wRoot.height = blHandle.y + blHandle.height
                    wRoot.x += blHandle.x
                    wRoot.width -= blHandle.x
                }
                onReleased: wRoot.updateGeometry(drag)
            }
        }
    }
}
