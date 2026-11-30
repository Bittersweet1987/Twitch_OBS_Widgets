// Raid Train – Windows-App (Hülle um den lokalen Server).
// * startet den mitgelieferten Node-Server (runtime\node.exe) unsichtbar
// * zeigt die Einstellungsseite in einem eigenen Fenster (WebView2)
// * läuft beim Schließen im Infobereich weiter (Rechtsklick → Beenden)
// * installiert Updates: Server meldet Exit-Code 42 → Dateien aus data\update ersetzen → Neustart
// Kompatibel mit dem csc.exe des .NET Framework 4 (C# 5).
using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Net;
using System.Text.RegularExpressions;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: System.Reflection.AssemblyTitle("Raid Train")]
[assembly: System.Reflection.AssemblyProduct("Raid Train")]
[assembly: System.Reflection.AssemblyDescription("Raid-Zug-Overlay für eingehende Twitch-Raids")]

namespace RaidTrain
{
    static class Program
    {
        [STAThread]
        static void Main(string[] args)
        {
            bool created;
            using (Mutex mutex = new Mutex(true, "Local\\RaidTrainApp", out created))
            {
                // Nach einem Update startet die neue Version, während die alte noch beendet wird: kurz warten
                if (!created && Array.IndexOf(args, "--after-update") >= 0)
                {
                    try { created = mutex.WaitOne(15000); } catch (AbandonedMutexException) { created = true; }
                }
                if (!created)
                {
                    MessageBox.Show("Raid Train läuft bereits.\nDu findest es unten rechts im Infobereich (Zug-Symbol).", "Raid Train", MessageBoxButtons.OK, MessageBoxIcon.Information);
                    return;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                bool minimized = Array.IndexOf(args, "--minimized") >= 0;
                Application.Run(new MainForm(minimized));
            }
        }
    }

    class MainForm : Form
    {
        const int UPDATE_EXIT_CODE = 42;
        const int PORT_BUSY_EXIT_CODE = 3;

        readonly string appDir = AppDomain.CurrentDomain.BaseDirectory.TrimEnd('\\');
        readonly bool startMinimized;
        string version = "?";
        int port = 4580;
        Process server;
        bool quitting;
        bool balloonShown;
        int crashCount;
        DateTime lastCrash = DateTime.MinValue;
        WebView2 web;
        Label splash;
        NotifyIcon tray;
        StreamWriter log;
        readonly object logLock = new object();

        public MainForm(bool minimized)
        {
            startMinimized = minimized;
            ReadAppInfo();
            Text = "Raid Train " + version;
            Width = 1320;
            Height = 900;
            MinimumSize = new Size(900, 600);
            StartPosition = FormStartPosition.CenterScreen;
            BackColor = Color.FromArgb(23, 20, 28);
            try { Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath); } catch { }

            splash = new Label();
            splash.Dock = DockStyle.Fill;
            splash.TextAlign = ContentAlignment.MiddleCenter;
            splash.ForeColor = Color.FromArgb(243, 238, 247);
            splash.Font = new Font("Segoe UI", 16f);
            splash.Text = "Raid Train startet …";
            Controls.Add(splash);

            tray = new NotifyIcon();
            tray.Icon = Icon ?? SystemIcons.Application;
            tray.Text = "Raid Train " + version;
            tray.Visible = true;
            ContextMenu menu = new ContextMenu();
            menu.MenuItems.Add("Raid Train öffnen", delegate { ShowWindow(); });
            menu.MenuItems.Add("OBS-Overlay-Adresse kopieren", delegate { try { Clipboard.SetText(OverlayUrl()); } catch { } });
            menu.MenuItems.Add("Protokoll öffnen", delegate { OpenLogs(); });
            menu.MenuItems.Add("-");
            menu.MenuItems.Add("Beenden", delegate { Quit(); });
            tray.ContextMenu = menu;
            tray.DoubleClick += delegate { ShowWindow(); };

            if (startMinimized)
            {
                ShowInTaskbar = false;
                WindowState = FormWindowState.Minimized;
            }
            Load += OnLoad;
        }

        string AdminUrl() { return "http://localhost:" + port + "/admin/"; }
        string OverlayUrl() { return "http://localhost:" + port + "/overlay"; }
        string DataDir { get { return Path.Combine(appDir, "data"); } }

        void ReadAppInfo()
        {
            try
            {
                string json = File.ReadAllText(Path.Combine(appDir, "app.json"));
                Match v = Regex.Match(json, "\"version\"\\s*:\\s*\"([^\"]+)\"");
                if (v.Success) version = v.Groups[1].Value;
                Match p = Regex.Match(json, "\"port\"\\s*:\\s*(\\d+)");
                if (p.Success) port = int.Parse(p.Groups[1].Value);
            }
            catch { }
        }

