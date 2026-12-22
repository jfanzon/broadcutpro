using System;
using System.Diagnostics;
using System.IO;
using System.Net;
using System.Threading;
using System.Windows.Forms;

class Launcher {
 [STAThread] static void Main() {
  string root=AppDomain.CurrentDomain.BaseDirectory;
  bool first;
  using(var mutex=new Mutex(true,"Local\\BroadCutProEditor",out first)) {
   if(!first) { MessageBox.Show("BroadCut Pro is already running."); return; }
   Process server=null;
   try {
    var start=new ProcessStartInfo(Path.Combine(root,"node.exe"),"--require \"./build-stamp.cjs\" \"server.js\"");
    start.WorkingDirectory=root; start.UseShellExecute=false; start.CreateNoWindow=true;
    start.EnvironmentVariables["HOSTNAME"]="127.0.0.1"; start.EnvironmentVariables["PORT"]="3210";
    start.EnvironmentVariables["NEXT_PUBLIC_MARBLE_API_URL"]="http://localhost:3000";
    start.EnvironmentVariables["DATABASE_URL"]="postgres://localhost:5432/broadcut";
    start.EnvironmentVariables["BETTER_AUTH_SECRET"]="local-unused-placeholder";
    start.EnvironmentVariables["UPSTASH_REDIS_REST_URL"]="http://localhost:3000";
    start.EnvironmentVariables["UPSTASH_REDIS_REST_TOKEN"]="local";
    start.EnvironmentVariables["MARBLE_WORKSPACE_KEY"]="local";
    start.EnvironmentVariables["FREESOUND_CLIENT_ID"]="local";
    start.EnvironmentVariables["FREESOUND_API_KEY"]="local";
    server=Process.Start(start);
    bool ready=false;
    for(int i=0;i<120;i++) {
     if(server.HasExited) break;
     try {
      var request=(HttpWebRequest)WebRequest.Create("http://127.0.0.1:3210/projects");
      request.Timeout=1000;
      using(var response=request.GetResponse()) { ready=true; break; }
     } catch(WebException) { Thread.Sleep(500); }
    }
    if(!ready) throw new Exception("The local editor could not start. Check that port 3210 is available.");
    string edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFilesX86),"Microsoft\\Edge\\Application\\msedge.exe");
    if(!File.Exists(edge)) edge=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ProgramFiles),"Microsoft\\Edge\\Application\\msedge.exe");
    if(!File.Exists(edge)) throw new Exception("Microsoft Edge is required for the desktop window.");
    string profile=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"BroadCutPro","Profile");
    var browser=new ProcessStartInfo(edge,"--user-data-dir=\""+profile+"\" --app=http://127.0.0.1:3210/projects");
    browser.UseShellExecute=false;
    using(var window=Process.Start(browser)) window.WaitForExit();
   } catch(Exception ex) { MessageBox.Show(ex.Message,"BroadCut Pro"); }
   finally { if(server!=null) { try { if(!server.HasExited) server.Kill(); } catch {} server.Dispose(); } }
  }
 }
}
