/*
  Q Light Controller Plus
  MainView.qml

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
    id: mainView
    visible: true
    width: 800
    height: 600
    anchors.fill: parent
    color: UISettings.bgMedium

    property string currentContext: ""

    // file name of the project, refreshed when a project is loaded or saved
    readonly property string projectName:
    {
        var trigger = qlcplus.docLoaded + qlcplus.docModified
        var f = qlcplus.fileName()
        if (!f)
            return qsTr("Untitled project")
        var parts = f.split(/[\\/]/)
        return parts[parts.length - 1]
    }

    // Window edges overlaid by system UI (e.g. Android status/navigation bars
    // drawn edge-to-edge). Interactive items must stay inside these margins.
    readonly property bool isAndroid: Qt.platform.os === "android"
    readonly property real safeTop: isAndroid ? SafeArea.margins.top : 0
    readonly property real safeBottom: isAndroid ? SafeArea.margins.bottom : 0
    readonly property real safeLeft: isAndroid ? SafeArea.margins.left : 0
    readonly property real safeRight: isAndroid ? SafeArea.margins.right : 0

    Component.onCompleted: UISettings.sidePanelWidth = Math.min(width / 3, UISettings.bigItemHeight * 5)
    onWidthChanged: UISettings.sidePanelWidth = Math.min(width / 3, UISettings.bigItemHeight * 5)

    property bool showWizardVisible: false
    function openShowWizard() { mainView.showWizardVisible = true }

    function enableContext(ctx, setChecked)
    {
        var item = null

        if (ctx === "FIXANDFUNC")
            item = fnfEntry
        else if (ctx === "VC")
            item = vcEntry
        else if (ctx === "SDESK")
            item = sdEntry
        else if (ctx === "SHOWMGR")
            item = smEntry
        else if (ctx === "IOMGR")
            item = ioEntry

        if (item)
        {
            item.visible = true
            if (setChecked)
                item.checked = true
            return true
        }
        return false
    }

    function switchToContext(ctx, qmlRes)
    {
        if (currentContext === ctx)
            return

        if (enableContext(ctx, true) === true)
        {
            currentContext = ctx
            // show toolbar only if not in kiosk mode
            if (qlcplus.accessMask !== App.AC_VCControl)
                mainToolbar.visible = true
        }
        else
        {
            mainToolbar.visible = false
            currentContext = ""
        }

        if (qmlRes)
            mainViewLoader.source = qmlRes
    }

    function setDimScreen(enable)
    {
        dimScreen.visible = enable
    }

    function openAccessRequest(sessionId, clientName, peerAddress, peerPort)
    {
        clientAccessPopup.deciding = false
        clientAccessPopup.sessionId = sessionId
        clientAccessPopup.clientName = clientName
        clientAccessPopup.peerAddress = peerAddress
        clientAccessPopup.peerPort = peerPort
        clientAccessPopup.open()
    }

    function closeAccessRequest(sessionId)
    {
        if (clientAccessPopup.sessionId === sessionId)
            clientAccessPopup.close()
    }

    /** Entry points for the global keyboard shortcuts documented at
      * https://docs.qlcplus.org/v5/main-window
      * They are invoked by ContextManager::handleKeyPress */
    function newProject()
    {
        actionsMenu.handleNewAction()
    }

    function openProject()
    {
        actionsMenu.handleOpenAction()
    }

    function saveProject()
    {
        actionsMenu.handleSaveAction()
    }

    function saveProjectAs()
    {
        actionsMenu.handleSaveAsAction()
    }

    function saveBeforeExit()
    {
        //actionsMenu.open()
        actionsMenu.saveBeforeExit()
    }

    function loadResource(qmlRes)
    {
        mainViewLoader.source = qmlRes
    }

    /** Unload and load the same view again, so that it re-reads its state (e.g. after a theme reset) */
    function reloadResource(qmlRes)
    {
        mainViewLoader.source = ""
        reloadTimer.res = qmlRes
        reloadTimer.restart()
    }

    Timer
    {
        id: reloadTimer
        interval: 40
        property string res: ""
        onTriggered: mainViewLoader.source = res
    }

    function showScalingInfo()
    {
        scalingInfoPopup.open()
    }

    FontLoader
    {
        source: "qrc:/RobotoCondensed-Regular.ttf"
    }

    // Load the "FontAwesome" font for the monochrome icons
    FontLoader
    {
        id: faFontLoader
        source: "qrc:/FontAwesome7-Free-Solid-900.otf"
        onStatusChanged:
        {
            if (status === FontLoader.Ready)
                UISettings.fontAwesomeFontName = faFontLoader.name
        }
    }

    Rectangle
    {
        id: mainToolbar
        visible: qlcplus.accessMask & App.AC_VCControl ? false : true // this is kiosk mode
        x: mainView.safeLeft
        y: mainView.safeTop
        width: parent.width - mainView.safeLeft - mainView.safeRight
        height: UISettings.iconSizeDefault
        z: 50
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
            spacing: 4
            anchors.fill: parent
            anchors.rightMargin: 8

            ButtonGroup { id: menuBarGroup }

            MenuBarEntry
            {
                id: actEntry
                Layout.alignment: Qt.AlignTop
                imgSource: "qrc:/qlcplus.svg"
                entryText: qsTr("Actions")
                onPressed: actionsMenu.open()
                autoExclusive: false
                checkable: false

                Rectangle
                {
                    visible: qlcplus.docModified
                    x: 3
                    y: parent.height - height - 5
                    width: UISettings.iconSizeDefault * 0.22
                    height: width
                    radius: width / 2
                    color: UISettings.soloColor
                    border.width: 1
                    border.color: UISettings.bgStrong
                }
            }
            MenuBarEntry
            {
                id: fnfEntry
                property string ctxName: "FIXANDFUNC"
                Layout.alignment: Qt.AlignTop
                property string ctxRes: "qrc:/FixturesAndFunctions.qml"

                //visible: qlcplus.accessMask & App.AC_FunctionEditing
                faSource: FontAwesome.fa_lightbulb
                entryText: qsTr("Fixtures & Functions")
                checked: false
                ButtonGroup.group: menuBarGroup
                onCheckedChanged:
                {
                    if (checked === true)
                        switchToContext(fnfEntry.ctxName, fnfEntry.ctxRes)
                }
            }
            MenuBarEntry
            {
                id: vcEntry
                Layout.alignment: Qt.AlignTop
                property string ctxName: "VC"
                property string ctxRes: "qrc:/VirtualConsole.qml"

                visible: qlcplus.accessMask & App.AC_VCControl
                faSource: FontAwesome.fa_table_cells
                entryText: qsTr("Virtual Console")
                ButtonGroup.group: menuBarGroup
                onCheckedChanged:
                {
                    if (checked === true)
                        switchToContext(vcEntry.ctxName, vcEntry.ctxRes)
                }
                onRightClicked:
                {
                    vcEntry.visible = false
                    contextManager.detachContext("VC")
                }
            }
            MenuBarEntry
            {
                id: sdEntry
                Layout.alignment: Qt.AlignTop
                property string ctxName: "SDESK"
                property string ctxRes: "qrc:/SimpleDesk.qml"

                visible: qlcplus.accessMask & App.AC_SimpleDesk
                faSource: FontAwesome.fa_sliders
                entryText: qsTr("Simple Desk")
                ButtonGroup.group: menuBarGroup
                onCheckedChanged:
                {
                    if (checked === true)
                        switchToContext(sdEntry.ctxName, sdEntry.ctxRes)
                }
                onRightClicked:
                {
                    sdEntry.visible = false
                    contextManager.detachContext("SDESK")
                }
            }
            MenuBarEntry
            {
                id: smEntry
                Layout.alignment: Qt.AlignTop
                property string ctxName: "SHOWMGR"
                property string ctxRes: "qrc:/ShowManager.qml"

                visible: qlcplus.accessMask & App.AC_ShowManager
                faSource: FontAwesome.fa_film
                entryText: qsTr("Show Manager")
                ButtonGroup.group: menuBarGroup
                onCheckedChanged:
                {
                    if (checked === true)
                        switchToContext(smEntry.ctxName, smEntry.ctxRes)
                }
                onRightClicked:
                {
                    smEntry.visible = false
                    contextManager.detachContext("SHOWMGR")
                }
            }
            MenuBarEntry
            {
                id: ioEntry
                Layout.alignment: Qt.AlignTop
                property string ctxName: "IOMGR"
                property string ctxRes: "qrc:/InputOutputManager.qml"

                visible: qlcplus.accessMask & App.AC_InputOutput
                faSource: FontAwesome.fa_arrow_right_arrow_left
                entryText: qsTr("Input/Output")
                ButtonGroup.group: menuBarGroup
                onCheckedChanged:
                {
                    if (checked === true)
                        switchToContext(ioEntry.ctxName, ioEntry.ctxRes)
                }
                onRightClicked:
                {
                    ioEntry.visible = false
                    contextManager.detachContext("IOMGR")
                }
            }
            // ################## PROJECT NAME ##################
            Text
            {
                id: projectLabel
                visible: mainView.width > 1100
                Layout.alignment: Qt.AlignVCenter
                Layout.leftMargin: 16
                Layout.maximumWidth: mainView.width * 0.16
                elide: Text.ElideMiddle
                font.family: UISettings.robotoFontName
                font.pixelSize: UISettings.textSizeDefault * 0.9
                color: qlcplus.docModified ? UISettings.fgLight : UISettings.fgMedium
                text: mainView.projectName + (qlcplus.docModified ? "  \u2022" : "")
            }

            Rectangle
            {
                // acts like an horizontal spacer
                Layout.fillWidth: true
                implicitHeight: parent.height
                color: "transparent"
            }

            // ################## DMX DUMP ##################
            IconButton
            {
                id: sceneDump
                z: 2
                implicitWidth: UISettings.iconSizeDefault
                implicitHeight: UISettings.iconSizeDefault
                Layout.alignment: Qt.AlignTop
                bgColor: "transparent"
                border.width: 0
                imgSource: "qrc:/dmxdump.svg"
                imgMargins: 10
                tooltip: qsTr("Dump DMX values on a Scene")
                counter: (qlcplus.accessMask & App.AC_FunctionEditing)

                property string bubbleLabel: {
                    if (currentContext === sdEntry.ctxName)
                        return simpleDesk ? simpleDesk.dumpValuesCount : ""
                    else
                        return contextManager ? contextManager.dumpValuesCount : ""
                }

                function updateDumpVariables()
                {
                    if (currentContext === sdEntry.ctxName)
                    {
                        dmxDumpDialog.capabilityMask = simpleDesk ? simpleDesk.dumpChannelMask : 0
                        dmxDumpDialog.channelSetMask = simpleDesk ? simpleDesk.dumpChannelMask : 0
                    }
                    else
                    {
                        dmxDumpDialog.capabilityMask = fixtureManager ? fixtureManager.capabilityMask : 0
                        dmxDumpDialog.channelSetMask = contextManager ? contextManager.dumpChannelMask : 0
                    }
                }

                // channel count bubble
                Rectangle
                {
                    x: -3
                    y: parent.height - height + 3
                    width: sceneDump.width * 0.4
                    height: width
                    color: UISettings.highlight
                    border.width: 1
                    border.color: UISettings.bgStrong
                    radius: 3
                    clip: true
                    visible: sceneDump.bubbleLabel !== "0" ? true : false

                    RobotoText
                    {
                        anchors.centerIn: parent
                        height: parent.height * 0.7
                        label: sceneDump.bubbleLabel
                        fontSize: height
                    }
                }

                MouseArea
                {
                    id: dumpDragArea
                    anchors.fill: parent
                    drag.target: dumpDragItem
                    drag.threshold: 10

                    onClicked: (mouse) =>
                    {
                        sceneDump.updateDumpVariables()
                        dmxDumpDialog.open()
                        dmxDumpDialog.focusEditItem()
                    }

                    property bool dragActive: drag.active

                    onDragActiveChanged:
                    {
                        console.log("Drag active changed: " + dragActive)
                        if (dragActive == false)
                        {
                            dumpDragItem.Drag.drop()
                            dumpDragItem.parent = sceneDump
                            dumpDragItem.x = 0
                            dumpDragItem.y = 0
                        }
                        else
                        {
                            dumpDragItem.parent = mainView
                        }

                        dumpDragItem.Drag.active = dragActive
                    }
                }

                Item
                {
                    id: dumpDragItem
                    z: 99
                    visible: dumpDragArea.drag.active

                    Drag.source: dumpDragItem
                    Drag.keys: [ "dumpValues" ]

                    function itemDropped(id, name)
                    {
                        console.log("Dump values dropped on " + id)
                        functionManager.selectFunctionID(id, false)
                        sceneDump.updateDumpVariables()
                        dmxDumpDialog.sceneName = name
                        dmxDumpDialog.existingScene = true
                        dmxDumpDialog.open()
                        dmxDumpDialog.focusEditItem()
                    }

                    Rectangle
                    {
                        width: UISettings.iconSizeMedium
                        height: width
                        radius: width / 4
                        color: UISettings.highlight

                        RobotoText
                        {
                            anchors.centerIn: parent
                            label: sceneDump.bubbleLabel
                        }
                    }
                }

                PopupDMXDump
                {
                    id: dmxDumpDialog
                    implicitWidth: Math.min(UISettings.bigItemHeight * 4, mainView.width / 3)

                    onAccepted:
                    {
                        if (currentContext === sdEntry.ctxName)
                        {
                            simpleDesk.dumpDmxChannels(sceneName, getChannelsMask(), existingScene && func ? func.id : -1, nonZeroOnly)
                        }
                        else
                        {
                            contextManager.dumpDmxChannels(getChannelsMask(), sceneName, existingScene && func ? func.id : -1,
                                                           allChannels, nonZeroOnly);
                        }
                    }
                }
            }

            // spacer
            Rectangle
            {
                width: UISettings.iconSizeDefault / 2
                color: "transparent"
            }

            // ################## BEATS ##################
            RobotoText
            {
                label: "BPM  " + (ioManager.bpmNumber > 0 ? ioManager.bpmNumber : qsTr("Off"))
                labelColor: UISettings.fgLight
                color: gsMouseArea.containsMouse ? UISettings.hoverFill : "transparent"
                fontSize: UISettings.textSizeDefault * 0.9
                Layout.alignment: Qt.AlignTop
                implicitWidth: width
                implicitHeight: parent.height

                MouseArea
                {
                    id: gsMouseArea
                    anchors.fill: parent
                    hoverEnabled: true
                    onClicked: beatSelectionPanel.visible = !beatSelectionPanel.visible
                }
                BeatGeneratorsPanel
                {
                    id: beatSelectionPanel
                    parent: mainView
                    y: mainToolbar.y + mainToolbar.height
                    x: mainToolbar.x + beatIndicator.x - width
                    z: 51
                    visible: false
                }
            }
            Rectangle
            {
                id: beatIndicator
                implicitWidth: height
                implicitHeight: parent.height * 0.5
                Layout.alignment: Qt.AlignVCenter
                radius: height / 2
                border.width: 2
                border.color: UISettings.bgMedium
                color: UISettings.fgMedium

                ColorAnimation on color
                {
                    id: cAnim
                    from: UISettings.liveColor
                    to: UISettings.fgMedium
                    // half the duration of the current BPM
                    duration: ioManager.bpmNumber ? 30000 / ioManager.bpmNumber : 200
                    running: false
                }

                Connections
                {
                    id: beatSignal
                    target: ioManager
                    function onBeat()
                    {
                        cAnim.restart()
                    }
                }
            }

            // spacer
            Rectangle
            {
                width: UISettings.iconSizeDefault / 2
                color: "transparent"
            }

            Rectangle
            {
                // thin divider before the status cluster
                Layout.alignment: Qt.AlignVCenter
                Layout.leftMargin: 2
                Layout.rightMargin: 4
                implicitWidth: 1
                implicitHeight: parent.height * 0.5
                color: UISettings.lineColor
            }

            // ################## STATUS CLUSTER ##################
            // only there when a newer release was found
            StatusChip
            {
                id: updateChip
                Layout.alignment: Qt.AlignVCenter
                visible: updateChecker.updateAvailable
                faSource: FontAwesome.fa_arrow_up_from_bracket
                label: qsTr("Update")
                showLabel: mainView.width > 1350
                active: true
                activeColor: UISettings.liveColor
                tooltip: qsTr("Version %1 is available. Click for details").arg(updateChecker.latestVersion)
                onClicked: mainView.openUpdateDialog(false)
            }

            // Output state that matters on stage, always visible: blackout, stop all, widget mute, DMX output
            StatusChip
            {
                id: blackoutChip
                Layout.alignment: Qt.AlignVCenter
                faSource: FontAwesome.fa_moon
                label: qsTr("Blackout")
                showLabel: mainView.width > 1700
                tooltip: active ? qsTr("Blackout is ON: all outputs are dark. Click to release (Ctrl+B)")
                                : qsTr("Blackout all the outputs (Ctrl+B)")
                active: ioManager.blackout
                activeColor: UISettings.cutColor
                onClicked: ioManager.blackout = !ioManager.blackout
            }

            // a Grand Master left below 100% dims everything and is easy to forget: it shows only when it is not at full
            StatusChip
            {
                id: grandMasterChip
                Layout.alignment: Qt.AlignVCenter
                visible: ioManager.grandMasterPercent < 100
                faSource: FontAwesome.fa_sliders
                label: qsTr("Grand Master")
                showLabel: mainView.width > 1700
                badge: ioManager.grandMasterPercent
                active: true
                activeColor: UISettings.soloColor
                tooltip: qsTr("The Grand Master is at %1%: all the outputs are reduced. Click to bring it back to 100%").arg(ioManager.grandMasterPercent)
                onClicked: ioManager.grandMasterPercent = 100
            }

            StatusChip
            {
                id: stopAllChip
                Layout.alignment: Qt.AlignVCenter
                property int runningCount: qlcplus.runningFunctionsCount
                enabled: runningCount > 0
                faSource: FontAwesome.fa_stop
                label: qsTr("Stop all")
                showLabel: mainView.width > 1700
                badge: runningCount
                tooltip: qsTr("Stop all the running functions")
                onClicked: qlcplus.stopAllFunctions()
            }

            StatusChip
            {
                id: muteChip
                Layout.alignment: Qt.AlignVCenter
                visible: virtualConsole ? true : false
                faSource: FontAwesome.fa_volume_xmark
                label: active ? qsTr("Muted") : qsTr("Mute")
                showLabel: mainView.width > 1700
                active: virtualConsole ? virtualConsole.muteActive : false
                activeColor: UISettings.cutColor
                tooltip: active ? qsTr("Some Virtual Console widgets are muted or soloed. Click to clear")
                                : qsTr("Mute all the Virtual Console widgets")
                onClicked: virtualConsole.setAllMuted(!virtualConsole.muteActive)
            }

            StatusChip
            {
                id: dmxChip
                Layout.alignment: Qt.AlignVCenter
                clickable: false
                label: qsTr("DMX")
                showLabel: mainView.width > 1350
                dotColor: ioManager.blackout ? UISettings.cutColor : (qlcplus.runningFunctionsCount > 0 ? UISettings.liveColor : UISettings.fgMedium)
                idleColor: UISettings.fgMedium
                tooltip: ioManager.blackout ? qsTr("DMX output: blackout") : (qlcplus.runningFunctionsCount > 0 ? qsTr("DMX output: functions running") : qsTr("DMX output: idle"))
            }

        } // end of RowLayout
    } // end of mainToolbar

    Loader
    {
        id: showWizardOverlay
        width: parent.width
        height: parent.height
        source: parent.showWizardVisible ? "qrc:/ShowWizard.qml" : ""
        z: 100
        onLoaded: if (item) { item.closeRequested.connect(function() { mainView.showWizardVisible = false }); item.open() }
    }

    Loader
    {
        id: mainViewLoader
        x: mainView.safeLeft
        y: mainView.safeTop + (mainToolbar.visible ? mainToolbar.height : 0)
        width: parent.width - mainView.safeLeft - mainView.safeRight
        height: parent.height - y - mainView.safeBottom

        Component.onCompleted:
        {
            var ctx = "FIXANDFUNC"
            // handle Kiosk mode on startup
            if (qlcplus.accessMask === App.AC_VCControl)
                ctx = "VC"
            enableContext(ctx, true)
        }
    }

    PopupNetworkConnect { id: clientAccessPopup }

    // ################## SHORTCUTS ##################
    Shortcut { sequence: "Ctrl+1"; enabled: fnfEntry.visible; onActivated: fnfEntry.checked = true }
    Shortcut { sequence: "Ctrl+2"; enabled: vcEntry.visible; onActivated: vcEntry.checked = true }
    Shortcut { sequence: "Ctrl+3"; enabled: sdEntry.visible; onActivated: sdEntry.checked = true }
    Shortcut { sequence: "Ctrl+4"; enabled: smEntry.visible; onActivated: smEntry.checked = true }
    Shortcut { sequence: "Ctrl+5"; enabled: ioEntry.visible; onActivated: ioEntry.checked = true }
    Shortcut { sequence: "Ctrl+B"; onActivated: ioManager.blackout = !ioManager.blackout }
    Shortcut { sequence: "Ctrl+K"; enabled: mainToolbar.visible; onActivated: commandPalette.open() }
    Shortcut { sequence: "Ctrl+."; onActivated: qlcplus.stopAllFunctions() }
    Shortcut { sequence: "F1"; enabled: mainToolbar.visible; onActivated: shortcutsPopup.open() }
    Shortcut { sequence: "Ctrl+PgDown"; enabled: mainToolbar.visible; onActivated: mainView.cycleScreen(1) }
    Shortcut { sequence: "Ctrl+PgUp"; enabled: mainToolbar.visible; onActivated: mainView.cycleScreen(-1) }

    PopupShortcuts { id: shortcutsPopup }
    function openShortcuts() { shortcutsPopup.open() }

    /** The next (1) or previous (-1) of the main screens that are available */
    function cycleScreen(step)
    {
        var entries = [fnfEntry, vcEntry, sdEntry, smEntry, ioEntry].filter(function(e) { return e.visible })
        if (entries.length < 2)
            return
        var cur = 0
        for (var i = 0; i < entries.length; i++)
            if (entries[i].checked) cur = i
        entries[(cur + step + entries.length) % entries.length].checked = true
    }

    CommandPalette
    {
        id: commandPalette
        views: [
            { title: qsTr("Fixtures & Functions"), glyph: FontAwesome.fa_lightbulb, run: function() { fnfEntry.checked = true } },
            { title: qsTr("Virtual Console"), glyph: FontAwesome.fa_table_cells, run: function() { vcEntry.checked = true } },
            { title: qsTr("Simple Desk"), glyph: FontAwesome.fa_sliders, run: function() { sdEntry.checked = true } },
            { title: qsTr("Show Manager"), glyph: FontAwesome.fa_film, run: function() { smEntry.checked = true } },
            { title: qsTr("Input/Output"), glyph: FontAwesome.fa_arrow_right_arrow_left, run: function() { ioEntry.checked = true } }
        ]
        actions: [
            { title: ioManager.blackout ? qsTr("Release blackout") : qsTr("Blackout"), sub: "Ctrl+B", run: function() { ioManager.blackout = !ioManager.blackout } },
            { title: qsTr("Stop all functions"), sub: "Ctrl+.", run: function() { qlcplus.stopAllFunctions() } },
            { title: qsTr("Keyboard shortcuts"), sub: "F1", run: function() { shortcutsPopup.open() } },
            { title: qsTr("Check for updates"), run: function() { mainView.openUpdateDialog(true) } },
            { title: virtualConsole && virtualConsole.muteActive ? qsTr("Clear mute and solo") : qsTr("Mute all widgets"),
              run: function() { if (virtualConsole) virtualConsole.setAllMuted(!virtualConsole.muteActive) } },
            { title: qsTr("Save project"), run: function() { mainView.saveProject() } },
            { title: qsTr("Open the Actions menu"), run: function() { actionsMenu.open() } }
        ]
        onFixtureRequested: (name) =>
        {
            fnfEntry.checked = true
            fixtureManager.searchFilter = name
        }
    }

    CustomPopupDialog
    {
        id: scalingInfoPopup
        width: mainView.width / 2
        title: qsTr("Small screen detected")
        message: qsTr("The UI scaling factor has been automatically set to %1x to fit this screen.\n" +
                      "It can be adjusted in the UI Settings panel, from the Actions menu.")
                 .arg(UISettings.scalingFactor.toFixed(2))
        standardButtons: Dialog.Ok
    }

    /** The software update dialog: opened by the Update chip and by the Actions menu */
    PopupUpdate
    {
        id: updatePopup
    }

    /** Show the update dialog; with checkFirst a new check is started (the Actions menu entry) */
    function openUpdateDialog(checkFirst)
    {
        updatePopup.open()
        if (checkFirst && !updateChecker.checking)
            updateChecker.checkNow()
    }

    /** Menu to open/load/save a project */
    ActionsMenu
    {
        id: actionsMenu
        x: mainToolbar.x + 1
        y: mainToolbar.y + actEntry.height + 1
        visible: false
        z: visible ? 99 : 0
    }

    /** Allow a project (.qxw/.qxw.gz) or fixture (.qxf/.d4) file to be opened
      * by dragging it from the OS file manager and dropping it on the window.
      * Qt Quick delivers drag hover/position events to only the topmost
      * DropArea under the pointer - "keys" only gates acceptance
      * (containsDrag/onDropped), not hit testing. Being a full-window
      * overlay, this would otherwise always win that hit test and starve any
      * nested DropArea underneath it (e.g. the fixture editor's channel
      * reordering) of position updates. So it drops below the main view's
      * content (z < 0) for as long as UISettings.internalDragActive says an
      * in-app drag is going on anywhere, and only then. */
    DropArea
    {
        id: fileDropArea
        anchors.fill: parent
        z: UISettings.internalDragActive ? -1 : 100
        keys: [ "text/uri-list" ]

        onDropped: function(drop)
        {
            if (drop.urls.length)
                actionsMenu.openFile(drop.urls[0])
        }
    }

    Rectangle
    {
        anchors.fill: parent
        z: 100
        visible: fileDropArea.containsDrag
        color: Qt.rgba(0, 0, 0, 0.6)
        border.width: 3
        border.color: UISettings.activeDropArea

        Text
        {
            anchors.centerIn: parent
            text: qsTr("Drop a project or fixture file to open it")
            font.pixelSize: UISettings.textSizeDefault * 1.4
            color: "white"
        }
    }

    /* Rectangle covering the whole window to
     * have a dimmered background for popups */
    Rectangle
    {
        id: dimScreen
        anchors.fill: parent
        visible: false
        z: 99
        color: Qt.rgba(0, 0, 0, 0.5)
    }

    //PopupDisclaimer { }
}
