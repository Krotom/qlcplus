/*
  Q Light Controller Plus
  VCXYPadProperties.qml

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
    id: propsRoot
    color: "transparent"
    height: xyPadPropsColumn.height

    property VCXYPad widgetRef: null

    property int gridItemsHeight: UISettings.listItemHeight

    ModelSelector
    {
        id: fxSelector
    }

    Connections
    {
        target: widgetRef

        /* Switching units rebuilds the fixture list from scratch, so the
           previous selection no longer refers to anything */
        function onDisplayModeChanged()
        {
            if (widgetRef)
                fxSelector.resetSelection(widgetRef.fixtureList)
        }
    }

    CustomPopupDialog
    {
        id: trimPopup
        width: mainView.width / 3
        title: qsTr("Aim trim")

        function loadTrim()
        {
            var info = widgetRef.headsTrimInfo(fxSelector.itemsList())
            if (info.panTrim === undefined)
                return false

            panTrimSpin.setValue(Math.round(info.panTrim * 10))
            tiltTrimSpin.setValue(Math.round(info.tiltTrim * 10))
            mixedText.visible = info.mixed
            return true
        }

        onAccepted: widgetRef.setHeadsTrim(fxSelector.itemsList(), panTrimSpin.realValue, tiltTrimSpin.realValue)

        contentItem:
            GridLayout
            {
                width: parent.width
                columns: 2
                columnSpacing: 5
                rowSpacing: 6

                RobotoText { label: qsTr("Pan trim") }
                CustomDoubleSpinBox
                {
                    id: panTrimSpin
                    Layout.fillWidth: true
                    realFrom: -90
                    realTo: 90
                    realStep: 0.5
                    decimals: 1
                }

                RobotoText { label: qsTr("Tilt trim") }
                CustomDoubleSpinBox
                {
                    id: tiltTrimSpin
                    Layout.fillWidth: true
                    realFrom: -90
                    realTo: 90
                    realStep: 0.5
                    decimals: 1
                }

                RobotoText
                {
                    id: mixedText
                    visible: false
                    Layout.columnSpan: 2
                    Layout.fillWidth: true
                    wrapText: true
                    height: UISettings.iconSizeDefault
                    labelColor: UISettings.soloColor
                    label: qsTr("The selected heads have different trims: OK sets them all to these values.")
                }

                RobotoText
                {
                    Layout.columnSpan: 2
                    Layout.fillWidth: true
                    wrapText: true
                    height: UISettings.iconSizeDefault * 2
                    fontSize: UISettings.textSizeDefault * 0.85
                    labelColor: UISettings.fgMedium
                    label: qsTr("A fixed correction, in degrees of travel, added to the Pan and Tilt of the selected heads when aiming at the stage floor. Use \"Aim at middle\", then trim each beam onto a marker placed there.")
                }
            }
    }

    CustomPopupDialog
    {
        id: rangePopup
        width: mainView.width / 3
        title: qsTr("Set Pan/Tilt range")

        property string units: "%"

        function loadRange()
        {
            var info = widgetRef.headsRangeInfo(fxSelector.itemsList())
            if (info.units === undefined)
                return false

            units = info.units
            xMinSpin.to = info.xMaxValue
            xMaxSpin.to = info.xMaxValue
            yMinSpin.to = info.yMaxValue
            yMaxSpin.to = info.yMaxValue
            xMinSpin.value = info.xMin
            xMaxSpin.value = info.xMax
            xReverseCheck.checked = info.xReverse
            yMinSpin.value = info.yMin
            yMaxSpin.value = info.yMax
            yReverseCheck.checked = info.yReverse
            return true
        }

        onAccepted:
        {
            widgetRef.setHeadsRange(fxSelector.itemsList(),
                                    xMinSpin.value, xMaxSpin.value, xReverseCheck.checked,
                                    yMinSpin.value, yMaxSpin.value, yReverseCheck.checked)
        }

        contentItem:
            GridLayout
            {
                width: parent.width
                columns: 4
                columnSpacing: 5
                rowSpacing: 4

                // header row
                RobotoText { label: qsTr("Axis") }
                RobotoText { label: qsTr("Minimum"); Layout.fillWidth: true }
                RobotoText { label: qsTr("Maximum"); Layout.fillWidth: true }
                RobotoText { label: qsTr("Reverse") }

                // Pan row
                RobotoText { label: qsTr("Pan") }

                CustomSpinBox
                {
                    id: xMinSpin
                    Layout.fillWidth: true
                    from: 0
                    suffix: rangePopup.units
                    onValueModified: if (value >= xMaxSpin.value) xMaxSpin.value = value + 1
                }

                CustomSpinBox
                {
                    id: xMaxSpin
                    Layout.fillWidth: true
                    from: 0
                    suffix: rangePopup.units
                    onValueModified: if (value <= xMinSpin.value) xMinSpin.value = value - 1
                }

                CustomCheckBox
                {
                    id: xReverseCheck
                    implicitWidth: UISettings.iconSizeMedium
                    implicitHeight: implicitWidth
                }

                // Tilt row
                RobotoText { label: qsTr("Tilt") }

                CustomSpinBox
                {
                    id: yMinSpin
                    Layout.fillWidth: true
                    from: 0
                    suffix: rangePopup.units
                    onValueModified: if (value >= yMaxSpin.value) yMaxSpin.value = value + 1
                }

                CustomSpinBox
                {
                    id: yMaxSpin
                    Layout.fillWidth: true
                    from: 0
                    suffix: rangePopup.units
                    onValueModified: if (value <= yMinSpin.value) yMinSpin.value = value - 1
                }

                CustomCheckBox
                {
                    id: yReverseCheck
                    implicitWidth: UISettings.iconSizeMedium
                    implicitHeight: implicitWidth
                }
            }
    }

    Column
    {
        id: xyPadPropsColumn
        width: parent.width
        spacing: 5

        SectionBox
        {
            sectionLabel: qsTr("Display Properties")

            sectionContents:
              GridLayout
              {
                width: parent.width
                columns: 2
                columnSpacing: 5
                rowSpacing: 4

                // row 1
                RobotoText
                {
                    height: gridItemsHeight
                    Layout.fillWidth: true
                    labelColor: UISettings.fgLight
                    label: qsTr("Inverted Y-Axis")
                }

                CustomCheckBox
                {
                    implicitWidth: UISettings.iconSizeMedium
                    implicitHeight: implicitWidth
                    checked: widgetRef ? widgetRef.invertedAppearance : false
                    onClicked: if (widgetRef) widgetRef.invertedAppearance = checked
                }

                // row 2
                RobotoText
                {
                    height: gridItemsHeight
                    Layout.fillWidth: true
                    labelColor: UISettings.fgLight
                    label: qsTr("Floor control")
                }

                CustomCheckBox
                {
                    implicitWidth: UISettings.iconSizeMedium
                    implicitHeight: implicitWidth
                    checked: widgetRef ? widgetRef.floorControl : false
                    tooltip: qsTr("Point the fixtures at a position on the stage floor")
                    onClicked: if (widgetRef) widgetRef.floorControl = checked
                }
              } // GridLayout
        } // SectionBox

        SectionBox
        {
            visible: widgetRef ? widgetRef.floorControl : false
            sectionLabel: qsTr("Floor aiming")

            sectionContents:
              GridLayout
              {
                width: parent.width
                columns: 2
                columnSpacing: 5
                rowSpacing: 4

                RobotoText
                {
                    height: gridItemsHeight
                    Layout.fillWidth: true
                    labelColor: UISettings.fgLight
                    label: qsTr("Allow tipping over the vertical")
                }

                CustomCheckBox
                {
                    implicitWidth: UISettings.iconSizeMedium
                    implicitHeight: implicitWidth
                    checked: widgetRef ? widgetRef.floorAllowTip : true
                    tooltip: qsTr("A head may tip over the vertical instead of spinning its Pan by half a turn. Turn it off for gobo shows: a tipped head projects the image upside down")
                    onClicked: if (widgetRef) widgetRef.floorAllowTip = checked
                }

                RobotoText
                {
                    height: gridItemsHeight
                    Layout.fillWidth: true
                    labelColor: UISettings.fgLight
                    label: qsTr("Max head speed")
                }

                CustomSpinBox
                {
                    Layout.fillWidth: true
                    from: 0
                    to: 1080
                    stepSize: 10
                    suffix: " °/s"
                    value: widgetRef ? Math.round(widgetRef.floorMaxSpeed) : 0
                    onValueModified: if (widgetRef) widgetRef.floorMaxSpeed = value
                }

                RobotoText
                {
                    height: gridItemsHeight
                    Layout.fillWidth: true
                    labelColor: UISettings.fgLight
                    label: qsTr("Calibration")
                }

                GenericButton
                {
                    Layout.fillWidth: true
                    height: UISettings.listItemHeight
                    label: qsTr("Aim at middle")
                    onClicked: if (widgetRef) widgetRef.calibrate()
                }
              } // GridLayout
        } // SectionBox

        SectionBox
        {
            visible: widgetRef ? widgetRef.floorControl : false
            sectionLabel: qsTr("Keep-out zones")

            sectionContents:
              ColumnLayout
              {
                width: parent.width
                spacing: 4

                RobotoText
                {
                    Layout.fillWidth: true
                    wrapText: true
                    height: UISettings.iconSizeDefault * 1.4
                    fontSize: UISettings.textSizeDefault * 0.85
                    labelColor: UISettings.fgMedium
                    label: qsTr("Rectangles on the stage floor, in metres (X from-to, Z from-to). The aiming point cannot enter them: it is moved to the nearest free spot.")
                }

                Repeater
                {
                    // a count, not the list: the rows must stay alive while a value is being typed into them
                    model: widgetRef ? widgetRef.floorZones.length : 0

                    delegate:
                        ColumnLayout
                        {
                            Layout.fillWidth: true
                            spacing: 2

                            property int zoneIndex: index

                            RowLayout
                            {
                                Layout.fillWidth: true
                                spacing: 4

                                RobotoText
                                {
                                    Layout.fillWidth: true
                                    labelColor: UISettings.fgLight
                                    label: qsTr("Zone %1").arg(zoneIndex + 1)
                                }

                                IconButton
                                {
                                    width: UISettings.iconSizeMedium
                                    height: width
                                    faSource: FontAwesome.fa_minus
                                    faColor: "crimson"
                                    tooltip: qsTr("Remove this zone")
                                    onClicked: if (widgetRef) widgetRef.removeFloorZone(zoneIndex)
                                }
                            }

                            // two columns: X from / X to, then Z from / Z to, each with room for its number
                            GridLayout
                            {
                                Layout.fillWidth: true
                                columns: 2
                                columnSpacing: 6
                                rowSpacing: 2
                                uniformCellWidths: true

                                Repeater
                                {
                                    model: [
                                        { key: "x0", tip: qsTr("X from") }, { key: "x1", tip: qsTr("X to") },
                                        { key: "z0", tip: qsTr("Z from") }, { key: "z1", tip: qsTr("Z to") }
                                    ]

                                    delegate:
                                        RowLayout
                                        {
                                            Layout.fillWidth: true
                                            Layout.preferredWidth: 1
                                            spacing: 4

                                            RobotoText
                                            {
                                                Layout.preferredWidth: UISettings.iconSizeDefault * 1.15
                                                fontSize: UISettings.textSizeDefault * 0.85
                                                labelColor: UISettings.fgMedium
                                                label: modelData.tip
                                            }

                                            CustomDoubleSpinBox
                                            {
                                                id: zoneField
                                                Layout.fillWidth: true
                                                Layout.preferredWidth: 1
                                Layout.minimumWidth: 60
                                                realFrom: 0
                                                realTo: 200
                                                realStep: 0.1
                                                decimals: 1
                                                suffix: " m"

                                                // metres typed with a dot or a comma, whatever the language of the system
                                                // (the locale of a spin box takes the dot for a thousands separator)
                                                validator: RegularExpressionValidator { regularExpression: /^\s*[0-9]*[.,]?[0-9]*\s*(m)?\s*$/ }
                                                valueFromText: function(text, locale)
                                                {
                                                    var v = parseFloat(text.replace(suffix, "").replace(",", "."))
                                                    return (isNaN(v) ? realValue : v) * Math.pow(10, decimals)
                                                }

                                                // the zone this field belongs to; it follows the pad whenever a zone changes
                                                property var zoneRow: widgetRef && zoneIndex < widgetRef.floorZones.length ? widgetRef.floorZones[zoneIndex] : null
                                                property string key: modelData.key

                                                function showZone()
                                                {
                                                    realValue = zoneRow && key in zoneRow ? zoneRow[key] : 0
                                                }

                                                onZoneRowChanged: showZone()
                                                Component.onCompleted: showZone()

                                                onValueModified:
                                                {
                                                    if (!widgetRef || !zoneRow)
                                                        return

                                                    var vals = { x0: zoneRow.x0, z0: zoneRow.z0, x1: zoneRow.x1, z1: zoneRow.z1 }
                                                    var edited = value / Math.pow(10, decimals)
                                                    var axis = key.charAt(0)        // x or z
                                                    var lo = axis + "0", hi = axis + "1"
                                                    var size = Math.max(vals[hi] - vals[lo], 0.1)

                                                    vals[key] = edited

                                                    // moving one edge past the other carries the other edge along, so the zone moves
                                                    // with its size kept (instead of the two numbers swapping places)
                                                    if (key === lo && vals[lo] > vals[hi] - 0.1)
                                                        vals[hi] = vals[lo] + size
                                                    else if (key === hi && vals[hi] < vals[lo] + 0.1)
                                                        vals[lo] = Math.max(vals[hi] - size, 0)

                                                    widgetRef.setFloorZone(zoneIndex, vals.x0, vals.z0, vals.x1, vals.z1)
                                                    showZone()
                                                }
                                            }
                                        }
                                }
                            }
                        }
                }

                GenericButton
                {
                    Layout.fillWidth: true
                    height: UISettings.listItemHeight
                    label: qsTr("Add a keep-out zone")
                    onClicked: if (widgetRef) widgetRef.addFloorZone()
                }
              } // ColumnLayout
        } // SectionBox

        SectionBox
        {
            id: fixtureSection
            sectionLabel: qsTr("Fixtures")

            sectionContents:
                GridLayout
                {
                    width: parent.width
                    columns: 3
                    columnSpacing: 0
                    rowSpacing: 0

                    // row 1 - toolbar
                    Rectangle
                    {
                        Layout.fillWidth: true
                        Layout.columnSpan: 3
                        color: UISettings.bgMedium
                        height: UISettings.listItemHeight

                        /* Cycles the units used to show and edit the
                           per-fixture Pan/Tilt ranges: degrees, percentage
                           and DMX values */
                        Rectangle
                        {
                            id: displayModeButton
                            anchors.left: parent.left
                            anchors.verticalCenter: parent.verticalCenter
                            anchors.leftMargin: 3
                            width: UISettings.iconSizeDefault * 1.4
                            height: parent.height - 2
                            border.width: 2
                            border.color: "white"
                            radius: 5
                            color: UISettings.sectionHeader

                            RobotoText
                            {
                                height: parent.height
                                anchors.horizontalCenter: parent.horizontalCenter
                                label: widgetRef ? (widgetRef.displayMode === VCXYPad.Percentage ? "%" :
                                                    widgetRef.displayMode === VCXYPad.DMX ? "DMX" : "°")
                                                 : "°"
                                fontSize: UISettings.textSizeDefault
                                fontBold: true
                            }

                            MouseArea
                            {
                                id: displayModeMouse
                                anchors.fill: parent
                                hoverEnabled: true
                                onClicked:
                                {
                                    if (!widgetRef)
                                        return

                                    switch (widgetRef.displayMode)
                                    {
                                        case VCXYPad.Degrees:
                                            widgetRef.displayMode = VCXYPad.Percentage
                                        break
                                        case VCXYPad.Percentage:
                                            widgetRef.displayMode = VCXYPad.DMX
                                        break
                                        default:
                                            widgetRef.displayMode = VCXYPad.Degrees
                                        break
                                    }
                                }
                            }

                            ToolTip
                            {
                                visible: displayModeMouse.containsMouse
                                text: qsTr("Show the Pan/Tilt ranges in degrees, percentage or DMX values")
                                delay: 1000
                                timeout: 5000
                            }
                        }

                        IconButton
                        {
                            id: addFixture
                            anchors.top: parent.top
                            anchors.right: trimFixture.left

                            width: height
                            height: parent.height
                            faSource: FontAwesome.fa_plus
                            faColor: "limegreen"
                            checkable: true
                            tooltip: qsTr("Add a fixture/head or a group. A dropped group also gets its own preset")
                            onCheckedChanged:
                            {
                                if (checked)
                                {
                                    if (!sideLoader.visible)
                                        rightSidePanel.width += UISettings.sidePanelWidth
                                    sideLoader.visible = true
                                    sideLoader.modelProvider = widgetRef
                                    sideLoader.source = "qrc:/FixtureGroupManager.qml"
                                }
                                else
                                {
                                    rightSidePanel.width -= sideLoader.width
                                    sideLoader.source = ""
                                    sideLoader.visible = false
                                }
                            }
                        }
                        IconButton
                        {
                            id: trimFixture
                            anchors.top: parent.top
                            anchors.right: editFixture.left
                            width: height
                            height: parent.height
                            faSource: FontAwesome.fa_crosshairs
                            faColor: UISettings.fgMain
                            enabled: fxSelector.itemsCount > 0
                            tooltip: qsTr("Aim trim of the selected fixture head(s): a fixed Pan/Tilt correction for floor control")
                            onClicked:
                            {
                                if (fxSelector.itemsCount === 0)
                                    return
                                if (trimPopup.loadTrim())
                                    trimPopup.open()
                            }
                        }
                        IconButton
                        {
                            id: editFixture
                            anchors.top: parent.top
                            anchors.right: removeFixture.left
                            width: height
                            height: parent.height
                            faSource: FontAwesome.fa_pencil
                            faColor: UISettings.fgMain
                            enabled: fxSelector.itemsCount > 0
                            tooltip: qsTr("Set the Pan/Tilt range of the selected fixture head(s)")
                            onClicked:
                            {
                                if (fxSelector.itemsCount === 0)
                                    return
                                if (rangePopup.loadRange())
                                    rangePopup.open()
                            }
                        }
                        IconButton
                        {
                            id: removeFixture
                            anchors.top: parent.top
                            anchors.right: parent.right
                            width: height
                            height: parent.height
                            faSource: FontAwesome.fa_minus
                            faColor: "crimson"
                            enabled: fxSelector.itemsCount > 0
                            tooltip: qsTr("Remove the selected fixture head(s)")
                            onClicked: widgetRef.removeHeads(fxSelector.itemsList())
                        }
                    }

                    // row 2 - header
                    RobotoText
                    {
                        id: fxNameCol
                        Layout.fillWidth: true
                        height: UISettings.listItemHeight
                        labelColor: UISettings.fgLight
                        label: qsTr("Fixture")

                        Rectangle
                        {
                            height: UISettings.listItemHeight
                            width: 1
                            anchors.right: parent.right
                            color: UISettings.fgMedium
                        }
                    }

                    RobotoText
                    {
                        id: xRangeCol
                        height: UISettings.listItemHeight
                        width: UISettings.bigItemHeight
                        labelColor: UISettings.fgLight
                        label: qsTr("X-Axis Range")

                        Rectangle
                        {
                            height: UISettings.listItemHeight
                            width: 1
                            anchors.right: parent.right
                            color: UISettings.fgMedium
                        }
                    }

                    RobotoText
                    {
                        id: yRangeCol
                        height: UISettings.listItemHeight
                        labelColor: UISettings.fgLight
                        label: qsTr("Y-Axis Range")

                        Rectangle
                        {
                            height: UISettings.listItemHeight
                            width: 1
                            anchors.right: parent.right
                            color: UISettings.fgMedium
                        }
                    }

                    // row 3
                    ListView
                    {
                        id: fixtureListView
                        Layout.fillWidth: true
                        Layout.columnSpan: 3
                        model: widgetRef ? widgetRef.fixtureList : null
                        implicitHeight: count * UISettings.listItemHeight

                        delegate:
                            Rectangle
                            {
                                width: fixtureListView.width
                                height: UISettings.listItemHeight
                                color: "transparent"

                                // Highlight rectangle
                                Rectangle
                                {
                                    anchors.fill: parent
                                    //z: 5
                                    //opacity: 0.3
                                    radius: 3
                                    color: UISettings.highlight
                                    visible: model.isSelected
                                }

                                MouseArea
                                {
                                    anchors.fill: parent
                                    onClicked: (mouse) =>
                                    {
                                        fxSelector.selectItem(index, fixtureListView.model, mouse.modifiers)
                                    }
                                }

                                Row
                                {
                                    //width: fixtureListView.width
                                    height: UISettings.listItemHeight

                                    /* Head or group name */
                                    IconTextEntry
                                    {
                                        width: fxNameCol.width
                                        height: UISettings.listItemHeight
                                        iSrc: model.isGroup ? "qrc:/group.svg" : "qrc:/movinghead.svg"
                                        tLabel: model.name

                                        Rectangle
                                        {
                                            height: UISettings.listItemHeight
                                            width: 1
                                            anchors.right: parent.right
                                            color: UISettings.fgMedium
                                        }
                                    }

                                    /* X-Axis Range */
                                    RobotoText
                                    {
                                        width: xRangeCol.width
                                        height: UISettings.listItemHeight
                                        label: model.xRange

                                        Rectangle
                                        {
                                            height: UISettings.listItemHeight
                                            width: 1
                                            anchors.right: parent.right
                                            color: UISettings.fgMedium
                                        }
                                    }

                                    /* Y-Axis Range */
                                    RobotoText
                                    {
                                        width: yRangeCol.width
                                        height: UISettings.listItemHeight
                                        label: model.yRange

                                        Rectangle
                                        {
                                            height: UISettings.listItemHeight
                                            width: 1
                                            anchors.right: parent.right
                                            color: UISettings.fgMedium
                                        }
                                    }

                                } // Row
                            } // Rectangle
                    } // ListView

                    Rectangle
                    {
                        id: newFixtureBox
                        Layout.fillWidth: true
                        Layout.columnSpan: 3
                        height: UISettings.bigItemHeight * 0.6
                        color: "transparent"
                        radius: 10
                        visible: addFixture.checked

                        RobotoText
                        {
                            id: ntText
                            visible: false
                            anchors.centerIn: parent
                            labelColor: UISettings.fgLight
                            label: qsTr("Add a new fixture or group")
                        }

                        DropArea
                        {
                            id: newFixtureDrop
                            anchors.fill: parent

                            keys: [ "fixture" ]

                            states: [
                                State
                                {
                                    when: newFixtureDrop.containsDrag
                                    PropertyChanges
                                    {
                                        target: newFixtureBox
                                        color: "#3F00FF00"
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
                                console.log("Item(s) dropped here. x: " + drag.x + " y: " + drag.y)

                                for (var i = 0; i < drag.source.itemsList.length; i++)
                                {
                                    console.log("Item #" + i + " type: " + drag.source.itemsList[i].itemType)
                                    switch(drag.source.itemsList[i].itemType)
                                    {
                                        case App.UniverseDragItem:
                                        case App.FixtureGroupDragItem:
                                            widgetRef.addGroup(drag.source.itemsList[i].cRef)
                                        break;
                                        case App.FixtureDragItem:
                                            widgetRef.addFixture(drag.source.itemsList[i].cRef)
                                        break;
                                        case App.HeadDragItem:
                                            widgetRef.addHead(drag.source.itemsList[i].fixtureID, drag.source.itemsList[i].headIndex)
                                        break;
                                    }
                                }
                            }
                        }
                    }
                } // GridLayout
        } // SectionBox
    } // Column
}
