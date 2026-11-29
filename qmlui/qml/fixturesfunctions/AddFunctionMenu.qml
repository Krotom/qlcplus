/*
  Q Light Controller Plus
  AddFunctionMenu.qml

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
import QtQuick.Controls

import org.qlcplus.classes 1.0
import "."

Popup
{
    id: menuRoot
    padding: 0

    signal entryClicked(int fType)

    background:
        Rectangle
        {
            color: UISettings.bgMedium
        }

    Column
    {
        id: addFuncMenuEntries
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_folder
            entryText: qsTr("New folder")
            onClicked:
            {
                menuRoot.requestFolder()
                menuRoot.close()
            }
        }

        ContextMenuEntry
        {
            faSource: FontAwesome.fa_image
            entryText: qsTr("New Scene")
            onClicked: entryClicked(QLCFunction.SceneType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_arrows_rotate
            entryText: qsTr("New Chaser")
            onClicked: entryClicked(QLCFunction.ChaserType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_list_ol
            entryText: qsTr("New Sequence")
            onClicked: entryClicked(QLCFunction.SequenceType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_wave_square
            entryText: qsTr("New EFX")
            onClicked: entryClicked(QLCFunction.EFXType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_layer_group
            entryText: qsTr("New Collection")
            onClicked: entryClicked(QLCFunction.CollectionType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_table_cells
            entryText: qsTr("New RGB Matrix")
            onClicked: entryClicked(QLCFunction.RGBMatrixType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_film
            entryText: qsTr("New Show")
            onClicked: entryClicked(QLCFunction.ShowType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_code
            entryText: qsTr("New Script")
            onClicked: entryClicked(QLCFunction.ScriptType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_music
            entryText: qsTr("New Audio")
            onClicked: entryClicked(QLCFunction.AudioType)
        }
        ContextMenuEntry
        {
            faSource: FontAwesome.fa_video
            entryText: qsTr("New Video")
            onClicked: entryClicked(QLCFunction.VideoType)
        }
    }
}