        void Log(string line)
        {
            lock (logLock)
            {
                try
                {
                    if (log == null)
                    {
                        string dir = Path.Combine(DataDir, "logs");
                        Directory.CreateDirectory(dir);
                        string file = Path.Combine(dir, "server.log");
                        if (File.Exists(file) && new FileInfo(file).Length > 2 * 1024 * 1024)
                        {
                            File.Copy(file, file + ".1", true);
                            File.Delete(file);
                        }
                        log = new StreamWriter(file, true, System.Text.Encoding.UTF8);
                        log.AutoFlush = true;
                    }
                    log.WriteLine(DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + line);
                }
                catch { }
            }
        }

        async void OnLoad(object sender, EventArgs e)
        {
            CleanupOldFiles(appDir);
            StartServer();
            bool ok = await WaitForServer();
            if (!ok)
            {
                if (!quitting) splash.Text = "Raid Train konnte nicht starten.\nDetails stehen im Protokoll (Rechtsklick auf das Zug-Symbol → Protokoll öffnen).";
                return;
            }
            await InitWeb();
            if (startMinimized && !balloonShown)
            {
                balloonShown = true;
                tray.ShowBalloonTip(3000, "Raid Train", "Raid Train läuft im Hintergrund.", ToolTipIcon.Info);
            }
        }

        async Task InitWeb()
        {
            try
            {
                string userData = Path.Combine(DataDir, "webview");
                CoreWebView2Environment env = await CoreWebView2Environment.CreateAsync(null, userData);
                web = new WebView2();
                web.Dock = DockStyle.Fill;
                web.DefaultBackgroundColor = Color.FromArgb(23, 20, 28);
                Controls.Add(web);
                await web.EnsureCoreWebView2Async(env);
                web.CoreWebView2.Settings.AreDevToolsEnabled = true;
                web.CoreWebView2.Settings.IsStatusBarEnabled = false;
                // Externe Seiten (Twitch-Anmeldung, GitHub) im Standardbrowser öffnen
                web.CoreWebView2.NewWindowRequested += delegate (object s, CoreWebView2NewWindowRequestedEventArgs a)
                {
                    a.Handled = true;
                    OpenExternal(a.Uri);
                };
                web.CoreWebView2.NavigationStarting += delegate (object s, CoreWebView2NavigationStartingEventArgs a)
                {
                    Uri u;
                    if (Uri.TryCreate(a.Uri, UriKind.Absolute, out u) && !(u.Host == "localhost" || u.Host == "127.0.0.1"))
                    {
                        a.Cancel = true;
                        OpenExternal(a.Uri);
                    }
                };
                web.CoreWebView2.Navigate(AdminUrl());
                splash.Visible = false;
                web.BringToFront();
            }
            catch (Exception ex)
            {
                // WebView2-Laufzeit fehlt: Einstellungen im Standardbrowser öffnen
                Log("WebView2 nicht verfügbar: " + ex.Message);
                splash.Text = "Die Einstellungen wurden in deinem Browser geöffnet.\n(Microsoft Edge WebView2 ist nicht installiert.)\n\nRaid Train läuft weiter, solange dieses Fenster oder das Zug-Symbol im Infobereich aktiv ist.";
                OpenExternal(AdminUrl());
            }
        }

        static void OpenExternal(string url)
        {
            try { Process.Start(new ProcessStartInfo(url) { UseShellExecute = true }); } catch { }
        }

        void OpenLogs()
        {
            string file = Path.Combine(Path.Combine(DataDir, "logs"), "server.log");
            if (File.Exists(file)) OpenExternal(file);
        }

