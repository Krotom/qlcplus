/*
  Q Light Controller Plus
  UISettings.qml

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

pragma Singleton

import QtQuick

QtObject
{
    property string robotoFontName: "Roboto Condensed"
    property string fontAwesomeFontName: "Font Awesome 7 Free"

    property real scalingFactor: 1.0

    /* Colors */
    property color bgStronger:      "#0C0E11"
    property color bgStrong:        "#13171C"
    property color bgMedium:        "#1B2027"
    property color bgControl:       "#262D36"
    property color bgLight:         "#343D49"
    property color bgLighter:       "#4A5666"
    property color bgFixtureOdd:    "#161C19"
    property color bgFixtureEven:   "#161A1F"

    property color fgMain:          "#E8ECF1"
    property color fgMedium:        "#8E98A6"
    property color fgLight:         "#AEB7C3"

    property color sectionHeader:     "#1D2B40"
    property color sectionHeaderDiv:  "#141D2B"
    property color highlight:         "#3EA6FF"
    property color highlightPressed:  "#1F6FBF"
    property color hover:             "#5B6B80"
    property color selection:         "#FFB020"
    property color activeDropArea:    "#2FD68B"
    property color borderColorDark:   "#07090B"

    property color toolbarStartMain:  "#13171C"
    property color toolbarStartSub:   "#13171C"
    property color toolbarEnd:        "#13171C"
    property color toolbarHoverStart: "#262D36"
    property color toolbarHoverEnd:   "#262D36"

    property color toolbarSelectionMain: "#3EA6FF"
    property color toolbarSelectionSub:  "#3EA6FF"

    /* Output state colors, shared by the Virtual Console and the web UI (see DESIGN.md) */
    property color liveColor:       "#2FD68B"
    property color soloColor:       "#FFB020"
    property color cutColor:        "#FF4D5E"
    property color onFillColor:     "#07090B"
    property color lineColor:       "#2A313B"
    property color hoverFill:       "#1F262E"
    property color selectionFill:   "#2E3EA6FF"

    /* Show the mute / solo buttons on every widget, not only on hover (touch screens) */
    property bool vcMuteControlsPinned: false

    /* Sizes */
    property real controlRadius:    4
    property real rowHeight:        Math.max(36, listItemHeight * 1.25)
    property int  textSizeDefault:  screenPixelDensity * scalingFactor * 4.5
    property real iconSizeDefault:  screenPixelDensity * scalingFactor * 10 // more or less the size of a finger
    property real iconSizeMedium:   screenPixelDensity * scalingFactor * 8
    property real listItemHeight:   screenPixelDensity * scalingFactor * 7
    property real mediumItemHeight: screenPixelDensity * scalingFactor * 15
    property real bigItemHeight:    screenPixelDensity * scalingFactor * 25
    property real scrollBarWidth:   screenPixelDensity * scalingFactor * 6
    property real sidePanelWidth:   screenPixelDensity * scalingFactor * 50

    /* Persisted Simple Desk channel view scroll position, as the index of the
       first visible channel (survives context changes) */
    property int simpleDeskScrollIndex: 0

    /* True while an in-app QML drag (channels, functions, fixtures, VC
       widgets...) is in progress anywhere in the UI. MainView's full-window
       fileDropArea (used for OS file drag & drop) watches this to get out of
       the way: being a high z, full-window overlay, it would otherwise
       always win Qt's drag hit test over any nested DropArea underneath it
       and starve it of position updates, regardless of "keys" filtering. */
    property bool internalDragActive: false

    /* Channel properties column widths */
    property real chPropsModesWidth: bigItemHeight * 1.2
    property real chPropsFlagsWidth: bigItemHeight * 1.3
    property real chPropsCanFadeWidth: bigItemHeight * 0.7
    property real chPropsPrecedenceWidth: bigItemHeight * 1.2
    property real chPropsModifierWidth: bigItemHeight
}
