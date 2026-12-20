' IRIDIUM663 TERMINAL - ONE-CLICK LAUNCHER
'
'   Click  -> starts the server hidden, then opens the terminal in its own app window
'   Close  -> when you close that app window, the server is stopped automatically
'
' Needs start-terminal-hidden.vbs in the same folder.
' Server output / errors: data\server.log     Manual stop: stop-terminal.bat
'
' NOTE: the app window uses its OWN browser profile (folder IRIDIUM663-App in
' %LocalAppData%). That is what lets this script notice when the window is closed.
' The first time, unlock the terminal / sign in again; after that it is remembered.

Option Explicit

' ---- Settings ------------------------------------------------------------
Const PREFERRED_BROWSER = "chrome"   ' "chrome" or "edge"
Const APP_URL = "http://localhost:3000"
Const SERVER_PORT = "3000"
Const MAX_WAIT_SECONDS = 60
Const PROFILE_NAME = "IRIDIUM663-App"
Const STOP_SERVER_ON_CLOSE = True    ' False = leave the server running after you close the window
' --------------------------------------------------------------------------

Dim fso, sh, dir, profileDir, startedServer
Set fso = CreateObject("Scripting.FileSystemObject")
Set sh = CreateObject("WScript.Shell")
dir = fso.GetParentFolderName(WScript.ScriptFullName)
sh.CurrentDirectory = dir
profileDir = sh.ExpandEnvironmentStrings("%LocalAppData%") & "\" & PROFILE_NAME

Function ServerIsUp()
  Dim rc
  rc = sh.Run("cmd /c netstat -ano | findstr "":" & SERVER_PORT & """ | findstr ""LISTENING"" >nul", 0, True)
  ServerIsUp = (rc = 0)
End Function

Function FindExe(paths)
  Dim q, expanded
  FindExe = ""
  For Each q In paths
    expanded = sh.ExpandEnvironmentStrings(q)
    If fso.FileExists(expanded) Then
      FindExe = expanded
      Exit Function
    End If
  Next
End Function

' Number of browser processes that belong to the dedicated app profile.
' Returns -1 if Windows would not let us look (then we never stop the server).
Function AppProcessCount()
  Dim wmi, procs
  On Error Resume Next
  Set wmi = GetObject("winmgmts:\\.\root\cimv2")
  Set procs = wmi.ExecQuery("SELECT ProcessId FROM Win32_Process WHERE (Name='chrome.exe' OR Name='msedge.exe') AND CommandLine LIKE '%" & PROFILE_NAME & "%'")
  AppProcessCount = procs.Count
  If Err.Number <> 0 Then
    AppProcessCount = -1
    Err.Clear
  End If
End Function

' Stops whatever is listening on the server port (the hidden Node server).
Sub StopServer()
  Dim tmp, ts, line, parts, pid
  tmp = sh.ExpandEnvironmentStrings("%TEMP%") & "\iridium663_netstat.txt"
  sh.Run "cmd /c netstat -ano | findstr "":" & SERVER_PORT & """ | findstr ""LISTENING"" > """ & tmp & """", 0, True
  If Not fso.FileExists(tmp) Then Exit Sub
  Set ts = fso.OpenTextFile(tmp, 1)
  Do While Not ts.AtEndOfStream
    line = Trim(Replace(ts.ReadLine, vbTab, " "))
    If Len(line) > 0 Then
      parts = Split(line, " ")
      pid = parts(UBound(parts))
      If IsNumeric(pid) Then
        sh.Run "taskkill /PID " & pid & " /F /T", 0, True
      End If
    End If
  Loop
  ts.Close
  fso.DeleteFile tmp, True
End Sub

' Blocks until the app window's browser processes are gone (and stay gone for 3 seconds).
' Returns False if monitoring is not possible.
Function WaitForAppClose()
  Dim n
  WaitForAppClose = True
  Do
    Do
      WScript.Sleep 2000
      n = AppProcessCount()
      If n < 0 Then
        WaitForAppClose = False
        Exit Function
      End If
    Loop While n > 0
    WScript.Sleep 3000
    n = AppProcessCount()
    If n < 0 Then
      WaitForAppClose = False
      Exit Function
    End If
  Loop While n > 0
End Function

' --- Checks ---------------------------------------------------------------
If Not fso.FolderExists(dir & "\node_modules") Or Not fso.FolderExists(dir & "\dist") Then
  MsgBox "First run detected." & vbCrLf & vbCrLf & _
         "Double-click install-and-start-windows.bat once to install and build," & vbCrLf & _
         "then use this shortcut.", vbInformation, "IRIDIUM663 TERMINAL"
  WScript.Quit
End If

If Not fso.FileExists(dir & "\start-terminal-hidden.vbs") Then
  MsgBox "start-terminal-hidden.vbs was not found in:" & vbCrLf & dir, vbExclamation, "IRIDIUM663 TERMINAL"
  WScript.Quit
End If

' --- 1. Start the server (hidden) if needed -------------------------------
startedServer = False
If Not ServerIsUp() Then
  startedServer = True
  sh.Run "wscript.exe """ & dir & "\start-terminal-hidden.vbs"" silent", 0, True
End If

' --- 2. Wait until it is listening ----------------------------------------
Dim i, n
For i = 1 To MAX_WAIT_SECONDS * 2
  If ServerIsUp() Then Exit For
  WScript.Sleep 500
Next

If Not ServerIsUp() Then
  MsgBox "The server did not start within " & MAX_WAIT_SECONDS & " seconds." & vbCrLf & vbCrLf & _
         "Open data\server.log in the project folder to see what went wrong.", vbExclamation, "IRIDIUM663 TERMINAL"
  WScript.Quit
End If

' --- 3. Open the app window (own profile, so we can tell when it closes) ---
Dim chromeExe, edgeExe, exe
chromeExe = FindExe(Array( _
  "%ProgramFiles%\Google\Chrome\Application\chrome.exe", _
  "%ProgramFiles(x86)%\Google\Chrome\Application\chrome.exe", _
  "%LocalAppData%\Google\Chrome\Application\chrome.exe"))
edgeExe = FindExe(Array( _
  "%ProgramFiles(x86)%\Microsoft\Edge\Application\msedge.exe", _
  "%ProgramFiles%\Microsoft\Edge\Application\msedge.exe"))

If LCase(PREFERRED_BROWSER) = "edge" Then
  exe = edgeExe
  If exe = "" Then exe = chromeExe
Else
  exe = chromeExe
  If exe = "" Then exe = edgeExe
End If

If exe = "" Then
  ' No Chrome/Edge found: open the default browser. We cannot watch it, so the server keeps running.
  sh.Run APP_URL
  WScript.Quit
End If

sh.Run """" & exe & """ --user-data-dir=""" & profileDir & """ --app=" & APP_URL & " --no-first-run --no-default-browser-check --disable-background-mode", 1, False

' --- 4. Wait for the window to appear, then for it to close -----------------
Dim seen
seen = False
For i = 1 To 60
  n = AppProcessCount()
  If n < 0 Then WScript.Quit
  If n > 0 Then
    seen = True
    Exit For
  End If
  WScript.Sleep 500
Next

If Not seen Then
  If startedServer And STOP_SERVER_ON_CLOSE Then StopServer
  WScript.Quit
End If

If WaitForAppClose() Then
  If startedServer And STOP_SERVER_ON_CLOSE Then StopServer
End If
