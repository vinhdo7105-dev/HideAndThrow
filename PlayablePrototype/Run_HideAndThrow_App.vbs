Set fso = CreateObject("Scripting.FileSystemObject")
Set shell = CreateObject("WScript.Shell")
protoDir = fso.GetParentFolderName(WScript.ScriptFullName)
pythonw = "G:\VK Tools\Python-3.10.5 x64\App\Python\pythonw.exe"
If Not fso.FileExists(pythonw) Then pythonw = "pythonw"
appScript = protoDir & "\desktop_app.pyw"
shell.CurrentDirectory = protoDir
shell.Run """" & pythonw & """ """ & appScript & """", 0, False
