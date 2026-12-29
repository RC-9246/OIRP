// SPDX-License-Identifier: GPL-3.0-only
// Additional permission under section 7 for WebView2: ../licenses/WebView2-exception.txt
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

namespace OIRP;

internal static class Program
{
    [STAThread]
    private static int Main(string[] args)
    {
        bool smoke=args is ["--smoke-test"];
        ApplicationConfiguration.Initialize();
        try
        {
            using var running=new Mutex(true,smoke ? null : @"Local\OIRP.Desktop.v1",out var owner);
            if (!owner && !smoke)
            {
                MessageBox.Show("OIRP is already open. Return to the existing window.","OIRP");
                return 0;
            }
            string root=smoke ? Directory.CreateTempSubdirectory("oirp-smoke-").FullName
                : Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"OIRP");
            Directory.CreateDirectory(root);
            int result;
            // Use the published app host's icon for the running window too.
            using var icon=System.Drawing.Icon.ExtractAssociatedIcon(Application.ExecutablePath);
            using (var app=new Client(root,smoke))
            {
                if (icon!=null) app.Icon=icon;
                Application.Run(app);
                result=app.Result;
            }
            if (smoke)
            {
                // A child process may briefly retain handles after the browser exits.
                for (int i=0;i<20;i++)
                {
                    try { Directory.Delete(root,true); return result; }
                    catch (IOException) { Thread.Sleep(150); }
                    catch (UnauthorizedAccessException) { Thread.Sleep(150); }
                }
                Console.WriteLine("OIRP stage profile cleanup failed");
                if (result==0) return 7;
            }
            return result;
        }
        catch
        {
            if (!smoke) MessageBox.Show("OIRP could not start. Check your local profile and extract the full archive.","OIRP");
            return 1;
        }
    }
}

internal sealed class Client : Form
{
    private readonly Label stage=new() { Dock=DockStyle.Fill, Text="Starting OIRP…",
        TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.FromArgb(14,87,82),
        Font=new Font("Segoe UI",15,FontStyle.Regular) };
    private readonly WebView2 view=new() { Dock=DockStyle.Fill };
    private readonly CancellationTokenSource exit=new();
    private readonly string profile;
    private readonly bool smoke;
    private readonly Bridge host;
    internal int Result {get; private set;}

    internal Client(string root,bool automated)
    {
        profile=root;
        smoke=automated;
        host=new Bridge(this,root,smoke,exit.Token);
        Result=smoke ? 2 : 0;
        Text="OIRP";
        StartPosition=FormStartPosition.CenterScreen;
        BackColor=Color.White;
        // Load runs after the handle has acquired its monitor DPI and before
        // the first paint. Never reapply the initial bounds on user resizes.
        Load+=(_,_)=>{
            var work=Screen.FromHandle(Handle).WorkingArea;
            if (work.Width<=0 || work.Height<=0 || WindowState!=FormWindowState.Normal) return;
            var initial=WindowLayout.Initial(work,DeviceDpi);
            MinimumSize=initial.MinimumSize;
            Bounds=initial.Bounds;
        };
        Controls.Add(view);
        Controls.Add(stage);
        stage.BringToFront();
        Shown+=async (_,_)=>await Start();
    }