        // ---------------------------------------------------------------- Server
        void StartServer()
        {
            string node = Path.Combine(Path.Combine(appDir, "runtime"), "node.exe");
            if (!File.Exists(node)) node = "node"; // Entwicklung: Node aus PATH
            ProcessStartInfo psi = new ProcessStartInfo(node, "\"" + Path.Combine(Path.Combine(appDir, "server"), "index.js") + "\"");
            psi.WorkingDirectory = appDir;
            psi.UseShellExecute = false;
            psi.CreateNoWindow = true;
            psi.RedirectStandardInput = true;
            psi.RedirectStandardOutput = true;
            psi.RedirectStandardError = true;
            psi.StandardOutputEncoding = System.Text.Encoding.UTF8;
            psi.StandardErrorEncoding = System.Text.Encoding.UTF8;
            psi.EnvironmentVariables["RAIDTRAIN_LAUNCHER"] = "1";
            try
            {
                server = new Process();
                server.StartInfo = psi;
                server.EnableRaisingEvents = true;
                server.OutputDataReceived += delegate (object s, DataReceivedEventArgs a) { if (a.Data != null) Log(a.Data); };
                server.ErrorDataReceived += delegate (object s, DataReceivedEventArgs a) { if (a.Data != null) Log("ERR " + a.Data); };
                server.Exited += OnServerExited;
                server.Start();
                server.BeginOutputReadLine();
                server.BeginErrorReadLine();
                Log("Server gestartet (PID " + server.Id + ").");
            }
            catch (Exception ex)
            {
                Log("Server konnte nicht gestartet werden: " + ex.Message);
                MessageBox.Show("Der Raid-Train-Server konnte nicht gestartet werden:\n" + ex.Message, "Raid Train", MessageBoxButtons.OK, MessageBoxIcon.Error);
            }
        }

        async Task<bool> WaitForServer()
        {
            for (int i = 0; i < 80 && !quitting; i++)
            {
                if (server == null || server.HasExited) return false;
                try
                {
                    HttpWebRequest req = (HttpWebRequest)WebRequest.Create("http://127.0.0.1:" + port + "/api/health");
                    req.Timeout = 800;
                    req.Proxy = null;
                    using (HttpWebResponse res = (HttpWebResponse)await req.GetResponseAsync())
                    using (StreamReader rd = new StreamReader(res.GetResponseStream()))
                    {
                        // Nur der eigene Server zählt – nicht ein anderes Programm auf demselben Port
                        string body = rd.ReadToEnd();
                        Match pid = Regex.Match(body, "\"pid\"\\s*:\\s*(\\d+)");
                        if (res.StatusCode == HttpStatusCode.OK && pid.Success && int.Parse(pid.Groups[1].Value) == server.Id) return true;
                    }
                }
                catch { }
                await Task.Delay(250);
            }
            return false;
        }

