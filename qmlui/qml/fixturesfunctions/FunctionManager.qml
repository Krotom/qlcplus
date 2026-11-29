/*
  Q Light Controller Plus
  FunctionManager.qml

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
    id: fmContainer
    anchors.fill: parent
    color: "transparent"
    clip: true

    property bool allowEditing: true

    signal requestView(int ID, string qmlSrc, bool back)
    signal doubleClicked(int ID, int type)

    function loadFunctionEditor(funcID, funcType)
    {
        if (!(qlcplus.accessMask & App.AC_FunctionEditing))
            return

        //console.log("Request to open Function editor. ID: " + funcID + " type: " + funcType)
        functionManager.setEditorFunction(funcID, false, false)
        functionManager.viewPosition = functionsListView.contentY
        var editorRes = functionManager.getEditorResource(funcID)

        if (funcType === QLCFunction.ShowType)
        {
            showManager.currentShowID = funcID
            mainView.switchToContext("SHOWMGR", editorRes)
        }
        else
            fmContainer.requestView(funcID, editorRes, false)
    }

    function setFunctionFilter(fType, checked)
    {
        if (checked === true)
            functionManager.setFunctionFilter(fType, true);
        else
            functionManager.setFunctionFilter(fType, false);
    }

    // empty state
    Column
    {
        visible: functionsListView.count === 0
        anchors.centerIn: parent
        anchors.verticalCenterOffset: UISettings.iconSizeMedium * 2
        spacing: 6
        z: 6
        width: parent.width - 40

        Text
        {
            anchors.horizontalCenter: parent.horizontalCenter
            font.family: UISettings.fontAwesomeFontName
            font.pixelSize: UISettings.iconSizeDefault * 0.8
            color: UISettings.bgLighter
            text: functionManager.searchFilter !== "" ? FontAwesome.fa_magnifying_glass : FontAwesome.fa_list_ul
        }
        RobotoText
        {
            width: parent.width
            wrapText: true
            height: UISettings.iconSizeDefault
            textHAlign: Text.AlignHCenter
            labelColor: UISettings.fgMedium
            label: functionManager.searchFilter !== "" ? qsTr("No function matches this filter") :
                                                         qsTr("No functions yet - create one with the + button")
        }
    }

    ColumnLayout
    {
      anchors.fill: parent
      spacing: 3

      Rectangle
      {
        id: headerStrip
        Layout.fillWidth: true
        height: UISettings.iconSizeMedium
        color: UISettings.bgMedium
        z: 5

        // number of functions running right now
        property int runningCount:
        {
            var m = qlcplus.runningFunctionMap
            var n = 0
            for (var k in m)
                if (m[k] === true)
                    n++
            return n
        }

        // accent tick
        Rectangle { x: 0; anchors.verticalCenter: parent.verticalCenter; width: 3; height: parent.height * 0.5; color: UISettings.highlight }
        Rectangle { anchors.bottom: parent.bottom; width: parent.width; height: 1; color: UISettings.lineColor }

        RowLayout
        {
            anchors.fill: parent
            anchors.leftMargin: 10
            anchors.rightMargin: 4
            spacing: 8

            RobotoText
            {
                label: qsTr("Functions")
                fontBold: true
                fontSize: UISettings.textSizeDefault * 1.1
                Layout.alignment: Qt.AlignVCenter
            }

            // live indicator
            Rectangle
            {
                visible: headerStrip.runningCount > 0
                width: UISettings.textSizeDefault * 0.7
                height: width
                radius: width / 2
                color: UISettings.liveColor
                Layout.alignment: Qt.AlignVCenter
            }
            RobotoText
            {
                visible: headerStrip.runningCount > 0
                label: qsTr("%1 running").arg(headerStrip.runningCount)
                labelColor: UISettings.liveColor
                Layout.alignment: Qt.AlignVCenter
            }

            Item { Layout.fillWidth: true }

            GenericButton
            {
                height: headerStrip.height - 8
                implicitWidth: contentWidth + UISettings.iconSizeMedium
                Layout.alignment: Qt.AlignVCenter
                enabled: headerStrip.runningCount > 0
                useFontawesome: false
                label: qsTr("Stop all")
                iconSource: ""
                bgColor: headerStrip.runningCount > 0 ? UISettings.cutColor : UISettings.bgControl
                fgColor: headerStrip.runningCount > 0 ? UISettings.onFillColor : UISettings.fgMedium
                hoverColor: Qt.lighter(UISettings.cutColor, 1.2)
                onClicked: qlcplus.stopAllFunctions()
            }
        }
      }

      Rectangle
      {
        id: topBar
        Layout.fillWidth: true
        height: UISettings.iconSizeMedium
        z: 5
        color: UISettings.bgStrong

        RowLayout
        {
            width: parent.width
            height: parent.height
            y: 1

            spacing: 4

            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_image
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.SceneType
                tooltip: qsTr("Scenes")
                counter: functionManager.sceneCount
                onCheckedChanged: setFunctionFilter(QLCFunction.SceneType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_arrows_rotate
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.ChaserType
                tooltip: qsTr("Chasers")
                counter: functionManager.chaserCount
                onCheckedChanged: setFunctionFilter(QLCFunction.ChaserType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_list_ol
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.SequenceType
                tooltip: qsTr("Sequences")
                counter: functionManager.sequenceCount
                onCheckedChanged: setFunctionFilter(QLCFunction.SequenceType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_wave_square
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.EFXType
                tooltip: qsTr("EFX")
                counter: functionManager.efxCount
                onCheckedChanged: setFunctionFilter(QLCFunction.EFXType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_layer_group
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.CollectionType
                tooltip: qsTr("Collections")
                counter: functionManager.collectionCount
                onCheckedChanged: setFunctionFilter(QLCFunction.CollectionType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_table_cells
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.RGBMatrixType
                tooltip: qsTr("RGB Matrices")
                counter: functionManager.rgbMatrixCount
                onCheckedChanged: setFunctionFilter(QLCFunction.RGBMatrixType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_film
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.ShowType
                tooltip: qsTr("Shows")
                counter: functionManager.showCount
                onCheckedChanged: setFunctionFilter(QLCFunction.ShowType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_code
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.ScriptType
                tooltip: qsTr("Scripts")
                counter: functionManager.scriptCount
                onCheckedChanged: setFunctionFilter(QLCFunction.ScriptType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_music
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.AudioType
                tooltip: qsTr("Audio")
                counter: functionManager.audioCount
                onCheckedChanged: setFunctionFilter(QLCFunction.AudioType, checked)
            }
            IconButton
            {
                z: 2
                width: height
                height: topBar.height - 2
                faSource: FontAwesome.fa_video
                checkable: true
                checked: functionManager.functionsFilter & QLCFunction.VideoType
                tooltip: qsTr("Videos")
                counter: functionManager.videoCount
                onCheckedChanged: setFunctionFilter(QLCFunction.VideoType, checked)
            }

            Rectangle { Layout.fillWidth: true }

            IconButton
            {
                id: searchFunc
                visible: false
                checked: true
                z: 2
                width: height
                height: topBar.height - 2
                bgColor: UISettings.bgMedium
                faColor: UISettings.fgMain
                faSource: FontAwesome.fa_magnifying_glass
                checkable: true
                tooltip: qsTr("Set a Function search filter")
                onToggled:
                {
                    functionManager.searchFilter = ""
                    sTextInput.clear()
                    if (checked)
                        sTextInput.forceActiveFocus()
                }
            }
        }
      }

      Rectangle
      {
          id: searchBox
          visible: true
          Layout.fillWidth: true
          Layout.leftMargin: 4
          Layout.rightMargin: 4
          height: UISettings.iconSizeMedium - 6
          z: 5
          color: UISettings.bgStrong
          radius: UISettings.controlRadius
          border.width: sTextInput.activeFocus ? 2 : 1
          border.color: sTextInput.activeFocus ? UISettings.highlight : UISettings.lineColor

          Text
          {
              x: 8
              anchors.verticalCenter: parent.verticalCenter
              font.family: UISettings.fontAwesomeFontName
              font.pixelSize: parent.height * 0.5
              color: UISettings.fgMedium
              text: FontAwesome.fa_magnifying_glass
          }

          Shortcut
          {
              sequences: [ StandardKey.Find ]
              enabled: fmContainer.visible
              onActivated: { sTextInput.forceActiveFocus(); sTextInput.selectAll() }
          }

          TextInput
          {
              id: sTextInput
              x: parent.height + 2
              anchors.verticalCenter: parent.verticalCenter
              width: parent.width - x - parent.height - 4
              color: UISettings.fgMain
              Component.onCompleted: text = functionManager.searchFilter
              font.family: UISettings.robotoFontName
              font.pixelSize: parent.height * 0.55
              selectionColor: UISettings.highlightPressed
              selectByMouse: true
              clip: true

              onDisplayTextChanged: functionManager.searchFilter = displayText.trim()
              Keys.onEscapePressed: { text = ""; functionManager.searchFilter = ""; functionsListView.forceActiveFocus() }

              Text
              {
                  visible: !parent.text && !parent.activeFocus
                  anchors.verticalCenter: parent.verticalCenter
                  font: parent.font
                  color: UISettings.fgMedium
                  text: qsTr("Filter functions...")
              }
          }

          MouseArea
          {
              anchors.right: parent.right
              anchors.rightMargin: 3
              anchors.verticalCenter: parent.verticalCenter
              width: height
              height: parent.height - 6
              visible: sTextInput.displayText.length > 0
              hoverEnabled: true
              cursorShape: Qt.PointingHandCursor
              onClicked: sTextInput.clear()

              Text
              {
                  anchors.centerIn: parent
                  color: parent.pressed ? UISettings.highlight : parent.containsMouse ? UISettings.hover : "gray"
                  font.family: UISettings.fontAwesomeFontName
                  font.pixelSize: parent.height - 6
                  text: FontAwesome.fa_xmark
              }
          }
      }

      ListView
      {
          id: functionsListView
          Layout.fillWidth: true
          height: fmContainer.height - topBar.height - (searchBox.visible ? searchBox.height : 0)
          z: 4
          boundsBehavior: Flickable.StopAtBounds
          cacheBuffer: Math.max(height, 0)
          Layout.fillHeight: true

          Component.onCompleted: contentY = functionManager.viewPosition
          property bool dragActive: false

          function openSelected()
          {
              var ids = functionManager.selectedFunctionsID()
              if (ids.length === 0)
                  return
              var f = functionManager.getFunction(ids[0])
              if (f)
                  loadFunctionEditor(ids[0], f.type)
          }

          Keys.onSpacePressed: if (functionManager.selectedFunctionCount > 0) functionManager.previewEnabled = !functionManager.previewEnabled
          Keys.onReturnPressed: openSelected()
          Keys.onEnterPressed: openSelected()

          model: functionManager.functionsList
          delegate:
              Component
              {
                  Loader
                  {
                      width: functionsListView.width
                      source: (type === App.FunctionDragItem && !hasChildren) ?
                                  "qrc:/FunctionDelegate.qml" : "qrc:/TreeNodeDelegate.qml"

                      onLoaded:
                      {
                          item.z = 2
                          item.textLabel = Qt.binding(function() { return label })
                          item.isSelected = Qt.binding(function() { return isSelected })
                          item.dragItem = fDragItem

                          if (type === App.FunctionDragItem)
                          {
                              item.cRef = classRef
                          }
                          else
                          {
                              item.nodePath = Qt.binding(function() { return path })
                              item.isExpanded = Qt.binding(function() { return isExpanded })
                              item.nodeChildren = Qt.binding(function() { return childrenModel })
                              item.dropKeys = "function"
                          }
                      }
                      Connections
                      {
                          target: item
                          function onMouseEvent(type, iID, iType, qItem, mouseMods)
                          {
                              //console.log("Got a mouse event in Function Manager: " + type)
                              switch (type)
                              {
                                case App.Pressed:
                                    var posnInWindow = qItem.mapToItem(mainView, qItem.x, qItem.y)
                                    fDragItem.parent = mainView
                                    fDragItem.x = posnInWindow.x - (fDragItem.width / 4)
                                    fDragItem.y = posnInWindow.y - (fDragItem.height / 4)
                                    fDragItem.modifiers = mouseMods
                                break;
                                case App.Clicked:
                                    functionsListView.forceActiveFocus()
                                    if (qItem === item)
                                    {
                                        model.isSelected = (mouseMods & Qt.ControlModifier) ? 2 : 1
                                        if (model.hasChildren)
                                            model.isExpanded = item.isExpanded
                                    }
                                    if (qItem.itemType === App.FunctionDragItem)
                                        functionManager.selectFunctionID(iID, mouseMods & Qt.ControlModifier)
                                    else
                                        functionManager.selectFolder(qItem.nodePath, mouseMods & Qt.ControlModifier)
                                break;
                                case App.DoubleClicked:
                                    if (qItem === item && model.hasChildren)
                                        model.isExpanded = !model.isExpanded
                                    else if (allowEditing)
                                        loadFunctionEditor(iID, iType)
                                    else
                                        fmContainer.doubleClicked(iID, iType)
                                break;
                                case App.DragStarted:
                                    if (qItem === item && !model.isSelected)
                                    {
                                        model.isSelected = 1
                                        // invalidate the modifiers to force a single selection
                                        mouseMods = -1
                                    }

                                    if (mouseMods === -1)
                                        functionManager.selectFunctionID(iID, false)

                                    fDragItem.itemsList = functionManager.selectedFunctionsID()
                                    fDragItem.itemLabel = qItem.textLabel
                                    if (qItem.hasOwnProperty("itemIcon"))
                                        fDragItem.itemIcon = qItem.itemIcon
                                    else
                                        fDragItem.itemIcon = ""
                                    functionsListView.dragActive = true
                                    UISettings.internalDragActive = true
                                break;
                                case App.DragFinished:
                                    fDragItem.Drag.drop()
                                    fDragItem.parent = functionsListView
                                    fDragItem.x = 0
                                    fDragItem.y = 0
                                    functionsListView.dragActive = false
                                    UISettings.internalDragActive = false
                                break;
                              }
                          }
                      }
                      Connections
                      {
                          ignoreUnknownSignals: true
                          target: item
                          function onPathChanged(oldPath, newPath)
                          {
                              functionManager.setFolderPath(oldPath, newPath, true)
                          }
                      }
                      Connections
                      {
                          ignoreUnknownSignals: true
                          target: item
                          function onItemsDropped(path)
                          {
                              functionManager.moveFunctions(path)
                          }
                      }
                  } // Loader
              } // Component
              ScrollBar.vertical: CustomScrollBar { id: fMgrScrollBar }

              // "deselection" mouse area
              MouseArea
              {
                  y: functionsListView.contentHeight
                  height: Math.max(parent.height - functionsListView.contentHeight, 0)
                  width: parent.width

                  onClicked:
                  {
                      functionManager.selectFunctionID(-1, 0)
                      functionManager.selectFolder("", 0)
                  }
              }

              GenericMultiDragItem
              {
                  id: fDragItem

                  property bool fromFunctionManager: true

                  visible: functionsListView.dragActive

                  Drag.active: functionsListView.dragActive
                  Drag.source: fDragItem
                  Drag.keys: [ "function" ]

                  function itemDropped(id, name)
                  {
                      var path = functionManager.functionPath(id)
                      functionManager.moveFunctions(path)
                  }

                  onItemsListChanged:
                  {
                      console.log("Items in list: " + itemsList.length)
                      if (itemsList.length)
                      {
                          var funcRef = functionManager.getFunction(itemsList[0])
                          itemLabel = funcRef.name
                          itemIcon = functionManager.functionIcon(funcRef.type)
                      }
                  }
              }
      } // ListView

    } // ColumnLayout
}
