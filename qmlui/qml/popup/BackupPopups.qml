/*
  Q Light Controller Plus
  BackupPopups.qml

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

/* The dialogs of the project safety features, in one place:
     - the restore dialog (opened from the Actions menu)
     - "the project could not be saved"
     - "a more recent automatic save was found" (Recover / Ignore) */
QtObject
{
    id: backupPopups

    function openRestore()
    {
        restoreDialog.open()
    }

    property PopupRestoreBackup restoreDialog: PopupRestoreBackup { }

    property CustomPopupDialog saveErrorDialog: CustomPopupDialog
    {
        width: mainView.width / 2
        title: qsTr("The project was not saved")
        standardButtons: Dialog.Ok
    }

    property CustomPopupDialog recoverDialog: CustomPopupDialog
    {
        id: recover
        width: mainView.width / 2
        title: qsTr("Unsaved work was found")
        standardButtons: Dialog.Ok | Dialog.Cancel

        property string autosaveFile: ""

        Component.onCompleted:
        {
            standardButton(Dialog.Ok).text = qsTr("Recover")
            standardButton(Dialog.Cancel).text = qsTr("Ignore")
        }

        onClicked: function(role)
        {
            if (role === Dialog.Ok)
                qlcplus.recoverAutosave(autosaveFile)
        }
    }

    property Connections appConnections: Connections
    {
        target: qlcplus

        function onSaveFailed(fileName, reason)
        {
            saveErrorDialog.message = reason
            saveErrorDialog.open()
        }

        function onAutosaveRecoveryAvailable(projectFile, autosaveFile, when)
        {
            recoverDialog.autosaveFile = autosaveFile
            recoverDialog.message = qsTr("An automatic save of this project made on %1 is newer than the project file.\n"
                                       + "It is probably what you had open when QLC+ stopped. Recover it? The project file on disk is only replaced when you save.").arg(when)
            recoverDialog.open()
        }
    }
}
