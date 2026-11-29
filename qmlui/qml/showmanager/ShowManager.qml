/*
  Q Light Controller Plus
  ShowManager.qml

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

import "TimeUtils.js" as TimeUtils
import "."

Rectangle
{
    id: showMgrContainer
    anchors.fill: parent
    color: "transparent"

    property string contextName: "SHOWMGR"

    property int trackHeight: UISettings.mediumItemHeight
    property int trackWidth: UISettings.bigItemHeight * 1.6

    property real timeScale: showManager.timeScale
    property real tickSize: showManager.tickSize
    property int headerHeight: UISettings.iconSizeMedium
    property real xViewOffset: 0
    property real vScrollBarWidth: showContents.ScrollBar.vertical && showContents.ScrollBar.vertical.visible ?
                                   showContents.ScrollBar.vertical.width : 0

    property int showID: showManager.currentShowID
    property int selectedTrackIndex: -1

    onShowIDChanged: renderAndCenter()
    Component.onCompleted: renderAndCenter()

    Connections
    {
        target: showManager
        // page the timeline forward while the cursor line nears the right
        // edge of the currently visible area, so playback stays in view
        function onCurrentTimeChanged()
        {
            if (showManager.isPlaying)
                followCursor()
            else
                revealCursor()
        }
    }

    // keyboard shortcuts must not take keys away from a text field that is being edited
    readonly property bool typing: Window.activeFocusItem ? Window.activeFocusItem.hasOwnProperty("cursorPosition") : false
    readonly property bool shortcutsEnabled: visible && showManager.isEditing && !typing

    Shortcut
    {
        sequence: "Space"
        enabled: shortcutsEnabled
        onActivated: showManager.playShow()
    }

    Shortcut
    {
        // back to the beginning (playback restarts from there when playing)
        sequence: "Home"
        enabled: shortcutsEnabled
        onActivated: showManager.currentTime = 0
    }

    Shortcut
    {
        sequences: [ StandardKey.Delete ]
        enabled: shortcutsEnabled && showManager.selectedItemsCount > 0
        onActivated: askDeleteSelected()
    }

    Shortcut
    {
        sequences: [ StandardKey.Copy ]
        enabled: shortcutsEnabled && showManager.selectedItemsCount > 0
        onActivated: showManager.copyToClipboard()
    }

    Shortcut
    {
        sequences: [ StandardKey.Paste ]
        enabled: shortcutsEnabled && showManager.clipboardItemsCount > 0
        onActivated: pasteItems()
    }

    // time (in ms) of a horizontal position on the timeline, in either kind of timeline
    function posToTime(x)
    {
        if (showManager.timeDivision === Show.Time)
            return TimeUtils.posToMs(x, timeScale, tickSize)
        return TimeUtils.posToBeatMs(x, tickSize, ioManager.bpmNumber, showManager.beatsDivision)
    }

    // scrolls the timeline so that the cursor is visible, when it is not (stopped, rewound...)
    function revealCursor()
    {
        var pageWidth = timelineHeader.width
        if (pageWidth <= 0)
            return

        var cursorX = cursorPixelX()
        if (cursorX >= xViewOffset && cursorX <= xViewOffset + pageWidth)
            return

        var margin = pageWidth * 0.05
        var maxOffset = Math.max(0, timelineHeader.contentWidth - pageWidth)
        xViewOffset = Math.min(maxOffset, Math.max(0, cursorX - margin))
    }

    function askDeleteSelected()
    {
        var selNames = showManager.selectedItemNames()
        deleteItemsPopup.message = qsTr("Are you sure you want to remove the following items?\n" +
                                        "(Note that the original functions will not be deleted)") + "\n" + selNames
        deleteItemsPopup.open()
    }

    function pasteItems()
    {
        if (showManager.pasteFromClipboard() === false)
            pasteErrorPopup.open()
    }

    function centerView()
    {
        var xPos = TimeUtils.timeToSize(showManager.currentTime, timeScale, tickSize) - (timelineHeader.width / 2)
        if (xPos >= 0)
            xViewOffset = xPos
    }

    function cursorPixelX()
    {
        if (showManager.timeDivision === Show.Time)
            return TimeUtils.timeToSize(showManager.currentTime, timeScale, tickSize)
        else
            return TimeUtils.timeToBeatPosition(showManager.currentTime, tickSize, ioManager.bpmNumber, showManager.beatsDivision)
    }

    // jumps xViewOffset forward by a page when the cursor gets within a
    // small margin of the visible area's right edge. Left untouched
    // otherwise, so manual scrolling/flicking during playback isn't fought
    function followCursor()
    {
        var pageWidth = timelineHeader.width
        if (pageWidth <= 0)
            return

        var cursorX = cursorPixelX()
        var margin = pageWidth * 0.01
        var rightEdge = xViewOffset + pageWidth

        if (cursorX < rightEdge - margin)
            return

        var maxOffset = Math.max(0, timelineHeader.contentWidth - pageWidth)
        xViewOffset = Math.min(maxOffset, Math.max(0, cursorX - margin))
    }

    function renderAndCenter()
    {
        //console.log("Show Manager tick size: " + tickSize + "pixel")
        showManager.renderView(itemsArea.contentItem)
        centerView()
    }

    Rectangle
    {
        id: topBar
        width: showMgrContainer.width - rightPanel.width
        height: UISettings.iconSizeDefault
        z: 5
        color: UISettings.bgStrong

        Rectangle
        {
            anchors.bottom: parent.bottom
            width: parent.width
            height: 1
            color: UISettings.lineColor
        }

        RowLayout
        {
            id: topBarRowLayout
            anchors.fill: parent
            y: 1

            spacing: 4

            RobotoText { label: qsTr("Name"); labelColor: UISettings.fgLight; leftMargin: 8; rightMargin: 4 }

            CustomTextEdit
            {
                width: showMgrContainer.width / 5
                height: parent.height - 10
                text: showManager.showName
                enabled: showManager.isEditing

                onTextEdited: showManager.showName = text
            }

            IconButton
            {
                id: colPickButton
                z: 2
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_palette
                checkable: true
                enabled: showManager.isEditing
                tooltip: qsTr("Show items color")
                onCheckedChanged: colTool.visible = !colTool.visible

                ColorTool
                {
                    id: colTool
                    parent: mainView
                    x: colPickButton.x
                    y: UISettings.bigItemHeight //colPickButton.y + colPickButton.height
                    z: 15
                    visible: false

                    onToolColorChanged:
                        function(r, g, b, w, a, uv)
                        {
                            showManager.itemsColor = Qt.rgba(r, g, b, 1.0)
                        }
                    onClose: colPickButton.toggle()
                }
            }

            IconButton
            {
                id: lockItem
                z: 2
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_lock
                counter: showManager.selectedItemsCount

                function checkLockStatus()
                {
                    if (showManager.selectedItemsLocked())
                    {
                        faSource = FontAwesome.fa_lock_open
                        tooltip = qsTr("Unlock the selected items")
                    }
                    else
                    {
                        faSource = FontAwesome.fa_lock
                        tooltip = qsTr("Lock the selected items")
                    }
                }

                onCounterChanged:
                {
                    checkLockStatus()
                }

                onClicked:
                {
                    var lock = showManager.selectedItemsLocked()
                    if (lock === true)
                        showManager.setSelectedItemsLock(false)
                    else
                        showManager.setSelectedItemsLock(true)
                    checkLockStatus()
                }
            }

            IconButton
            {
                id: gridButton
                z: 2
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_border_all
                tooltip: qsTr("Snap to grid")
                checkable: true
                checked: showManager.gridEnabled
                onToggled: showManager.gridEnabled = checked
            }

            IconButton
            {
                id: stretchBtn
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_arrows_left_right_to_line
                faColor: checked ? UISettings.onFillColor : UISettings.fgMain
                tooltip: qsTr("Stretch the original function")
                checkable: true
                checked: showManager.stretchFunctions
                onToggled: showManager.stretchFunctions = checked
            }

            IconButton
            {
                id: removeItem
                z: 2
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_minus
                faColor: UISettings.cutColor
                tooltip: qsTr("Remove the selected items")
                counter: showManager.selectedItemsCount
                onClicked: askDeleteSelected()

                CustomPopupDialog
                {
                    id: deleteItemsPopup
                    title: qsTr("Delete show items")
                    onAccepted: showManager.deleteShowItems(showManager.selectedItemRefs())
                }
            }

            IconButton
            {
                id: copyBtn
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_copy
                faColor: UISettings.fgMain
                tooltip: qsTr("Copy the selected items in the clipboard")
                counter: showManager.selectedItemsCount
                onClicked: showManager.copyToClipboard()
            }

            IconButton
            {
                id: pasteBtn
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_paste
                faColor: UISettings.fgMain
                tooltip: qsTr("Paste items in the clipboard at cursor position")
                counter: showManager.clipboardItemsCount
                onClicked: pasteItems()

                CustomPopupDialog
                {
                    id: pasteErrorPopup
                    title: qsTr("Paste error")
                    standardButtons: Dialog.Ok
                    message: qsTr("It is not possible to paste the items on the selected track at the current cursor position")
                }
            }

            // filler
            Rectangle
            {
                Layout.fillWidth: true
            }

            RobotoText
            {
                id: timeBox
                radius: UISettings.controlRadius
                color: UISettings.bgControl
                border.color: UISettings.lineColor
                border.width: 1
                fontBold: true
                textVAlign: Text.AlignVCenter
                leftMargin: UISettings.textSizeDefault
                rightMargin: UISettings.textSizeDefault
                property int currentTime: showManager.currentTime
                property int totalTime: showManager.showDuration

                // the box follows the width of its text: a layout does not follow a width that changes by itself
                Layout.preferredWidth: leftMargin + timeMetrics.advanceWidth + rightMargin + 2

                TextMetrics
                {
                    id: timeMetrics
                    font.family: UISettings.robotoFontName
                    font.pixelSize: timeBox.fontSize
                    font.bold: true
                    text: timeBox.label
                }

                label: "00:00:00.00"

                function refreshLabel()
                {
                    label = TimeUtils.msToStringWithPrecision(currentTime, showManager.isPlaying ? 1 : 2) +
                            "  /  " + TimeUtils.msToStringWithPrecision(totalTime, 1)
                }

                onCurrentTimeChanged: refreshLabel()
                onTotalTimeChanged: refreshLabel()
                Component.onCompleted: refreshLabel()
            }

            IconButton
            {
                id: playbackBtn
                width: parent.height - 6
                height: width
                faSource: (showManager.isPlaying && !showManager.isPaused) ? FontAwesome.fa_pause : FontAwesome.fa_play
                faColor: (showManager.isPlaying || showManager.isPaused) ? UISettings.onFillColor : UISettings.fgMain
                bgColor: showManager.isPaused ? UISettings.soloColor :
                         (showManager.isPlaying ? UISettings.liveColor : UISettings.bgControl)
                tooltip: (showManager.isPlaying && !showManager.isPaused) ? qsTr("Pause (Space)") : qsTr("Play or resume (Space)")
                checkable: false
                enabled: showManager.isEditing
                onClicked: showManager.playShow()
            }
            IconButton
            {
                id: stopBtn
                width: parent.height - 6
                height: width
                faSource: FontAwesome.fa_stop
                faColor: showManager.isPlaying ? UISettings.onFillColor : UISettings.fgMain
                bgColor: showManager.isPlaying ? UISettings.cutColor : UISettings.bgControl
                tooltip: qsTr("Stop or rewind (Home goes back to the start)")
                checkable: false
                enabled: showManager.isEditing
                onClicked: showManager.stopShow()
            }

            // filler
            Rectangle
            {
                Layout.fillWidth: true
            }

            RobotoText
            {
                label: qsTr("Markers")
                labelColor: UISettings.fgLight
                leftMargin: 4
                rightMargin: 4
            }

            CustomComboBox
            {
                id: timeDivisionCombo
                model: [
                    { mLabel: qsTr("Time"), mValue: Show.Time },
                    { mLabel: qsTr("BPM 4/4"), mValue: Show.BPM_4_4 },
                    { mLabel: qsTr("BPM 3/4"), mValue: Show.BPM_3_4 },
                    { mLabel: qsTr("BPM 2/4"), mValue: Show.BPM_2_4 }
                ]
                enabled: showManager.isEditing
                currValue: showManager.timeDivision
                onValueChanged:
                {
                    if (currValue !== Show.Time &&
                            showManager.timeDivision === Show.Time &&
                            showManager.hasBeatBasedItems())
                    {
                        beatAlignWarningPopup.pendingDivision = currValue
                        beatAlignWarningPopup.open()
                    }
                    else
                    {
                        showManager.timeDivision = currValue
                    }
                }

                CustomPopupDialog
                {
                    id: beatAlignWarningPopup
                    title: qsTr("Switch to BPM markers")
                    message: qsTr("Warning: all beat-based functions will be aligned to the nearest beat")
                    standardButtons: Dialog.Ok | Dialog.Cancel

                    property var pendingDivision: Show.Time

                    // the OK/Cancel buttons only emit clicked(role) (see
                    // CustomPopupDialog's footer), while accepted()/rejected()
                    // only fire when confirming with the Enter key, so both
                    // paths must be handled to cover mouse and keyboard
                    onClicked: (role) =>
                    {
                        if (role === Dialog.Ok)
                            showManager.timeDivision = pendingDivision
                        else
                            timeDivisionCombo.currValue = showManager.timeDivision
                        close()
                    }
                    onAccepted: showManager.timeDivision = pendingDivision
                    onRejected: timeDivisionCombo.currValue = showManager.timeDivision
                }
            }

            ZoomItem
            {
                id: zoomItem
                implicitWidth: UISettings.mediumItemHeight * 1.3
                implicitHeight: parent.height - 2
                fontColor: UISettings.fgMain

                onZoomOutClicked:
                {
                    if (showManager.timeScale >= 1.0)
                        showManager.timeScale += 1.0
                    else
                        showManager.timeScale += 0.1
                    centerView()
                }

                onZoomInClicked:
                {
                    if (showManager.timeScale > 1.0)
                        showManager.timeScale -= 1.0
                    else
                        showManager.timeScale -= 0.1
                    centerView()
                }
            }
        }
    } // top bar

    RightPanel
    {
        id: rightPanel
        x: parent.width - width
        z: 5
        height: parent.height - (bottomPanel.visible ? bottomPanel.height : 0)
        inShowManager: true
    }

    BottomPanel
    {
        id: bottomPanel
        objectName: "bottomPanelItem"
        y: parent.height - height
        z: 8
        visible: false
    }

    // top left area to perform time scaling
    Rectangle
    {
        y: topBar.height
        z: 5
        width: trackWidth + verticalDivider.width
        height: showMgrContainer.headerHeight
        color: UISettings.bgStrong

        RowLayout
        {
            anchors.fill: parent

            IconButton
            {
                visible: selectedTrackIndex > 0 ? true : false
                height: parent.height - 2
                width: height
                faSource: FontAwesome.fa_angle_up
                faColor: UISettings.fgMain
                tooltip: qsTr("Move the selected track up")
                onClicked:
                {
                    showManager.moveTrack(selectedTrackIndex, -1)
                    selectedTrackIndex--
                    renderAndCenter()
                }
            }

            IconButton
            {
                visible: selectedTrackIndex < tracksBox.count - 1 ? true : false
                height: parent.height - 2
                width: height
                faSource: FontAwesome.fa_angle_down
                faColor: UISettings.fgMain
                tooltip: qsTr("Move the selected track down")
                onClicked:
                {
                    showManager.moveTrack(selectedTrackIndex, 1)
                    selectedTrackIndex++
                    renderAndCenter()
                }
            }

            // layout filler
            Rectangle
            {
                Layout.fillWidth: true
                color: "transparent"
            }

            Rectangle
            {
                width: verticalDivider.width
                height: parent.height
                color: UISettings.lineColor
            }
        }
    }

    // the timeline header can be flicked horizontally but not vertically
    // so this is kept outside the main vertical flickable
    Flickable
    {
        id: timelineHeader
        x: trackWidth + verticalDivider.width
        y: topBar.height
        z: 4
        height: showMgrContainer.headerHeight
        // the right panel and the tracks column can together be wider than the
        // Show Manager itself (a narrow window, a different screen density or a
        // smaller UI scaling factor), which would make this width negative and
        // hand HeaderAndCursor a zero or negative visibleWidth to divide by
        // The vertical scrollbar of showContents, when displayed, covers the
        // right edge of the timeline, so it must not count as visible area
        width: Math.max(0, showMgrContainer.width - trackWidth - verticalDivider.width - rightPanel.width - vScrollBarWidth)

        boundsBehavior: Flickable.StopAtBounds
        flickableDirection: Flickable.HorizontalFlick

        contentWidth: hdrItem.width //> width ? hdrItem.width : width
        contentX: xViewOffset

        onContentXChanged: xViewOffset = contentX

        HeaderAndCursor
        {
            id: hdrItem
            z: 2
            height: parent.height
            visibleWidth: timelineHeader.width
            visibleX: xViewOffset
            headerHeight: showMgrContainer.headerHeight
            cursorHeight: showMgrContainer.height - topBar.height - (bottomPanel.visible ? bottomPanel.height : 0)
            duration: showManager.showDuration

            onClicked: (mouseX, mouseY) =>
            {
                showManager.currentTime = posToTime(mouseX)
                showManager.resetItemsSelection()
            }
        }
    }

    // the main flickable area containing the tracks list and the Show items
    // this can be flicked only vertically
    Flickable
    {
        id: showContents
        y: topBar.height + headerHeight
        z: 3 // below timelineHeader
        width: parent.width - rightPanel.width
        height: showMgrContainer.height - topBar.height - headerHeight - (bottomPanel.visible ? bottomPanel.height : 0)
        clip: true

        boundsBehavior: Flickable.StopAtBounds
        flickableDirection: Flickable.VerticalFlick
        ScrollBar.vertical: CustomScrollBar { }

        contentHeight: totalTracksHeight > height ? totalTracksHeight : height
        //contentWidth: timelineHeader.contentWidth

        property real totalTracksHeight: (tracksBox.count + 2) * trackHeight

        Rectangle
        {
            width: trackWidth
            height: parent.height
            color: UISettings.bgMedium
            z: 2

            Column
            {
                width: trackWidth

                Repeater
                {
                    id: tracksBox
                    width: parent.width
                    model: showManager.tracks

                    delegate:
                        TrackDelegate
                        {
                            width: tracksBox.width
                            height: trackHeight
                            trackRef: modelData
                            isSelected: showMgrContainer.selectedTrackIndex === index ? true : false

                            onTrackSelected: showMgrContainer.selectedTrackIndex = index
                        }
                }
            }
        }

        // tracks/timeline vertical divider
        Rectangle
        {
            id: verticalDivider
            x: tracksBox.width
            z: 2
            width: 1
            height: parent.height
            color: UISettings.bgLighter
        }

        // the Show items area. This can be flicked horizontally,
        // together with the timelineHeader flickable
        Flickable
        {
            id: itemsArea
            objectName: "showItemsArea"
            x: verticalDivider.x + verticalDivider.width
            z: 1
            width: showMgrContainer.width - trackWidth
            height: parent.height
            clip: true

            boundsBehavior: Flickable.StopAtBounds
            contentHeight: showContents.contentHeight
            contentWidth: timelineHeader.contentWidth
            contentX: xViewOffset
            ScrollBar.horizontal: horScrollBar

            onContentXChanged: xViewOffset = contentX

            // CTRL + mouse wheel zooms the timeline in/out,
            // keeping the time under the mouse pointer in place
            WheelHandler
            {
                acceptedModifiers: Qt.ControlModifier
                target: null
                onWheel: (event) =>
                {
                    var isTime = showManager.timeDivision === Show.Time
                    var mouseX = point.position.x
                    var viewX = mouseX - xViewOffset
                    var mouseTime = isTime ? TimeUtils.posToMs(mouseX, timeScale, tickSize)
                                           : TimeUtils.posToBeatMs(mouseX, tickSize, ioManager.bpmNumber, showManager.beatsDivision)

                    if (event.angleDelta.y > 0)
                        zoomItem.zoomInClicked()
                    else if (event.angleDelta.y < 0)
                        zoomItem.zoomOutClicked()

                    var newX = isTime ? TimeUtils.timeToSize(mouseTime, timeScale, tickSize)
                                      : TimeUtils.timeToBeatPosition(mouseTime, tickSize, ioManager.bpmNumber, showManager.beatsDivision)
                    xViewOffset = Math.max(0, newX - viewX)
                }
            }

            MouseArea
            {
                anchors.fill: parent
                onClicked: (mouse) =>
                {
                    showManager.currentTime = posToTime(mouse.x)
                    showManager.resetItemsSelection()
                }
            }

            // track divider horizontal lines
            Repeater
            {
                model: tracksBox.count
                delegate:
                    Rectangle
                    {
                        height: 1
                        width: timelineHeader.contentWidth
                        y: (index * trackHeight) + trackHeight - 1
                        color: UISettings.lineColor
                    }
            }

            /** Vertical grid dividers, drawn with the same chunk strategy
              * and the same marker calculations of the timeline header:
              * the Canvas is 3 times the visible area and gets shifted
              * and repainted while flicking horizontally */
            Canvas
            {
                id: gridCanvas
                visible: showManager.gridEnabled
                z: 0
                x: -itemsArea.width
                y: 0
                width: itemsArea.width * 3
                height: itemsArea.contentHeight
                antialiasing: true
                contextType: "2d"

                property real tickSize: showManager.tickSize
                property int beatsDivision: showManager.beatsDivision

                function updatePosition()
                {
                    if (itemsArea.width <= 0)
                        return

                    var chunk = parseInt(xViewOffset / itemsArea.width) * itemsArea.width
                    gridCanvas.x = chunk - itemsArea.width
                    gridCanvas.requestPaint()
                }

                onTickSizeChanged: requestPaint()
                onBeatsDivisionChanged: requestPaint()
                onHeightChanged: requestPaint()
                onVisibleChanged: if (visible) updatePosition()

                Connections
                {
                    target: showMgrContainer

                    function onXViewOffsetChanged()
                    {
                        if (itemsArea.width <= 0)
                            return

                        if (xViewOffset < gridCanvas.x + itemsArea.width ||
                            xViewOffset > gridCanvas.x + (itemsArea.width * 2))
                            gridCanvas.updatePosition()
                    }
                }

                onPaint:
                {
                    var subDividers = showManager.beatsDivision

                    context.globalAlpha = 1.0
                    context.lineWidth = 1
                    context.strokeStyle = UISettings.bgLight
                    context.clearRect(0, 0, width, height)

                    if (tickSize <= 0)
                        return

                    var divNum = width / tickSize
                    var absPos = parseInt((x + width) / tickSize) * tickSize
                    var xPos = absPos - x

                    context.beginPath()

                    // paint dividers from the end to the beginning
                    for (var i = 0; i < divNum; i++)
                    {
                        // don't even bother to paint if we're outside the timeline
                        if (absPos >= 0)
                        {
                            if (subDividers > 1)
                            {
                                var subX = xPos - (tickSize / subDividers)
                                for (var sd = 0; sd < subDividers - 1; sd++)
                                {
                                    context.moveTo(subX, 0)
                                    context.lineTo(subX, height)
                                    subX -= (tickSize / subDividers)
                                }
                            }

                            context.moveTo(xPos, 0)
                            context.lineTo(xPos, height)
                        }
                        absPos -= tickSize
                        xPos -= tickSize
                    }
                    context.closePath()
                    context.stroke()
                }
            }

            /* Snap-to-item guide line */
            Rectangle
            {
                id: snapGuide
                x: showManager.snapGuideX
                y: 0
                z: 10
                width: 1
                height: parent.height
                color: UISettings.liveColor
                visible: showManager.snapGuideX >= 0
            }

            DropArea
            {
                id: newFuncDrop
                x: xViewOffset
                width: showMgrContainer.width - trackWidth
                height: tracksBox.count * trackHeight
                z: 2

                keys: [ "function" ]
                onDropped:
                {
                    console.log("Function items dropped here. x: " + drag.x + " y: " + drag.y)

                    /* Check if the dragging was started from a Function Manager */
                    if (drag.source.hasOwnProperty("fromFunctionManager"))
                    {
                        var trackIdx = (itemsArea.contentY + drag.y) / trackHeight
                        var fTime
                        if (showManager.timeDivision === Show.Time)
                            fTime = TimeUtils.posToMs(itemsArea.contentX + drag.x, timeScale, tickSize)
                        else
                            fTime = TimeUtils.posToBeat(itemsArea.contentX + drag.x, tickSize, showManager.beatsDivision)
                        console.log("Drop on time1: " + fTime)
                        showManager.addItems(itemsArea.contentItem, trackIdx, fTime, drag.source.itemsList)
                    }
/*
                    if (drag.source.funcID !== showID)
                    {
                        showManager.addItem(itemsArea.contentItem, trackIdx, fTime, drag.source.funcID)
                    }
                    else
                    {
                        var args = []
                        actionManager.requestActionPopup(ActionManager.None,
                                                         qsTr("Cannot drag a Show into itself!"),
                                                         ActionManager.OK, args)
                    }
*/
                }
            }

            Rectangle
            {
                id: newTrackBox
                x: xViewOffset
                y: tracksBox.count * trackHeight
                height: trackHeight
                width: itemsArea.width
                color: "transparent"
                radius: UISettings.controlRadius

                RobotoText
                {
                    id: ntText
                    visible: false
                    anchors.centerIn: parent
                    label: qsTr("Create a new track")
                }

                DropArea
                {
                    id: funcNewTrackDrop
                    anchors.fill: parent

                    keys: [ "function" ]

                    states: [
                        State
                        {
                            when: funcNewTrackDrop.containsDrag
                            PropertyChanges
                            {
                                target: newTrackBox
                                color: Qt.rgba(UISettings.liveColor.r, UISettings.liveColor.g, UISettings.liveColor.b, 0.25)
                            }
                            PropertyChanges
                            {
                                target: ntText
                                visible: true
                            }
                        }
                    ]

                    onDropped:
                    {
                        console.log("Function item dropped here. x: " + drag.x + " y: " + drag.y)

                        /* Check if the dragging was started from a Function Manager */
                        if (drag.source.hasOwnProperty("fromFunctionManager"))
                        {
                            var fTime

                            if (showManager.timeDivision === Show.Time)
                                fTime = TimeUtils.posToMs(xViewOffset + drag.x, timeScale, tickSize)
                            else
                                fTime = TimeUtils.posToBeat(xViewOffset + drag.x, tickSize, showManager.beatsDivision)

                            console.log("Drop on time2: " + fTime)
                            showManager.addItems(itemsArea.contentItem, -1, fTime, drag.source.itemsList)
                        }
                    }
                }
            }
        } // Flickable (horizontal)
    } // Flickable (vertical)

    Rectangle
    {
        anchors.centerIn: parent
        width: parent.width / 3
        height: UISettings.bigItemHeight
        visible: !showManager.isEditing
        radius: UISettings.controlRadius * 2
        color: UISettings.bgControl
        border.width: 1
        border.color: UISettings.lineColor

        RobotoText
        {
            anchors.fill: parent
            label: qsTr("Create/Edit a Show function or\ndrag a function on the timeline")
            wrapText: true
            textHAlign: Text.AlignHCenter
            textVAlign: Text.AlignVCenter
            labelColor: UISettings.fgLight
        }
    }

    CustomScrollBar
    {
        id: horScrollBar
        x: timelineHeader.x
        y: showMgrContainer.height - height - (bottomPanel.visible ? bottomPanel.height : 0)
        z: 5
        width: timelineHeader.width
        orientation: Qt.Horizontal
    }
}