    private async Task Start()
    {
        int reason=3;
        Task<bool>? browserExit=null;
        try
        {
            var browserOptions=new CoreWebView2EnvironmentOptions("--autoplay-policy=no-user-gesture-required");
            var environment=await CoreWebView2Environment.CreateAsync(null,Path.Combine(profile,"Browser"),browserOptions);
            var controller=environment.CreateCoreWebView2ControllerOptions();
            controller.IsInPrivateModeEnabled=true;
            await view.EnsureCoreWebView2Async(environment,controller);
            if (smoke)
            {
                var exited=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
                environment.BrowserProcessExited+=(_,e)=>exited.TrySetResult(e.BrowserProcessExitKind==CoreWebView2BrowserProcessExitKind.Normal);
                browserExit=exited.Task;
            }
            view.AllowExternalDrop=false;
            var browser=view.CoreWebView2;
            var settings=browser.Settings;
            settings.AreDevToolsEnabled=false;
            settings.AreDefaultContextMenusEnabled=false;
            settings.AreBrowserAcceleratorKeysEnabled=false;
            settings.AreHostObjectsAllowed=false;
            settings.IsStatusBarEnabled=false;
            settings.IsPinchZoomEnabled=false;
            settings.IsSwipeNavigationEnabled=false;
            settings.IsZoomControlEnabled=false;
            browser.Profile.IsGeneralAutofillEnabled=false;
            browser.Profile.IsPasswordAutosaveEnabled=false;
            browser.Profile.PreferredColorScheme=CoreWebView2PreferredColorScheme.Light;
            browser.NavigationStarting+=(_,e)=>e.Cancel=e.Uri!=Resources.Entry || e.IsRedirected;
            browser.FrameNavigationStarting+=(_,e)=>e.Cancel=true;
            browser.NewWindowRequested+=(_,e)=>e.Handled=true;
            browser.PermissionRequested+=(_,e)=>e.State=CoreWebView2PermissionState.Deny;
            browser.DownloadStarting+=(_,e)=>e.Cancel=true;
            reason=4;
            byte[][]? tracks=null;
            try
            {
                IProgress<string> progress=new Progress<string>(s=>{ if (!IsDisposed) stage.Text=s; });
                tracks=await Task.Run(()=>Listening.Render(profile,progress,exit.Token),exit.Token);
            }
            catch (Exception ex) when (!smoke && !exit.IsCancellationRequested)
            {
                string note=ex is LocalError ? ex.Message : "Check installed English desktop voices and available storage.";
                MessageBox.Show(this,"Offline listening could not be prepared. "+note+
                    "\n\nReading and writing are still available."+
                    "\n\n内置听力准备失败。请检查英语桌面语音和可用空间后重开 OIRP。仍可练习阅读、写作或导入带录音的试卷。","OIRP",MessageBoxButtons.OK,MessageBoxIcon.Information);
            }
            exit.Token.ThrowIfCancellationRequested();
            stage.Text="Opening your local test…";
            reason=5;
            var resources=await Task.Run(()=>new Resources(tracks),exit.Token);
            resources.Attach(browser);
            await host.Attach(browser);
            var loaded=new TaskCompletionSource<bool>(TaskCreationOptions.RunContinuationsAsynchronously);
            browser.NavigationCompleted+=(_,e)=>loaded.TrySetResult(e.IsSuccess);
            browser.Navigate(Resources.Entry);
            if (!await loaded.Task.WaitAsync(TimeSpan.FromSeconds(45),exit.Token))
                throw new LocalError("The local application could not open. Check the extracted web files.");
            stage.Hide();
            view.Show();
            view.BringToFront();
            view.Focus();
            if (!smoke) return;
            reason=6;
            await WindowsSmoke.Run(browser,profile,exit.Token);
            Result=0;
        }
        catch (OperationCanceledException) when (exit.IsCancellationRequested) { }
        catch (Exception ex)
        {
            Result=reason;
            if (IsDisposed) return;
            if (!smoke)
            {
                var message=ex switch {
                    LocalError=>ex.Message,
                    WebView2RuntimeNotFoundException=>"Install the Microsoft Edge WebView2 Evergreen Runtime, then reopen OIRP.",
                    _=>"Check the complete OIRP installation, current WebView2 runtime and write access to your Windows profile."
                };
                MessageBox.Show(this,message,"OIRP",MessageBoxButtons.OK,MessageBoxIcon.Error);
                Close();
            }
        }
        if (!smoke || IsDisposed) return;
        // Keep the STA message loop alive until WebView2 finishes writing its
        // temporary profile. A stopped browser must not hang the smoke run.
        view.Dispose();
        if (browserExit!=null && await Task.WhenAny(browserExit,Task.Delay(TimeSpan.FromSeconds(10)))!=browserExit)
        {
            Console.WriteLine("OIRP stage browser exit timeout");
            if (Result==0) Result=7;
        }
        else if (browserExit!=null && !await browserExit)
        {
            Console.WriteLine("OIRP stage browser exit failed");
            if (Result==0) Result=7;
        }
        if (!IsDisposed) Close();
    }

    protected override void OnFormClosing(FormClosingEventArgs e)
    {
        if (!smoke && host.Strict && e.CloseReason==CloseReason.UserClosing &&
            MessageBox.Show(this,"Quit this timed session? The clock will keep running. Unsaved recordings will be lost.",
            "OIRP",MessageBoxButtons.YesNo,MessageBoxIcon.Warning,MessageBoxDefaultButton.Button2)!=DialogResult.Yes)
            e.Cancel=true;
        base.OnFormClosing(e);
    }
    protected override void OnFormClosed(FormClosedEventArgs e)
    {
        exit.Cancel();
        host.Dispose();
        base.OnFormClosed(e);
    }
}
