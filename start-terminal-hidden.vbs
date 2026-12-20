' IRIDIUM663 Quant Lab - start the server with NO visible window.
'
' Double-click: starts the server in the background (if it is not already running)
'               and opens http://localhost:3000 in your browser.
' With argument "silent" (used for Windows startup): starts the server only.
'
' Output and errors are written to data\server.log
' To stop the server, run stop-terminal.bat

Option Explicit

Dim fso, sh, dir, rc
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")

dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir

' First-run guard: packages and the production build must exist.
If Not fso.FolderExists(dir & "\node_modules") Or Not fso.FolderExists(dir & "\dist") Then
  MsgBox "First run detected." & vbCrLf & vbCrLf & _
         "Double-click install-and-start-windows.bat once to install and build." & vbCrLf & _
         "After that, this hidden launcher will work.", vbInformation, "IRIDIUM663 Quant Lab"
  WScript.Quit
End If

' Is something already listening on port 3000? (exit code 0 = yes)
rc = sh.Run("cmd /c netstat -ano | findstr "":3000"" | findstr ""LISTENING"" >nul", 0, True)

If rc <> 0 Then
  ' Not running: start it hidden (window style 0), appending output to data\server.log
  If Not fso.FolderExists(dir & "\data") Then fso.CreateFolder dir & "\data"
  sh.Run "cmd /c set NODE_ENV=production&& npx tsx server.ts >> data\server.log 2>&1", 0, False
  WScript.Sleep 4000
End If

If WScript.Arguments.Count = 0 Then
  sh.Run "http://localhost:3000"
End If
