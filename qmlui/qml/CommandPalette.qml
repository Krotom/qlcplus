/*
  Q Light Controller Plus
  CommandPalette.qml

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

/* Ctrl+K command palette: one filter field to jump to a view, run an action, start/stop a function
   or find a fixture. The owner provides `views` (list of {title, run}) and `actions` (same shape). */
Item
{
    id: paletteRoot
    anchors.fill: parent
    visible: false
    z: 120

    property var views: []
    property var actions: []
    property var entries: []
    property var results: []

    signal fixtureRequested(string name)

    function open()
    {
        buildEntries()
        filterField.text = ""
        applyFilter("")
        visible = true
        filterField.forceActiveFocus()
    }

    function close()
    {
        visible = false
    }

    function buildEntries()
    {
        var list = []
        for (var v = 0; v < views.length; v++)
            list.push({ kind: qsTr("View"), glyph: views[v].glyph || FontAwesome.fa_table_cells, title: views[v].title, sub: "", run: views[v].run })
        for (var a = 0; a < actions.length; a++)
            list.push({ kind: qsTr("Action"), glyph: FontAwesome.fa_bolt, title: actions[a].title, sub: actions[a].sub || "", run: actions[a].run })

        var funcs = qlcplus.functionsBrief()
        for (var i = 0; i < funcs.length; i++)
        {
            var f = funcs[i]
            list.push({ kind: qsTr("Function"), glyph: f.running ? FontAwesome.fa_stop : FontAwesome.fa_play,
                        title: f.name, sub: f.type + (f.path ? "  ·  " + f.path : "") + (f.running ? "  ·  " + qsTr("running") : ""),
                        running: f.running, fid: f.id, run: null })
        }

        var fxs = qlcplus.fixturesBrief()
        for (var j = 0; j < fxs.length; j++)
        {
            var fx = fxs[j]
            list.push({ kind: qsTr("Fixture"), glyph: FontAwesome.fa_lightbulb, title: fx.name,
                        sub: qsTr("Universe %1, channels %2 - %3").arg(fx.universe).arg(fx.address).arg(fx.address + fx.channels - 1),
                        fixtureName: fx.name, run: null })
        }
        entries = list
    }

    function applyFilter(text)
    {
        var words = text.toLowerCase().split(/\s+/).filter(function (w) { return w.length > 0 })
        var out = []
        for (var i = 0; i < entries.length && out.length < 60; i++)
        {
            var e = entries[i]
            var hay = (e.kind + " " + e.title + " " + e.sub).toLowerCase()
            var ok = true
            for (var w = 0; w < words.length; w++)
            {
                if (hay.indexOf(words[w]) < 0) { ok = false; break }
            }
            if (ok)
                out.push(e)
        }
        results = out
        resultsView.currentIndex = out.length ? 0 : -1
    }

    function runCurrent()
    {
        var idx = resultsView.currentIndex
        if (idx < 0 || idx >= results.length)
            return
        var e = results[idx]
        close()
        if (e.fid !== undefined)
            qlcplus.toggleFunction(e.fid)
        else if (e.fixtureName !== undefined)
            fixtureRequested(e.fixtureName)
        else if (e.run)
            e.run()
    }

    // dim background, click to dismiss
    Rectangle
    {
        anchors.fill: parent
        color: Qt.rgba(0, 0, 0, 0.55)

        MouseArea { anchors.fill: parent; onClicked: paletteRoot.close() }
    }

    Rectangle
    {
        id: panel
        width: Math.min(parent.width - 40, UISettings.bigItemHeight * 7)
        x: (parent.width - width) / 2
        y: Math.max(UISettings.iconSizeDefault * 2, parent.height * 0.12)
        height: filterBar.height + Math.max(UISettings.rowHeight, Math.min(resultsView.contentHeight, UISettings.rowHeight * 10)) + 2
        color: UISettings.bgStrong
        radius: UISettings.controlRadius * 2
        border.width: 1
        border.color: UISettings.bgLighter
        clip: true

        Rectangle
        {
            id: filterBar
            width: parent.width
            height: UISettings.iconSizeDefault * 1.1
            color: UISettings.bgMedium

            Text
            {
                id: searchGlyph
                x: 14
                anchors.verticalCenter: parent.verticalCenter
                font.family: UISettings.fontAwesomeFontName
                font.pixelSize: UISettings.textSizeDefault * 1.1
                color: UISettings.fgMedium
                text: FontAwesome.fa_magnifying_glass
            }

            TextInput
            {
                id: filterField
                x: searchGlyph.x + searchGlyph.width + 12
                width: parent.width - x - 14
                anchors.verticalCenter: parent.verticalCenter
                font.family: UISettings.robotoFontName
                font.pixelSize: UISettings.textSizeDefault * 1.15
                color: UISettings.fgMain
                selectByMouse: true
                clip: true

                onTextChanged: paletteRoot.applyFilter(text)

                Text
                {
                    visible: filterField.text === ""
                    anchors.verticalCenter: parent.verticalCenter
                    font: filterField.font
                    color: UISettings.fgMedium
                    text: qsTr("Jump to a view, run a function, find a fixture...")
                }

                Keys.onDownPressed: if (resultsView.currentIndex < results.length - 1) resultsView.currentIndex++
                Keys.onUpPressed: if (resultsView.currentIndex > 0) resultsView.currentIndex--
                Keys.onReturnPressed: paletteRoot.runCurrent()
                Keys.onEnterPressed: paletteRoot.runCurrent()
                Keys.onEscapePressed: paletteRoot.close()
            }

            Rectangle { y: parent.height - 1; width: parent.width; height: 1; color: UISettings.lineColor }
        }

        ListView
        {
            id: resultsView
            y: filterBar.height
            width: parent.width
            height: parent.height - y
            model: paletteRoot.results
            clip: true
            currentIndex: -1
            boundsBehavior: Flickable.StopAtBounds
            highlightFollowsCurrentItem: true
            highlightMoveDuration: 0

            delegate: Rectangle
            {
                width: resultsView.width
                height: UISettings.rowHeight
                color: ListView.isCurrentItem ? UISettings.selectionFill : (rowMouse.containsMouse ? UISettings.hoverFill : "transparent")

                Rectangle
                {
                    visible: parent.ListView.isCurrentItem
                    width: 3
                    height: parent.height
                    color: UISettings.highlight
                }

                Text
                {
                    x: 16
                    width: UISettings.iconSizeDefault * 0.6
                    anchors.verticalCenter: parent.verticalCenter
                    horizontalAlignment: Text.AlignHCenter
                    font.family: UISettings.fontAwesomeFontName
                    font.pixelSize: UISettings.textSizeDefault
                    color: modelData.running ? UISettings.liveColor : UISettings.fgMedium
                    text: modelData.glyph
                }

                Text
                {
                    x: 16 + UISettings.iconSizeDefault * 0.6 + 12
                    width: parent.width * 0.5 - x
                    anchors.verticalCenter: parent.verticalCenter
                    elide: Text.ElideRight
                    font.family: UISettings.robotoFontName
                    font.pixelSize: UISettings.textSizeDefault
                    color: UISettings.fgMain
                    text: modelData.title
                }

                Text
                {
                    x: parent.width * 0.5
                    width: parent.width * 0.5 - kindText.width - 28
                    anchors.verticalCenter: parent.verticalCenter
                    elide: Text.ElideRight
                    font.family: UISettings.robotoFontName
                    font.pixelSize: UISettings.textSizeDefault * 0.85
                    color: UISettings.fgMedium
                    text: modelData.sub
                }

                Text
                {
                    id: kindText
                    anchors.right: parent.right
                    anchors.rightMargin: 14
                    anchors.verticalCenter: parent.verticalCenter
                    font.family: UISettings.robotoFontName
                    font.pixelSize: UISettings.textSizeDefault * 0.75
                    font.bold: true
                    color: UISettings.fgMedium
                    text: modelData.kind.toUpperCase()
                }

                MouseArea
                {
                    id: rowMouse
                    anchors.fill: parent
                    hoverEnabled: true
                    onEntered: resultsView.currentIndex = index
                    onClicked: { resultsView.currentIndex = index; paletteRoot.runCurrent() }
                }
            }

            Text
            {
                visible: paletteRoot.results.length === 0
                anchors.centerIn: parent
                font.family: UISettings.robotoFontName
                font.pixelSize: UISettings.textSizeDefault
                color: UISettings.fgMedium
                text: qsTr("Nothing matches")
            }
        }
    }
}