        void OnServerExited(object sender, EventArgs e)
        {
            if (IsDisposed) return;
            BeginInvoke(new Action(delegate
            {
                int code = -1;
                try { code = server.ExitCode; } catch { }
                Log("Server beendet (Code " + code + ").");
                if (quitting) return;
                if (code == UPDATE_EXIT_CODE)
                {
                    ApplyUpdateAndRestart();
                    return;
                }
                if (code == PORT_BUSY_EXIT_CODE)
                {
                    MessageBox.Show("Port " + port + " wird bereits von einem anderen Programm verwendet" + PortOwner() + ".\n\nBitte dieses Programm beenden und Raid Train neu starten.", "Raid Train", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                    Quit();
                    return;
                }
                // Absturz: bis zu 3 Neustarts pro Minute
                if ((DateTime.Now - lastCrash).TotalSeconds > 60) crashCount = 0;
                lastCrash = DateTime.Now;
                crashCount++;
                if (crashCount <= 3)
                {
                    StartServer();
                    if (web != null && web.CoreWebView2 != null)
                    {
                        Task.Delay(1500).ContinueWith(delegate { BeginInvoke(new Action(delegate { try { web.CoreWebView2.Reload(); } catch { } })); });
                    }
                }
                else
                {
                    MessageBox.Show("Der Raid-Train-Server ist mehrfach abgestürzt.\nBitte das Protokoll prüfen (Rechtsklick auf das Zug-Symbol).", "Raid Train", MessageBoxButtons.OK, MessageBoxIcon.Error);
                }
            }));
        }

        /// <summary>Ermittelt, welches Programm den Port belegt (z. B. " (node.exe, PID 1234)").</summary>
        string PortOwner()
        {
            try
            {
                ProcessStartInfo psi = new ProcessStartInfo("netstat.exe", "-ano -p TCP");
                psi.UseShellExecute = false;
                psi.CreateNoWindow = true;
                psi.RedirectStandardOutput = true;
                using (Process p = Process.Start(psi))
                {
                    string output = p.StandardOutput.ReadToEnd();
                    p.WaitForExit(3000);
                    Match m = Regex.Match(output, "127\\.0\\.0\\.1:" + port + "\\s+\\S+\\s+\\S+\\s+(\\d+)");
                    if (!m.Success) m = Regex.Match(output, ":" + port + "\\s+\\S+\\s+LISTENING\\s+(\\d+)");
                    if (m.Success)
                    {
                        int id = int.Parse(m.Groups[1].Value);
                        string name = "?";
                        try { name = Process.GetProcessById(id).ProcessName + ".exe"; } catch { }
                        return " (" + name + ", PID " + id + ")";
                    }
                }
            }
            catch { }
            return "";
        }

        void StopServer()
        {
            if (server == null) return;
            try
            {
                if (!server.HasExited)
                {
                    server.StandardInput.WriteLine("stop");
                    server.StandardInput.Flush();
                    if (!server.WaitForExit(4000)) server.Kill();
                }
            }
            catch { try { server.Kill(); } catch { } }
        }

        // ---------------------------------------------------------------- Update
        void ApplyUpdateAndRestart()
        {
            string pending = Path.Combine(Path.Combine(DataDir, "update"), "pending.json");
            try
            {
                string json = File.ReadAllText(pending);
                Match m = Regex.Match(json, "\"source\"\\s*:\\s*\"((?:[^\"\\\\]|\\\\.)*)\"");
                if (!m.Success) throw new Exception("pending.json ohne Quelle");
                string source = Regex.Unescape(m.Groups[1].Value);
                if (!Directory.Exists(source) || !File.Exists(Path.Combine(source, "app.json"))) throw new Exception("Update-Dateien fehlen");
                Log("Installiere Update aus " + source);
                CopyTree(source, appDir, true);
                try { Directory.Delete(Path.Combine(DataDir, "update"), true); } catch { }
                Log("Update installiert, starte neu.");
                quitting = true;
                tray.Visible = false;
                Process.Start(new ProcessStartInfo(Application.ExecutablePath, "--after-update") { UseShellExecute = true, WorkingDirectory = appDir });
                Application.Exit();
            }
            catch (Exception ex)
            {
                Log("Update fehlgeschlagen: " + ex.Message);
                MessageBox.Show("Das Update konnte nicht installiert werden:\n" + ex.Message + "\n\nRaid Train läuft mit der bisherigen Version weiter.", "Raid Train", MessageBoxButtons.OK, MessageBoxIcon.Warning);
                try { Directory.Delete(Path.Combine(DataDir, "update"), true); } catch { }
                StartServer();
            }
        }

        static void CopyTree(string src, string dst, bool top)
        {
            Directory.CreateDirectory(dst);
            foreach (string dir in Directory.GetDirectories(src))
            {
                string name = Path.GetFileName(dir);
                if (top && string.Equals(name, "data", StringComparison.OrdinalIgnoreCase)) continue; // Einstellungen bleiben
                CopyTree(dir, Path.Combine(dst, name), false);
            }
            foreach (string file in Directory.GetFiles(src))
            {
                string target = Path.Combine(dst, Path.GetFileName(file));
                try
                {
                    File.Copy(file, target, true);
                }
                catch (IOException)
                {
                    // Datei ist in Benutzung (z. B. diese Exe): umbenennen und neu kopieren
                    string old = target + ".old";
                    try { if (File.Exists(old)) File.Delete(old); } catch { }
                    File.Move(target, old);
                    File.Copy(file, target, true);
                }
                catch (UnauthorizedAccessException)
                {
                    string old = target + ".old";
                    try { if (File.Exists(old)) File.Delete(old); } catch { }
                    File.Move(target, old);
                    File.Copy(file, target, true);
                }
            }
        }

        static void CleanupOldFiles(string dir)
        {
            try
            {
                foreach (string f in Directory.GetFiles(dir, "*.old", SearchOption.AllDirectories))
                {
                    if (f.IndexOf("\\data\\", StringComparison.OrdinalIgnoreCase) >= 0) continue;
                    try { File.Delete(f); } catch { }
                }
            }
            catch { }
        }

        // ---------------------------------------------------------------- Fenster / Tray
        void ShowWindow()
        {
            ShowInTaskbar = true;
            Show();
            if (WindowState == FormWindowState.Minimized) WindowState = FormWindowState.Normal;
            Activate();
            BringToFront();
        }

        protected override void OnFormClosing(FormClosingEventArgs e)
        {
            if (!quitting && e.CloseReason == CloseReason.UserClosing)
            {
                e.Cancel = true;
                Hide();
                if (!balloonShown)
                {
                    balloonShown = true;
                    tray.ShowBalloonTip(4000, "Raid Train läuft weiter", "Raids werden weiter erkannt. Beenden: Rechtsklick auf das Zug-Symbol.", ToolTipIcon.Info);
                }
                return;
            }
            base.OnFormClosing(e);
        }

        void Quit()
        {
            quitting = true;
            StopServer();
            tray.Visible = false;
            tray.Dispose();
            lock (logLock) { if (log != null) { log.Dispose(); log = null; } }
            Application.Exit();
        }
    }
}
