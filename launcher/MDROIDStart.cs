using System;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Windows.Forms;
using System.IO;
using System.IO.Compression;
using System.Text;
using System.Threading;
using System.Diagnostics;
using System.Security.Cryptography;
using System.Net;
using System.Text.RegularExpressions;

class Splash : Form {
    int step; string message="Verificando componentes...";
    public Splash(){
        ClientSize=new Size(452,232);
        StartPosition=FormStartPosition.CenterScreen;
        FormBorderStyle=FormBorderStyle.None;
        BackColor=Color.FromArgb(15,20,24);
        Text="MDroid AI Studio";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        DoubleBuffered=true;
        AutoScaleMode=AutoScaleMode.None;
        TopMost=true;
    }
    public void Set(int n,string text){
        if(n>step)step=n;
        message=text;Invalidate();
    }
    protected override void OnPaint(PaintEventArgs e){
        Graphics g=e.Graphics;
        g.SmoothingMode=SmoothingMode.AntiAlias;
        g.TextRenderingHint=System.Drawing.Text.TextRenderingHint.ClearTypeGridFit;
        using(var title=new Font("Segoe UI",19,FontStyle.Bold))
        using(var normal=new Font("Segoe UI",10))
        using(var small=new Font("Segoe UI",9))
        using(var mute=new SolidBrush(Color.FromArgb(162,179,190)))
        using(var track=new SolidBrush(Color.FromArgb(42,55,61)))
        using(var accent=new SolidBrush(Color.FromArgb(100,230,190))){
          g.DrawIcon(Icon,new Rectangle(30,34,58,58));
          g.DrawString("MDroid AI Studio",title,Brushes.White,101,33);
          g.DrawString("MDroid Tech     /     Portable Edition",small,mute,105,71);
          g.DrawString(message,normal,Brushes.White,31,127);
          g.FillRectangle(track,33,159,386,5);
          g.FillRectangle(accent,33,159,386*step/100,5);
          g.DrawString("LOCAL    •    v0.2",small,mute,30,182);
          g.DrawString(step+"%",small,accent,378,182);
        }
    }
}
class Launcher {
 static string root=AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
 static string link,mode="start",logPath="Logs\\MDROIDStart.log";
 static bool quiet;
 static Splash screen;
 static object sync=new object();
 static int result=0;
 static string warning="";
 static string[] files={"Windows/node.exe","src/server.mjs","src/agent.mjs","src/workspace.mjs","src/images.mjs","src/workflow.mjs","src/desktop.mjs","src/engine.mjs","src/projects.mjs","src/download.mjs","src/storage.mjs","src/context.mjs","public/main.js","public/main.css","package.json","node_modules/node-llama-cpp/package.json","node_modules/diff/package.json","node_modules/@node-llama-cpp/win-x64/package.json"};
 static string Key(){
  using(var sha=SHA256.Create())return BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(root.ToLowerInvariant()))).Replace("-","").ToLowerInvariant().Substring(0,32);
 }
 static void Log(string s){
  lock(sync)try{File.AppendAllText(logPath,DateTime.Now.ToString("s")+" "+Regex.Replace(s,@"#[a-fA-F0-9-]{36}","#...")+Environment.NewLine);}catch{}
 }
 static void Show(int n,string msg){
  Log(n+"% "+msg);
  if(screen!=null&&!screen.IsDisposed)screen.BeginInvoke((Action)delegate{screen.Set(n,msg);});
 }
 static void Notice(string s,bool error){
  Log(s);
  if(!quiet)MessageBox.Show(s,"MDroid AI Studio",MessageBoxButtons.OK,error?MessageBoxIcon.Warning:MessageBoxIcon.Information,MessageBoxDefaultButton.Button1,MessageBoxOptions.DefaultDesktopOnly);
 }
 static void Hide(){
  if(screen!=null&&!screen.IsDisposed)screen.BeginInvoke((Action)delegate{screen.Hide();});
 }
 class Session{
  public int pid;
  public string origin,token;
  public string Send(string action){
   var req=(HttpWebRequest)WebRequest.Create(origin+"/"+action);
   req.Method="POST";req.ContentLength=0;req.AllowAutoRedirect=false;req.Proxy=null;
   req.Headers["x-md"]=token;req.Timeout=2500;req.ReadWriteTimeout=2500;
   using(var res=req.GetResponse())using(var reader=new StreamReader(res.GetResponseStream()))return reader.ReadToEnd();
  }
 }
 static Session Current(){
  try{
   var a=File.ReadAllLines(link);
   if(a.Length!=2||!Regex.IsMatch(a[1],@"^http://127\.0\.0\.1:[0-9]{1,5}/#[a-f0-9-]{36}$"))return null;
   var s=new Session{pid=int.Parse(a[0]),origin=a[1].Split('#')[0].TrimEnd('/'),token=a[1].Split('#')[1]};
   if(s.Send("window/check").StartsWith("{\"pid\":"+s.pid+","))return s;
  }catch{}
  return null;
 }
 static void Open(Session s){
  Show(100,"Abrindo MDroid AI Studio...");
  var status=s.Send("window/activate");
  if(mode!="background"&&!status.Contains("\"active\":true")){
    Process.Start(new ProcessStartInfo(s.origin+"/#"+s.token){UseShellExecute=true});
  }
  Hide();
  if(warning!="")Notice(warning,true);
 }
 static void Stop(Session s){
  if(s==null){Log("Nenhuma sessão registrada.");return;}
  Show(65,"Encerrando serviços...");
  s.Send("terminate");
  try{using(var p=Process.GetProcessById(s.pid)){
    if(!p.WaitForExit(95000))throw new Exception("O Studio ainda está finalizando uma operação. Aguarde antes de remover a unidade.");
  }}catch(ArgumentException){}
  Log("Sessão encerrada.");
 }
 static void Components(bool repair){
  foreach(string dir in "Backups Config Conversations Database Documents Engines Logs Memory Models Projects".Split(' '))Directory.CreateDirectory(dir);
  if(repair){
    Show(30,"Conferindo cópia de recuperação...");
    if(File.Exists("Windows/Recovery.zip")){
      using(var archive=ZipFile.OpenRead("Windows/Recovery.zip")){
        foreach(var entry in archive.Entries){
         string name=entry.FullName.Replace('\\','/');
         if(Array.IndexOf(files,name)<0||File.Exists(name))continue;
         Directory.CreateDirectory(Path.GetDirectoryName(Path.GetFullPath(name)));
         entry.ExtractToFile(name,false);
         Log("Restaurado "+name);
        }
      }
    }
  }
  foreach(string f in files)if(!File.Exists(f)||new FileInfo(f).Length==0)throw new Exception("Componente ausente ou vazio: "+f+". Execute MDROIDRepair.bat ou reponha o componente do pacote original.");
  if(repair){
    Show(75,"Testando Node, SQLite e bibliotecas...");
    var check=StartInfo("--input-type=module -e \"import 'node:sqlite';import 'node-llama-cpp';import 'diff';import 'fflate';import 'pdfjs-dist/legacy/build/pdf.mjs';\"");
    using(var p=Process.Start(check)){
      p.ErrorDataReceived+=Errors;p.BeginErrorReadLine();
      p.StandardOutput.ReadToEnd();p.WaitForExit();
      if(p.ExitCode!=0)throw new Exception("Falha em uma dependência. Confira Logs/MDROIDStart.log e reponha node_modules do pacote.");
    }
    Show(100,"Verificação concluída");
    Hide();
    Notice("Componentes verificados. Arquivos ausentes disponíveis na recuperação foram repostos. Seus dados foram preservados.",false);
  }
 }
 static ProcessStartInfo StartInfo(string args){
  return new ProcessStartInfo(Path.Combine(root,"Windows/node.exe"),args){
   UseShellExecute=false,CreateNoWindow=true,WorkingDirectory=root,RedirectStandardOutput=true,RedirectStandardError=true,
   StandardOutputEncoding=Encoding.UTF8,StandardErrorEncoding=Encoding.UTF8
  };
 }
 static void Errors(object sender,DataReceivedEventArgs e){if(e.Data!=null)Log(e.Data);}
 static void Stage(string line){
  switch(line){
   case "MDROID CONFIG":Show(34,"Carregando configurações...");break;
   case "MDROID MEMORY":Show(46,"Preparando memória...");break;
   case "MDROID ENGINE":Show(60,"Iniciando motor de IA...");break;
   case "MDROID BACKEND":Show(84,"Verificando servidor local...");break;
   case "MDROID MODEL_ERROR":warning="O modelo não carregou. Escolha outro em Modelos. Consulte Logs/MDROIDStart.log.";break;
   case "MDROID NO_MODEL":warning="Nenhum GGUF encontrado. Importe um arquivo na central de modelos.";break;
  }
 }
 static void Run(){
  Process child=null;
  try{
   Directory.SetCurrentDirectory(root);
   Directory.CreateDirectory("Logs");
   string key=Key();
   link=Path.Combine(Path.GetTempPath(),"MDroid-"+key+".session");
   using(var mutex=new Mutex(false,@"Local\MDroidStart-"+key)){
    bool acquired=false;
    try{
     try{acquired=mutex.WaitOne(mode=="stop"?120000:0);}catch(AbandonedMutexException){acquired=true;}
     if(!acquired){if(mode=="stop")throw new Exception("Inicialização em andamento. Aguarde e tente novamente.");return;}
     Show(6,"Verificando componentes...");
     Session s=Current();
     if(mode=="stop"){Stop(s);return;}
     if(mode=="repair"){
      if(s!=null)throw new Exception("Encerre o Studio antes de reparar.");
      Components(true);return;
     }
     if(s!=null){Log("Reutilizando servidor "+s.pid);Open(s);return;}
     Components(false);
     Show(20,"Iniciando servidor local...");
     child=new Process{StartInfo=StartInfo("src/server.mjs --headless --desktop")};
     child.ErrorDataReceived+=Errors;child.Start();child.BeginErrorReadLine();
     Log("Servidor iniciado PID "+child.Id);
     var ready=new ManualResetEvent(false);
     child.OutputDataReceived+=delegate(object sender,DataReceivedEventArgs e){
       if(e.Data==null||e.Data=="MDROID READY")ready.Set();else Stage(e.Data);
     };
     child.BeginOutputReadLine();
     if(!ready.WaitOne(TimeSpan.FromMinutes(5))){
       if(!child.HasExited&&Current()==null)child.Kill();
       throw new Exception("Tempo excedido ao carregar o modelo. Consulte Logs/MDROIDStart.log.");
     }
     s=Current();
     if(s==null||s.pid!=child.Id)throw new Exception("Servidor indisponível. Se a versão anterior estiver aberta, encerre-a pelo botão de energia e tente novamente. Consulte Logs/MDROIDStart.log.");
     Show(94,"Confirmando conexão...");
     Open(s);
    }finally{if(acquired)mutex.ReleaseMutex();}
   }
   if(child!=null){
    child.WaitForExit();
    Log("Servidor encerrado. Código "+child.ExitCode);
    result=child.ExitCode;
   }
  }catch(Exception e){
   result=1;Hide();Log(e.ToString());Notice(e.Message,true);
  }finally{
   if(child!=null)child.Dispose();
   if(screen!=null&&!screen.IsDisposed)screen.BeginInvoke((Action)delegate{screen.Close();});
  }
 }
 [STAThread] static int Main(string[] args){
  foreach(string arg in args){
    if(arg=="--quiet")quiet=true;
    if(arg=="--repair"||arg=="--stop"||arg=="--background")mode=arg.Substring(2);
  }
  if(quiet||mode=="background"){Run();return result;}
  Application.EnableVisualStyles();
  screen=new Splash();
  screen.Shown+=delegate{new Thread(Run).Start();};
  Application.Run(screen);
  return result;
 }
}
