' IRIDIUM663 TERMINAL - create the desktop shortcut
' Double-click this ONCE (from inside your project folder). It puts an
' "IRIDIUM663 TERMINAL" icon on your desktop that starts the server and opens the app.

Option Explicit

Dim fso, sh, dir, desktop, lnk, iconPath

Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)

If Not fso.FileExists(dir & "\launch-iridium663.vbs") Then
  MsgBox "launch-iridium663.vbs was not found next to this script." & vbCrLf & _
         "Copy all the launcher files into your project folder first.", vbExclamation, "IRIDIUM663 TERMINAL"
  WScript.Quit
End If

desktop = sh.SpecialFolders("Desktop")
' Remove the shortcut from the previous version (same name we created before), if present
If fso.FileExists(desktop & "\IRIDIUM663.lnk") Then fso.DeleteFile desktop & "\IRIDIUM663.lnk", True
Set lnk = sh.CreateShortcut(desktop & "\IRIDIUM663 TERMINAL.lnk")
lnk.TargetPath = "wscript.exe"
lnk.Arguments = """" & dir & "\launch-iridium663.vbs"""
lnk.WorkingDirectory = dir
lnk.Description = "Start the IRIDIUM663 TERMINAL server and open the terminal"
lnk.WindowStyle = 7

iconPath = dir & "\iridium663.ico"
If fso.FileExists(iconPath) Then
  lnk.IconLocation = iconPath
End If

lnk.Save

MsgBox "Done. An IRIDIUM663 TERMINAL shortcut was added to your desktop." & vbCrLf & vbCrLf & _
       "You can right-click it and choose Pin to taskbar or Pin to Start.", vbInformation, "IRIDIUM663 TERMINAL"
