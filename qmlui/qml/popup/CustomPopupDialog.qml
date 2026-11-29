/*
  Q Light Controller Plus
  CustomPopupDialog.qml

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
import QtQuick.Controls.Basic

import "."

Dialog
{
    id: control
    anchors.centerIn: parent
    width: Math.max(UISettings.bigItemHeight * 8, mainView.width / 3)
    parent: mainView

    modal: true
    closePolicy: Popup.CloseOnEscape
    title: ""
    standardButtons: Dialog.Ok | Dialog.Cancel
    onVisibleChanged: mainView.setDimScreen(visible)

    property string message: ""

    /** Optional list of lines shown under the message, in a scrolling list: what is about to be lost, for example.
     *  Lines starting with Added / Removed / Changed are coloured. */
    property var details: []
    property string detailsTitle: qsTr("What changed since the last save")
    /* header strip height, shared by the title and the button bar */
    readonly property real stripHeight: Math.max(40, UISettings.iconSizeDefault * 0.9)

    signal clicked(int role)

    function setButtonStatus(index, status)
    {
        buttonBoxControl.itemAt(index).enabled = status
    }

    header:
        Rectangle
        {
            visible: control.title !== ""
            implicitHeight: control.title !== "" ? control.stripHeight : 0
            color: UISettings.bgControl
            radius: UISettings.controlRadius * 2

            // square off the bottom corners: only the top ones are rounded
            Rectangle
            {
                anchors.bottom: parent.bottom
                width: parent.width
                height: parent.radius
                color: parent.color
            }
            Rectangle
            {
                anchors.bottom: parent.bottom
                width: parent.width
                height: 1
                color: UISettings.lineColor
            }

            Label
            {
                anchors.fill: parent
                anchors.leftMargin: 16
                anchors.rightMargin: 16
                text: control.title
                color: UISettings.fgMain
                elide: Label.ElideRight
                verticalAlignment: Text.AlignVCenter
                font.family: UISettings.robotoFontName
                font.pixelSize: UISettings.textSizeDefault * 1.1
                font.bold: true
            }
        }

    background:
        Rectangle
        {
            color: UISettings.bgStrong
            border.color: UISettings.bgLighter
            border.width: 1
            radius: UISettings.controlRadius * 2

            focus: true
            Keys.onPressed: (event) =>
            {
                if (event.key === Qt.Key_Return || event.key === Qt.Key_Enter)
                {
                    control.accept()
                    event.accepted = true
                }
            }
        }

    contentItem:
        Item
        {
            // the message alone is centred; with a list of details it sits on top of the list
            // with details: the message, the title of the list and the list as tall as it is, up to about half the window
            implicitHeight: control.details.length ? messageText.implicitHeight + 40 + Math.min(detailsList.contentHeight + 14, mainView.height * 0.45)
                                                    : messageText.implicitHeight

            Text
            {
                id: messageText
                visible: message
                anchors.centerIn: control.details.length ? undefined : parent
                anchors.top: control.details.length ? parent.top : undefined
                anchors.horizontalCenter: parent.horizontalCenter
                width: parent.width
                padding: 16
                font.family: UISettings.robotoFontName
                font.pixelSize: UISettings.textSizeDefault
                color: UISettings.fgMain
                horizontalAlignment: Text.AlignHCenter
                verticalAlignment: Text.AlignVCenter
                wrapMode: Text.Wrap
                text: message
            }

            Column
            {
                visible: control.details.length > 0
                anchors.top: messageText.visible ? messageText.bottom : parent.top
                anchors.topMargin: messageText.visible ? -6 : 0
                anchors.bottom: parent.bottom
                anchors.left: parent.left
                anchors.right: parent.right
                anchors.leftMargin: 16
                anchors.rightMargin: 16
                anchors.bottomMargin: 8
                spacing: 6

                Label
                {
                    width: parent.width
                    text: control.detailsTitle
                    color: UISettings.fgMedium
                    font.family: UISettings.robotoFontName
                    font.pixelSize: UISettings.textSizeDefault * 0.85
                    font.bold: true
                }

                Rectangle
                {
                    width: parent.width
                    height: parent.height - y
                    radius: UISettings.controlRadius
                    color: UISettings.bgControl
                    border.width: 1
                    border.color: UISettings.lineColor

                    ListView
                    {
                        id: detailsList
                        anchors.fill: parent
                        anchors.margins: 6
                        clip: true
                        model: control.details
                        spacing: 2
                        boundsBehavior: Flickable.StopAtBounds
                        ScrollBar.vertical: ScrollBar { policy: ScrollBar.AsNeeded }

                        delegate:
                            Label
                            {
                                width: detailsList.width - 10
                                text: modelData
                                wrapMode: Text.Wrap
                                font.family: UISettings.robotoFontName
                                font.pixelSize: UISettings.textSizeDefault * 0.9
                                color: modelData.indexOf("Added") === 0 ? UISettings.liveColor :
                                       modelData.indexOf("Removed") === 0 ? UISettings.cutColor : UISettings.fgMain
                            }
                    }
                }
            }
        }

    footer:
        DialogButtonBox
        {
            id: buttonBoxControl
            visible: count > 0
            alignment: Qt.AlignRight
            spacing: 8
            padding: 10
            leftPadding: 16
            rightPadding: 16

            contentItem.implicitHeight: control.stripHeight * 0.8

            onClicked: function(button)
            {
                var role = button.DialogButtonBox.buttonRole
                if (role === DialogButtonBox.YesRole)
                    control.clicked(Dialog.Yes)
                else if (role === DialogButtonBox.NoRole)
                    control.clicked(Dialog.No)
                else if (role === DialogButtonBox.AcceptRole)
                    control.clicked(Dialog.Ok)
                else if (role === DialogButtonBox.ApplyRole)
                    control.clicked(Dialog.Apply)
                else if (role === DialogButtonBox.RejectRole)
                    control.clicked(Dialog.Cancel)
            }

            background:
                Rectangle
                {
                    color: UISettings.bgStrong
                    radius: UISettings.controlRadius * 2

                    Rectangle
                    {
                        anchors.top: parent.top
                        width: parent.width
                        height: parent.radius
                        color: parent.color
                    }
                    Rectangle
                    {
                        anchors.top: parent.top
                        width: parent.width
                        height: 1
                        color: UISettings.lineColor
                    }
                }

            delegate:
                Button
                {
                    id: buttonControl
                    implicitWidth: Math.max(UISettings.bigItemHeight * 1.6, buttonLabel.implicitWidth + 32)

                    // accept / yes / apply are the primary action of the dialog
                    readonly property bool primary: DialogButtonBox.buttonRole === DialogButtonBox.AcceptRole ||
                                                    DialogButtonBox.buttonRole === DialogButtonBox.YesRole ||
                                                    DialogButtonBox.buttonRole === DialogButtonBox.ApplyRole

                    hoverEnabled: true

                    contentItem:
                        Text
                        {
                            id: buttonLabel
                            text: buttonControl.text
                            font.family: UISettings.robotoFontName
                            font.pixelSize: UISettings.textSizeDefault
                            font.bold: buttonControl.primary
                            opacity: enabled ? 1.0 : 0.35
                            color: buttonControl.primary ? UISettings.onFillColor : UISettings.fgMain
                            horizontalAlignment: Text.AlignHCenter
                            verticalAlignment: Text.AlignVCenter
                            elide: Text.ElideRight
                        }

                    background:
                        Rectangle
                        {
                            radius: UISettings.controlRadius
                            opacity: enabled ? 1 : 0.35
                            color: buttonControl.primary
                                   ? (buttonControl.down ? UISettings.highlightPressed : (buttonControl.hovered ? Qt.lighter(UISettings.highlight, 1.15) : UISettings.highlight))
                                   : (buttonControl.down ? UISettings.bgLighter : (buttonControl.hovered ? UISettings.bgLight : UISettings.bgControl))
                            border.color: buttonControl.primary ? "transparent" : UISettings.lineColor
                            border.width: 1
                        }
                }
        }
}
