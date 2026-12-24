// buddy-hands: Office Buddies' native "hands" helper (spike).
// Reads an app's UI Automation tree as a numbered, label-based list and acts on it by label.
// Built with the C# 5 compiler that ships with .NET Framework 4 (no SDK needed): see build.cmd.
//
//   buddy-hands see [app]                         numbered controls + visible text of the app's window
//   buddy-hands click <label|[id]> [double|right]  UIA pattern first (works without focus), mouse fallback
//   buddy-hands type <field|[id]> "<text>" [submit|append]
//   buddy-hands press "ctrl+s" [app]
//   buddy-hands scroll <down|up|top|bottom> [at <label>]
//   buddy-hands windows                          top-level windows
//   buddy-hands --serve                          JSON lines: ["click","Save"] in -> {"ok":..} out
//
// Every action re-reads the window and reports whether it changed. Secrets are masked here, so raw
// password values never leave the helper. Risky labels are refused unless the caller passes --allow-risky
// (the app's gate passes it only after the user's Allow).
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Automation;

namespace OfficeBuddies.Hands
{
    class Node
    {
        public int id;
        public string role;
        public string label;
        // The whole name; label is what fits on a line.
        [ScriptIgnore] public string name;
        public string value;
        public int[] rect; // x, y, w, h (screen pixels)
        public bool secret;
        public bool risky;
        public bool enabled;
        public string automationId;
        // Which control this is, across reads: UI Automation's runtime id plus role and label.
        [ScriptIgnore] public string key;
        [ScriptIgnore] public AutomationElement element;
        public Node WithId(int newId) { var n = (Node)MemberwiseClone(); n.id = newId; return n; }
    }

    class Map
    {
        public int pid;
        public string app;
        public string window;
        public long hwnd;
        public List<Node> nodes = new List<Node>();
        public List<string> texts = new List<string>();
        public string focused = "";
        public long ms;
        // The first web/document area and how many visible items sit inside it (Chromium wakes up lazily).
        [ScriptIgnore] public Rect page = Rect.Empty;
        [ScriptIgnore] public int pageItems;

        public string Digest()
        {
            var sb = new StringBuilder(window);
            foreach (var n in nodes) sb.Append('|').Append(n.role).Append(':').Append(n.label).Append('=').Append(n.value);
            foreach (var t in texts) sb.Append('|').Append(t);
            using (var sha = SHA1.Create())
                return Convert.ToBase64String(sha.ComputeHash(Encoding.UTF8.GetBytes(sb.ToString())));
        }

        public string Describe()
        {
            var lines = new List<string>();
            lines.Add(string.Format("App: {0} (pid {1}). Window: {2}", app, pid, Safety.Mask(window)));
            // Focus and text go first: the caller cuts long maps at the end, and these are what proves an action worked.
            if (focused.Length > 0) lines.Add("Focused: " + focused);
            lines.Add("Visible text (data): " + Trunc(string.Join(" | ", texts), 1400));
            foreach (var n in nodes)
            {
                var line = string.Format("[{0}] {1} {2}", n.id, n.role, Quote(n.label));
                if (!string.IsNullOrEmpty(n.value) && !n.secret) line += " = " + Quote(Trunc(n.value, 60));
                if (n.secret) line += " (secret)";
                if (!n.enabled) line += " (disabled)";
                lines.Add(line);
            }
            return string.Join("\n", lines);
        }

        static string Quote(string s) { return "\"" + (s ?? "").Replace("\"", "\\\"") + "\""; }
        public static string Trunc(string s, int n) { return s == null ? "" : s.Length <= n ? s : s.Substring(0, n) + "…"; }
    }

    static class Safety
    {
        // Ported from Atticus (MIT) and extended with Portuguese: what counts as secret or risky.
        public static readonly Regex Secret = new Regex(@"password|passcode|passphrase|passport|\bpin\b|\bcard\b|cardholder|cvv|cvc|security (answer|code)|\bssn\b|social security|api.?key|token|secret|one.?time|verification|auth.*code|2fa|\botp\b|\bbank\b|account.?number|routing|iban|tax.?id|recovery|\bseed\b|mnemonic"
            + @"|senha|cart[ãa]o|\bcpf\b|\bcnpj\b|passaporte|c[óo]digo de (seguran|verifica|acesso|autentica)|chave (pix|de acesso|secreta|de api)|n[úu]mero da conta|segredo|frase de recupera", RegexOptions.IgnoreCase);
        public static readonly Regex Risky = new Regex(@"\b(buy|purchase|pay|payment|checkout|order|send|delete|remove|trash|submit|publish|post|sign.?out|log.?out|unsubscribe|subscribe|transfer|bid|erase|withdraw|donate|authorize|grant access|allow access|logout|book|reserve|merge|deploy|discard|wipe|uninstall|reset|apply(?! filters| changes| settings| coupon| code| promo| discount| theme| style| formatting)|confirm"
            + @"|comprar|pagar|pagamento|finalizar|encomendar|enviar|excluir|apagar|deletar|remover|eliminar|lixeira|publicar|postar|sair|encerrar sess[ãa]o|terminar sess[ãa]o|desconectar|cancelar (assinatura|inscri[çc][ãa]o)|assinar|inscrever(-se)?|transferir|sacar|doar|autorizar|permitir acesso|reservar|mesclar|implantar|descartar|desinstalar|redefinir|confirmar)\b"
            // "Format" alone is a menu in every editor; the disk command says "Format..." or names a drive.
            + @"|\bformat(ar)?\s*(\.\.\.|…)|\bformat(ar)? (disk|drive|volume|usb|disco|unidade)\b"
            // Opening one of these from a folder runs it.
            + @"|\.(exe|msi|bat|cmd|ps1|vbs|reg|lnk|hta|scr)\s*$", RegexOptions.IgnoreCase);
        static readonly Regex Generic = new Regex(@"^\s*(ok|yes|continue|allow|accept|agree|complete|finish|grant|sim|continuar|permitir|aceitar|concordo|concordar|concluir)\s*$", RegexOptions.IgnoreCase);

        // Enter sends, submits or runs whatever was typed, except where it only searches or breaks a line.
        static readonly Regex SearchField = new Regex(@"\bsearch|\bfind\b|\bfilter|pesquis|\bbusca|procurar|localizar|filtrar", RegexOptions.IgnoreCase);
        // Address bars go wherever their text says, and File Explorer's even runs it as a command.
        static readonly Regex AddressField = new Regex(@"address|endere[çc]o|omnibox|\burl\b", RegexOptions.IgnoreCase);
        static readonly Regex Browser = new Regex("^(chrome|msedge|brave|comet|opera|vivaldi|arc|firefox)$", RegexOptions.IgnoreCase);
        static readonly Regex Editor = new Regex("^(notepad|wordpad|winword|excel|powerpnt)$", RegexOptions.IgnoreCase);
        // Consoles, and Windows' own search and Start menu: whatever is typed, pasted or picked there runs.
        static readonly Regex Runner = new Regex("^(cmd|powershell|pwsh|windowsterminal|openconsole|conhost|wsl|bash|mintty|wezterm-gui|alacritty|python|node|regedit|searchhost|searchapp|searchui|startmenuexperiencehost)$", RegexOptions.IgnoreCase);
        static readonly Regex ConsoleClass = new Regex("^(ConsoleWindowClass|CASCADIA_HOSTING_WINDOW_CLASS)$");
        public static bool RunsInput(Map map)
        {
            var kind = Native.ClassName(new IntPtr(map.hwnd));
            return Runner.IsMatch(map.app ?? "") || ConsoleClass.IsMatch(kind)
                || (kind == "#32770" && Regex.IsMatch(map.app ?? "", "^explorer$", RegexOptions.IgnoreCase)); // the Run dialog (Win+R)
        }
        public static bool IsBrowser(string app) { return Browser.IsMatch(app ?? ""); }
        public static bool IsEditor(string app) { return Editor.IsMatch(app ?? ""); }

        // A spreadsheet formula can fetch a web address.
        public static bool IsExcel(string app) { return Regex.IsMatch(app ?? "", "^excel$", RegexOptions.IgnoreCase); }
        public static bool IsFormula(string app, string text)
        {
            return IsExcel(app) && Regex.IsMatch(text ?? "", @"(^|[\r\n\t])\s*[=+@-]");
        }

        // Whether Enter is harmless in this field with this text. When it would open a web address, says which.
        public static bool EnterIsHarmless(string label, Map map, string text, out string address)
        {
            address = null;
            label = label ?? ""; text = text ?? "";
            var app = map.app ?? "";
            if (RunsInput(map)) return false;
            if (IsEditor(app)) return !IsFormula(app, text);
            if (AddressField.IsMatch(label))
            {
                if (!Browser.IsMatch(app)) return false;
                address = WebAddress(text);
                return address == null && Regex.IsMatch(text, @"^[\p{L}\p{N} ,'!-]+$|^(?=.* )[\p{L}\p{N} ,'!-]+[?.]$"); // plain words are a web search
            }
            return SearchField.IsMatch(label);
        }

        // A web address can carry anything on screen to whoever owns the site. Only a plainly written one is
        // reported as such; odd spellings count as risky instead.
        public static string WebAddress(string text)
        {
            var t = (text ?? "").Trim();
            return Regex.IsMatch(t, @"^(https?://)?[\w-]+(\.[\w-]+)+(:\d+)?([/?#][^\s\\@]*)?$", RegexOptions.IgnoreCase) ? t : null;
        }

        // Programs that run whatever is typed into them.
        public static readonly Regex Shell = new Regex(@"command prompt|prompt de comando|powershell|terminal|\b(cmd|pwsh|wt|wsl|bash|sh|ubuntu|debian|python\w*|node|regedit|run|executar|mshta|wscript|cscript|rundll32|regsvr32|msiexec)\b|registry editor|editor do registro", RegexOptions.IgnoreCase);

        public static bool IsRisky(string label, Map map)
        {
            if (Regex.IsMatch(label ?? "", @"^\s*cancel(ar)?\s*$", RegexOptions.IgnoreCase)) return false;
            if (Risky.IsMatch(label ?? "")) return true;
            // "OK" is only risky inside a dialog that talks about something risky.
            return Generic.IsMatch(label ?? "") && Risky.IsMatch(map.window + " " + string.Join(" ", map.texts));
        }

        public static string Mask(string s)
        {
            if (string.IsNullOrEmpty(s)) return s ?? "";
            s = Regex.Replace(s, @"\b(?:\d[ -]?){13,19}\b|\b\d{3}[- ]\d{2}[- ]\d{4}\b|\b\d{6,8}\b", "[SECRET]");
            if (Regex.IsMatch(s, @"(one.?time|verification|security|auth|otp|code)\D{0,20}\d{4,8}", RegexOptions.IgnoreCase))
                s = Regex.Replace(s, @"\b\d{4,8}\b", "[SECRET]");
            return s;
        }
    }

    static class Native
    {
        [DllImport("user32.dll")] public static extern IntPtr GetForegroundWindow();
        [DllImport("user32.dll")] public static extern bool SetForegroundWindow(IntPtr h);
        [DllImport("user32.dll")] public static extern bool ShowWindow(IntPtr h, int cmd);
        [DllImport("user32.dll")] public static extern bool IsIconic(IntPtr h);
        [DllImport("user32.dll")] public static extern uint GetWindowThreadProcessId(IntPtr h, out uint pid);
        [DllImport("user32.dll")] public static extern bool AttachThreadInput(uint a, uint b, bool attach);
        [DllImport("kernel32.dll")] public static extern uint GetCurrentThreadId();
        [DllImport("user32.dll")] public static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] public static extern bool GetCursorPos(out POINT p);
        [DllImport("user32.dll", SetLastError = true)] public static extern uint SendInput(uint n, INPUT[] inputs, int size);
        [DllImport("user32.dll")] public static extern short VkKeyScan(char c);
        [DllImport("user32.dll")] public static extern bool SetProcessDPIAware();
        [DllImport("user32.dll")] public static extern IntPtr GetWindow(IntPtr h, uint cmd);
        [DllImport("user32.dll")] public static extern bool IsWindowVisible(IntPtr h);
        [DllImport("user32.dll")] public static extern int GetWindowTextLength(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr GetAncestor(IntPtr h, uint flags);
        [DllImport("user32.dll")] public static extern IntPtr GetLastActivePopup(IntPtr h);
        [DllImport("user32.dll")] public static extern IntPtr WindowFromPoint(POINT p);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetClassName(IntPtr h, StringBuilder s, int max);
        [DllImport("user32.dll", CharSet = CharSet.Unicode)] static extern int GetWindowText(IntPtr h, StringBuilder s, int max);
        delegate bool EnumProc(IntPtr h, IntPtr l);
        [DllImport("user32.dll")] static extern bool EnumWindows(EnumProc f, IntPtr l);

        public static List<IntPtr> VisibleWindows()
        {
            var found = new List<IntPtr>();
            EnumWindows((h, l) => { if (IsWindowVisible(h)) found.Add(h); return true; }, IntPtr.Zero);
            return found;
        }

        public static string ClassName(IntPtr h) { var s = new StringBuilder(256); GetClassName(h, s, 256); return s.ToString(); }
        public static string Title(IntPtr h) { var s = new StringBuilder(256); GetWindowText(h, s, 256); return s.ToString(); }
        public static int Pid(IntPtr h) { uint pid; GetWindowThreadProcessId(h, out pid); return (int)pid; }

        [StructLayout(LayoutKind.Sequential)] public struct POINT { public int X, Y; }
        [StructLayout(LayoutKind.Sequential)] public struct MOUSEINPUT { public int dx, dy; public uint mouseData, dwFlags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Sequential)] public struct KEYBDINPUT { public ushort wVk, wScan; public uint dwFlags, time; public IntPtr extra; }
        [StructLayout(LayoutKind.Explicit)] public struct InputUnion { [FieldOffset(0)] public MOUSEINPUT mi; [FieldOffset(0)] public KEYBDINPUT ki; }
        [StructLayout(LayoutKind.Sequential)] public struct INPUT { public uint type; public InputUnion u; }

        const uint MOUSE = 0, KEYBOARD = 1;
        const uint KEYUP = 0x2, UNICODE = 0x4;

        public static void Send(params INPUT[] inputs) { SendInput((uint)inputs.Length, inputs, Marshal.SizeOf(typeof(INPUT))); }

        public static INPUT Mouse(uint flags, int data = 0)
        {
            var i = new INPUT { type = MOUSE };
            i.u.mi.dwFlags = flags;
            i.u.mi.mouseData = unchecked((uint)data);
            return i;
        }

        public static INPUT Key(ushort vk, bool up)
        {
            var i = new INPUT { type = KEYBOARD };
            i.u.ki.wVk = vk;
            i.u.ki.dwFlags = up ? KEYUP : 0;
            return i;
        }

        public static void TypeUnicode(string text)
        {
            var list = new List<INPUT>();
            foreach (var c in text)
            {
                foreach (var up in new[] { false, true })
                {
                    var i = new INPUT { type = KEYBOARD };
                    i.u.ki.wScan = c;
                    i.u.ki.dwFlags = UNICODE | (up ? KEYUP : 0);
                    list.Add(i);
                }
            }
            Send(list.ToArray());
        }

        // The window the user was in before a raise, put back once keys or the mouse are done.
        public static IntPtr Borrowed = IntPtr.Zero;

        public static void Restore()
        {
            if (Borrowed == IntPtr.Zero) return;
            var back = Borrowed;
            Borrowed = IntPtr.Zero;
            if (GetForegroundWindow() != back) Raise(back, false);
        }

        // Windows only lets the foreground app hand focus away; attaching to its input thread is the usual way in.
        public static void Raise(IntPtr hwnd, bool remember = true)
        {
            var current = GetForegroundWindow();
            if (current == hwnd) return;
            if (remember && Borrowed == IntPtr.Zero) Borrowed = current;
            if (IsIconic(hwnd)) ShowWindow(hwnd, 9);
            uint pid;
            var fg = GetForegroundWindow();
            uint fgThread = GetWindowThreadProcessId(fg, out pid), me = GetCurrentThreadId();
            if (fgThread != me) AttachThreadInput(me, fgThread, true);
            SetForegroundWindow(hwnd);
            if (fgThread != me) AttachThreadInput(me, fgThread, false);
        }

        // Whether keys would reach this window or a dialog it owns.
        public static bool InFront(IntPtr hwnd)
        {
            var fg = GetForegroundWindow();
            return fg != IntPtr.Zero && GetAncestor(fg, 3 /* GA_ROOTOWNER */) == GetAncestor(hwnd, 3);
        }

        // Brings a window to the front and proves it got there: keys go to whatever is in front.
        public static void Front(IntPtr hwnd)
        {
            for (int i = 0; i < 12 && !InFront(hwnd); i++)
            {
                if (i % 4 == 0) Raise(IsIconic(hwnd) ? hwnd : GetLastActivePopup(hwnd));
                Thread.Sleep(50);
            }
            MustBeInFront(hwnd);
        }

        public static void MustBeInFront(IntPtr hwnd)
        {
            if (!InFront(hwnd)) throw new Failure("Another window stayed in front, so no keys or clicks were sent. Ask the user to click the window, then try again.");
        }
    }

    class Failure : Exception { public Failure(string m) : base(m) { } }

    // Refused until the user allows it. Carries what to show them and the exact target they would be allowing.
    class NeedsAllow : Failure
    {
        public Dictionary<string, object> What;
        public NeedsAllow(Dictionary<string, object> what) : base("RISKY: " + what["verb"] + " \"" + what["label"] + "\" needs the user's Allow.") { What = what; }
    }

    static class Hands
    {
        const int MaxNodes = 250, MaxTexts = 120;
        static readonly string StateFile = Path.Combine(Path.GetTempPath(), "buddy-hands-" + Environment.UserName + ".json");
        // The user chose never to be asked.
        public static bool AllowRisky;
        // Ask about this action even if its label looks harmless.
        public static bool Ask;
        // The target the user allowed. Only that exact one may run.
        public static string Approved;
        // One process serves every request, so what the model was last shown is known.
        public static bool Serving;
        static readonly Dictionary<long, Map> Shown = new Dictionary<long, Map>();
        static List<IntPtr> windowsBefore = new List<IntPtr>();

        static readonly HashSet<ControlType> Actionable = new HashSet<ControlType> {
            ControlType.Button, ControlType.CheckBox, ControlType.ComboBox, ControlType.Edit, ControlType.Hyperlink,
            ControlType.ListItem, ControlType.MenuItem, ControlType.RadioButton, ControlType.Slider, ControlType.Spinner,
            ControlType.SplitButton, ControlType.TabItem, ControlType.TreeItem, ControlType.DataItem, ControlType.Document,
            ControlType.Menu, ControlType.ScrollBar, ControlType.HeaderItem,
        };

        // ---------- targets ----------

        // Office Buddies' own windows (the buddy, its chat) are never a target: the app passes its pid.
        public static int OwnerPid = -1;

        public static AutomationElement Window(string app)
        {
            AutomationElement w = FindWindow(app);
            if (w.Current.ProcessId == OwnerPid) throw new Failure("That is Office Buddies itself. Name the app to work in.");
            var h = new IntPtr(w.Current.NativeWindowHandle);
            if (h != IntPtr.Zero && Native.IsIconic(h))
                throw new Failure("\"" + w.Current.Name + "\" is minimized. Run show \"" + (app ?? h.ToString()) + "\" to bring it back without taking focus.");
            return w;
        }

        static AutomationElement FindWindow(string app)
        {
            if (!string.IsNullOrEmpty(app))
            {
                long h;
                if (long.TryParse(app, out h)) return AutomationElement.FromHandle(new IntPtr(h));
                var want = app.ToLowerInvariant().Replace(".exe", "").Trim();
                AutomationElement best = null;
                var exact = new List<AutomationElement>();
                foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition))
                {
                    string proc = "", title = "";
                    try
                    {
                        if (w.Current.ProcessId == OwnerPid) continue;
                        proc = Process.GetProcessById(w.Current.ProcessId).ProcessName.ToLowerInvariant();
                        title = w.Current.Name.ToLowerInvariant();
                    }
                    catch { continue; }
                    if (proc == want || title == want) exact.Add(w);
                    else if (best == null && (title.Contains(want) || proc.Contains(want))) best = w;
                }
                // Store apps can leave an empty frame behind: prefer the window with the most inside it.
                if (exact.Count == 1) return exact[0];
                if (exact.Count > 1)
                    return exact.OrderByDescending(w =>
                    {
                        try { return w.FindAll(TreeScope.Descendants, Automation.ControlViewCondition).Count; }
                        catch { return 0; }
                    }).First();
                if (best != null) return best;
                throw new Failure("No open window for \"" + app + "\". Run windows to see what is open, or open it.");
            }
            // No app named: the front window, skipping our own (the user is usually typing in the buddy's chat).
            var fg = Native.GetForegroundWindow();
            for (var h = fg; h != IntPtr.Zero; h = Native.GetWindow(h, 2 /* GW_HWNDNEXT */))
            {
                if (!Native.IsWindowVisible(h) || Native.GetWindowTextLength(h) == 0 || Native.GetAncestor(h, 2 /* GA_ROOT */) != h) continue;
                uint pid;
                Native.GetWindowThreadProcessId(h, out pid);
                if ((int)pid == OwnerPid || Native.IsIconic(h)) continue;
                try
                {
                    var name = Process.GetProcessById((int)pid).ProcessName.ToLowerInvariant();
                    if (name == "cua-driver" || name == "textinputhost" || name == "shellexperiencehost" || name == "searchhost") continue;
                }
                catch { continue; }
                return AutomationElement.FromHandle(h);
            }
            throw new Failure("No window is in front.");
        }

        public static string Show(string app)
        {
            var w = FindWindow(app);
            var h = new IntPtr(w.Current.NativeWindowHandle);
            Native.ShowWindow(h, 4); // SW_SHOWNOACTIVATE: restored, but the user keeps focus
            Thread.Sleep(300);
            WaitForContent(w, h); // a Store app stays suspended until it is activated
            return "Restored \"" + w.Current.Name + "\".";
        }

        // Opens an app, folder, document, settings page (ms-settings:) or web address. Never scripts or installers.
        public static string Open(string target)
        {
            var t = target.Trim().Trim('"');
            if (Regex.IsMatch(t, @"\.(bat|cmd|ps1|psm1|vbs|vbe|js|jse|wsf|wsh|hta|msi|msp|scr|com|cpl|reg|lnk|exe)\s*$", RegexOptions.IgnoreCase) && !Regex.IsMatch(t, @"^[\w-]+\.exe$", RegexOptions.IgnoreCase))
                throw new Failure("Opening scripts, installers or programs by path is not allowed. Open an app by name instead.");
            if (Regex.IsMatch(t, @"^(javascript|vbscript|file):", RegexOptions.IgnoreCase))
                throw new Failure("That kind of address is not allowed.");
            // App names as people say them ("Calculator", "Paint") live in the Start menu's app list, not on the PATH.
            var app = Regex.IsMatch(t, @"[:\\/.]") ? null : StartMenuApp(t);
            var name = app != null ? app[0] : t;
            // Only what is known to be harmless opens without asking: anything else may start a program.
            var address = Regex.IsMatch(t, @"^(https?:|www\.)", RegexOptions.IgnoreCase) ? Safety.WebAddress(t) : null;
            Gate("open|" + name, "open", name, null, null, !IsHarmlessToOpen(t, app), address);
            var before = new HashSet<int>();
            foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition))
                try { before.Add(w.Current.NativeWindowHandle); } catch { }
            try
            {
                if (app != null) Process.Start(new ProcessStartInfo("explorer.exe", "shell:AppsFolder\\" + app[1]) { UseShellExecute = true });
                else Process.Start(new ProcessStartInfo(t) { UseShellExecute = true });
            }
            catch (Exception e)
            {
                throw new Failure("Could not open \"" + t + "\": " + e.Message + ". Use the app's name as the Start menu shows it, or list_windows if it is already open.");
            }
            if (app != null) t = app[0];
            for (int i = 0; i < 24; i++) // a new window, or 6 s
            {
                Thread.Sleep(250);
                foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition))
                {
                    try
                    {
                        var c = w.Current;
                        if (!before.Contains(c.NativeWindowHandle) && !string.IsNullOrEmpty(c.Name))
                        {
                            WaitForContent(w, new IntPtr(c.NativeWindowHandle));
                            return string.Format("Opened \"{0}\" (window {1}).", c.Name, c.NativeWindowHandle) + Siblings(c.ProcessId, c.NativeWindowHandle);
                        }
                    }
                    catch { }
                }
            }
            return "Opened \"" + t + "\" (no new window appeared; it may have reused one).";
        }

        static readonly Regex KnownApp = new Regex(@"^(notepad|calc|explorer|mspaint|write|wordpad|winword|excel|powerpnt|outlook|chrome|msedge|firefox|snippingtool)(\.exe)?$", RegexOptions.IgnoreCase);
        static readonly Regex Document = new Regex(@"\.(txt|md|log|rtf|pdf|docx?|xlsx?|csv|pptx?|odt|ods|odp|png|jpe?g|gif|bmp|webp|heic|mp3|wav|flac|m4a|mp4|mkv|avi|mov|zip)$", RegexOptions.IgnoreCase);

        static bool IsHarmlessToOpen(string t, string[] startMenuApp)
        {
            if (Regex.IsMatch(t, "^ms-settings:[a-z0-9-]*$", RegexOptions.IgnoreCase)) return true;
            if (startMenuApp != null) return !Safety.Shell.IsMatch(t) && !Safety.Shell.IsMatch(startMenuApp[0]) && !Safety.Risky.IsMatch(startMenuApp[0]);
            if (KnownApp.IsMatch(t)) return true;
            // Checked by its form first: just looking at a network path hands over the Windows sign-in.
            if (!Regex.IsMatch(t, @"^[a-z]:\\[^:]*$", RegexOptions.IgnoreCase)) return false;
            return Directory.Exists(t) || (File.Exists(t) && Document.IsMatch(t));
        }

        // Other windows of the same app, so a model that opened a copy can still use the one the user meant.
        static string Siblings(int pid, int except)
        {
            var names = new List<string>();
            foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, new PropertyCondition(AutomationElement.ProcessIdProperty, pid)))
                try { if (w.Current.NativeWindowHandle != except && !string.IsNullOrEmpty(w.Current.Name)) names.Add(string.Format("\"{0}\" ({1})", w.Current.Name, w.Current.NativeWindowHandle)); } catch { }
            return names.Count == 0 ? "" : " Already open in this app: " + string.Join(", ", names) + ". If the user meant one of those, use its number as app.";
        }

        // A new window is ready once it shows more than its frame. Store apps sit on their splash
        // screen until activated, so a window still empty after a second is brought forward once
        // (the user asked to open it, so it belongs in front).
        static void WaitForContent(AutomationElement w, IntPtr hwnd)
        {
            for (int i = 0; i < 24; i++)
            {
                int count = 0;
                try { count = w.FindAll(TreeScope.Descendants, Automation.ControlViewCondition).Count; } catch { }
                if (count > 8) return;
                if (i == 4) Native.Raise(hwnd, false);
                Thread.Sleep(250);
            }
        }

        // The Start menu's apps (classic and Store) as [name, AppUserModelID], matched by name.
        static string[] StartMenuApp(string name)
        {
            var want = name.Trim().ToLowerInvariant();
            var apps = new List<string[]>();
            try
            {
                var shell = Activator.CreateInstance(System.Type.GetTypeFromProgID("Shell.Application"));
                dynamic folder = shell.GetType().InvokeMember("NameSpace", System.Reflection.BindingFlags.InvokeMethod, null, shell, new object[] { "shell:AppsFolder" });
                foreach (dynamic item in folder.Items()) apps.Add(new[] { (string)item.Name, (string)item.Path });
            }
            catch { return null; }
            return apps.FirstOrDefault(a => a[0].ToLowerInvariant() == want)
                ?? apps.Where(a => a[0].ToLowerInvariant().StartsWith(want)).OrderBy(a => a[0].Length).FirstOrDefault()
                ?? apps.Where(a => want.Length >= 4 && a[0].ToLowerInvariant().Contains(want)).OrderBy(a => a[0].Length).FirstOrDefault();
        }

        // Paged readable text of a window: documents, fields and labels, including what is scrolled out of view.
        public static string Read(string app, int offset)
        {
            const int Page = 4000;
            var win = Window(app);
            var sb = new StringBuilder();
            object p;
            foreach (AutomationElement d in win.FindAll(TreeScope.Descendants, new OrCondition(
                         new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Document),
                         new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Edit))))
            {
                try
                {
                    if (d.Current.IsPassword) continue;
                    if (d.TryGetCurrentPattern(TextPattern.Pattern, out p)) sb.AppendLine(((TextPattern)p).DocumentRange.GetText(200000));
                    else if (d.TryGetCurrentPattern(ValuePattern.Pattern, out p)) sb.AppendLine(((ValuePattern)p).Current.Value);
                }
                catch { }
                if (sb.Length > 200000) break;
            }
            if (sb.ToString().Trim().Length == 0)
                foreach (AutomationElement t in win.FindAll(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.Text)))
                {
                    try { sb.AppendLine(t.Current.Name); } catch { }
                    if (sb.Length > 200000) break;
                }
            var text = Safety.Mask(Regex.Replace(Regex.Replace(sb.ToString(), @"\r\n?", "\n"), @"\n{3,}", "\n\n"));
            if (offset >= text.Length) return "(end of text)";
            var page = text.Substring(offset, Math.Min(Page, text.Length - offset));
            var next = offset + page.Length;
            return page + (next < text.Length ? "\n(more: read --offset " + next + ")" : "\n(end of text)");
        }

        // ---------- see ----------

        static readonly Regex Chromium = new Regex("^(chrome|msedge|brave|comet|opera|vivaldi|arc|electron|code|slack|discord|teams|ms-teams)$", RegexOptions.IgnoreCase);

        static readonly Regex Browser = new Regex("^(chrome|msedge|brave|comet|opera|vivaldi|arc)$", RegexOptions.IgnoreCase);

        // A read the model gets to see: its [id]s are what later actions refer to.
        public static Map See(string app)
        {
            var map = Look(app);
            Shown[map.hwnd] = map;
            return map;
        }

        static Map Look(string app)
        {
            var sw = Stopwatch.StartNew();
            var win = Window(app);
            Map map = null;
            // Chromium builds its page tree only after an accessibility client shows up: the first reads
            // can hold only the browser frame. Give it a moment.
            for (int attempt = 0; attempt < 4; attempt++)
            {
                map = SeeOnce(attempt == 0 ? win : Window(app));
                if (!Chromium.IsMatch(map.app ?? "") || map.pageItems > 0) break;
                // A browser always has a page; other Chromium apps only when a document area showed up empty.
                if (!Browser.IsMatch(map.app ?? "") && map.page.IsEmpty) break;
                Thread.Sleep(600);
            }
            map.ms = sw.ElapsedMilliseconds;
            Save(map);
            return map;
        }

        static Map SeeOnce(AutomationElement win)
        {
            var map = new Map();
            var cur = win.Current;
            map.pid = cur.ProcessId;
            map.window = cur.Name;
            map.hwnd = cur.NativeWindowHandle;
            try { map.app = Process.GetProcessById(map.pid).ProcessName; } catch { map.app = "?"; }

            var cache = new CacheRequest { TreeScope = TreeScope.Element, AutomationElementMode = AutomationElementMode.Full };
            foreach (var p in new AutomationProperty[] {
                AutomationElement.NameProperty, AutomationElement.ControlTypeProperty, AutomationElement.BoundingRectangleProperty,
                AutomationElement.IsOffscreenProperty, AutomationElement.IsPasswordProperty, AutomationElement.IsEnabledProperty,
                AutomationElement.AutomationIdProperty, AutomationElement.HelpTextProperty, ValuePattern.ValueProperty,
                AutomationElement.RuntimeIdProperty,
                AutomationElement.IsValuePatternAvailableProperty })
                cache.Add(p);

            // Open menus are windows of their own; they come first so a long page can't push them out.
            var all = new List<AutomationElement>();
            using (cache.Activate())
            {
                foreach (var popup in Popups(new IntPtr(map.hwnd)))
                    try { all.AddRange(AutomationElement.FromHandle(popup).FindAll(TreeScope.Descendants, Automation.ControlViewCondition).Cast<AutomationElement>()); } catch { }
                all.AddRange(win.FindAll(TreeScope.Descendants, Automation.ControlViewCondition).Cast<AutomationElement>());
            }

            var seen = new HashSet<string>();
            var ids = new HashSet<string>();
            foreach (AutomationElement e in all)
            {
                if (map.nodes.Count >= MaxNodes && map.texts.Count >= MaxTexts) break;
                string runtimeId = "";
                try { runtimeId = string.Join(".", (int[])e.GetCachedPropertyValue(AutomationElement.RuntimeIdProperty)); } catch { }
                if (runtimeId.Length > 0 && !ids.Add(runtimeId)) continue;
                ControlType type; Rect r; string name; bool offscreen;
                try
                {
                    type = (ControlType)e.GetCachedPropertyValue(AutomationElement.ControlTypeProperty);
                    r = (Rect)e.GetCachedPropertyValue(AutomationElement.BoundingRectangleProperty);
                    name = ((string)e.GetCachedPropertyValue(AutomationElement.NameProperty) ?? "").Trim();
                    offscreen = (bool)e.GetCachedPropertyValue(AutomationElement.IsOffscreenProperty);
                }
                catch { continue; }
                if (offscreen || r.IsEmpty || r.Width < 2 || r.Height < 2) continue;

                if (type == ControlType.Document && map.page.IsEmpty) map.page = r;
                else if (!map.page.IsEmpty && map.page.Contains(r)) map.pageItems++;

                if (type == ControlType.Text)
                {
                    if (name.Length > 0 && map.texts.Count < MaxTexts && seen.Add("t:" + name)) map.texts.Add(Safety.Mask(name));
                    continue;
                }
                if (!Actionable.Contains(type) || map.nodes.Count >= MaxNodes) continue;

                var n = new Node();
                n.element = e;
                n.role = type.ProgrammaticName.Replace("ControlType.", "");
                n.automationId = (string)e.GetCachedPropertyValue(AutomationElement.AutomationIdProperty) ?? "";
                if (name.Length == 0) name = (string)e.GetCachedPropertyValue(AutomationElement.HelpTextProperty) ?? "";
                if (name.Length == 0 && type != ControlType.Edit && type != ControlType.Document) continue; // unlabeled: useless to a label-driven model
                n.name = name;
                n.label = Safety.Mask(Ends(name));
                n.enabled = (bool)e.GetCachedPropertyValue(AutomationElement.IsEnabledProperty);
                n.secret = (bool)e.GetCachedPropertyValue(AutomationElement.IsPasswordProperty) || Safety.Secret.IsMatch(name);
                try
                {
                    if ((bool)e.GetCachedPropertyValue(AutomationElement.IsValuePatternAvailableProperty))
                        n.value = n.secret ? "" : Safety.Mask((string)e.GetCachedPropertyValue(ValuePattern.ValueProperty) ?? "");
                }
                catch { }
                n.rect = new[] { (int)r.X, (int)r.Y, (int)r.Width, (int)r.Height };
                n.id = map.nodes.Count + 1;
                n.key = runtimeId + "|" + n.role + "|" + name;
                map.nodes.Add(n);
            }
            foreach (var n in map.nodes) n.risky = Safety.RunsInput(map) || Safety.IsRisky(Ends(n.name), map);
            var focus = Focus(new IntPtr(map.hwnd));
            if (focus != null) map.focused = focus[0] + " \"" + Safety.Mask(focus[1]) + "\"";
            return map;
        }

        // What a field holds, as far as the app tells.
        static string ValueOf(AutomationElement e)
        {
            try
            {
                object p;
                if (e.TryGetCurrentPattern(ValuePattern.Pattern, out p)) return ((ValuePattern)p).Current.Value ?? "";
                if (e.TryGetCurrentPattern(TextPattern.Pattern, out p)) return ((TextPattern)p).DocumentRange.GetText(4000) ?? "";
            }
            catch { }
            return "";
        }

        // The end of a long name matters as much as its start: that is where a file says it is a program.
        static string Ends(string name)
        {
            return name.Length <= 120 ? name : name.Substring(0, 90) + "…" + name.Substring(name.Length - 28);
        }

        // [role, label, value, "secret" or ""] of what has the keyboard, when this window is the one in front.
        static string[] Focus(IntPtr hwnd)
        {
            try
            {
                if (!Native.InFront(hwnd)) return null;
                var e = AutomationElement.FocusedElement;
                var f = e.Current;
                bool secret = f.IsPassword || Safety.Secret.IsMatch(f.Name ?? "");
                return new[] { f.ControlType.ProgrammaticName.Replace("ControlType.", ""), f.Name ?? "", secret ? "" : ValueOf(e), secret ? "secret" : "" };
            }
            catch { return null; }
        }

        // Menus and drop-downs this window's app has open as separate windows.
        static readonly Regex PopupClass = new Regex(@"^(#32768|Xaml_WindowedPopupClass|Microsoft\.UI\.Content\.PopupWindowSiteBridge|Chrome_WidgetWin_2)$");
        static List<IntPtr> Popups(IntPtr hwnd)
        {
            int pid = Native.Pid(hwnd);
            return Native.VisibleWindows().Where(h => h != hwnd && Native.Pid(h) == pid && PopupClass.IsMatch(Native.ClassName(h))).ToList();
        }

        static bool MenuOpen(IntPtr hwnd)
        {
            foreach (var h in Popups(hwnd))
                try { if (AutomationElement.FromHandle(h).FindFirst(TreeScope.Descendants, new PropertyCondition(AutomationElement.ControlTypeProperty, ControlType.MenuItem)) != null) return true; } catch { }
            return false;
        }

        static void Save(Map map)
        {
            var s = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            File.WriteAllText(StateFile, s.Serialize(new Dictionary<string, object> { { "hwnd", map.hwnd }, { "app", map.app } }));
        }

        static string LastWindow()
        {
            try
            {
                var d = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(StateFile));
                return Convert.ToString(d["hwnd"]);
            }
            catch { return null; }
        }

        // ---------- resolve ----------

        // Keys and symbols that apps label with words.
        static readonly Dictionary<string, string> Spoken = new Dictionary<string, string> {
            {"0","zero"},{"1","one"},{"2","two"},{"3","three"},{"4","four"},{"5","five"},{"6","six"},{"7","seven"},{"8","eight"},{"9","nine"},
            {"+","plus"},{"-","minus"},{"*","multiply by"},{"x","multiply by"},{"×","multiply by"},{"times","multiply by"},{"multiply","multiply by"},
            {"/","divide by"},{"÷","divide by"},{"divide","divide by"},{"=","equals"},{".","decimal separator"},{",","decimal separator"},
        };

        static readonly HashSet<string> Editable = new HashSet<string> { "Edit", "Document", "ComboBox" };

        static Node Resolve(Map map, string target, string near, bool editable = false)
        {
            // Only "[12]" is an id; a bare "7" is a label (a keypad key, a page number).
            var m = Regex.Match(target.Trim(), @"^\[(\d+)\]$");
            if (m.Success)
            {
                int id = int.Parse(m.Groups[1].Value);
                Map shown;
                if (!Shown.TryGetValue(map.hwnd, out shown))
                {
                    if (Serving) throw new Failure("Run see on this window before using [" + id + "].");
                    shown = map; // a one-off command has only this read
                }
                // The number belongs to the read the model saw: find that same control now, not the one that took its place.
                var was = shown.nodes.FirstOrDefault(n => n.id == id);
                if (was == null) throw new Failure("No control [" + id + "]. Run see again.");
                var hit = map.nodes.FirstOrDefault(n => n.key == was.key);
                if (hit == null && shown.nodes.Count(n => Same(n, was)) == 1)
                {
                    var now = map.nodes.Where(n => Same(n, was)).ToList();
                    if (now.Count == 1) hit = now[0]; // some apps rebuild a control and give it a new runtime id
                }
                if (hit == null) throw new Failure("[" + id + "] \"" + was.label + "\" changed or is gone. Run see again.");
                return hit;
            }
            var want = Norm(target);
            var pool = editable && map.nodes.Any(n => Editable.Contains(n.role)) ? map.nodes.Where(n => Editable.Contains(n.role)).ToList() : map.nodes;
            var ranked = pool.Select(n => new { n, score = Rank(Norm(n.label), want, Norm(n.automationId)) })
                                  .Where(x => x.score > 0).OrderByDescending(x => x.score).ToList();
            string spoken;
            if (ranked.Count == 0 && Spoken.TryGetValue(want, out spoken))   // "7" -> "Seven", "×" -> "Multiply by"
                ranked = pool.Select(n => new { n, score = Rank(Norm(n.label), spoken, "") })
                                  .Where(x => x.score > 0).OrderByDescending(x => x.score).ToList();
            if (ranked.Count == 0) throw new Failure("No visible control named \"" + target + "\". Run see and use a label from it.");
            var top = ranked.Where(x => x.score == ranked[0].score).Select(x => x.n).ToList();
            if (top.Count > 1 && !string.IsNullOrEmpty(near))
            {
                var anchor = Resolve(map, near, null);
                top = top.OrderBy(n => Dist(n, anchor)).ToList();
                return top[0];
            }
            // An item and the text or link inside it share a label: that is one control, not two.
            top = top.Where(n => !top.Any(o => o != n && o.id < n.id && o.label == n.label && Inside(n, o))).ToList();
            if (top.Count > 1)
            {
                // These get new numbers, added to the ones the model already has: those must keep their meaning.
                Map shown;
                if (!Shown.TryGetValue(map.hwnd, out shown)) Shown[map.hwnd] = shown = new Map { hwnd = map.hwnd };
                int next = shown.nodes.Count == 0 ? 1 : shown.nodes.Max(n => n.id) + 1;
                top = top.Take(8).Select(n => n.WithId(next++)).ToList();
                shown.nodes.AddRange(top);
                throw new Failure("\"" + target + "\" matches several controls: " + string.Join(", ", top.Select(n => "[" + n.id + "] " + n.role + " \"" + n.label + "\" at " + n.rect[0] + "," + n.rect[1])) + ". Use the [id], or near with a label beside the right one. If you can't tell which, ask the user.");
            }
            return top[0];
        }

        static bool Same(Node a, Node b) { return a.role == b.role && a.name == b.name; }

        static bool Inside(Node a, Node b)
        {
            return a.rect[0] >= b.rect[0] && a.rect[1] >= b.rect[1]
                && a.rect[0] + a.rect[2] <= b.rect[0] + b.rect[2] && a.rect[1] + a.rect[3] <= b.rect[1] + b.rect[3];
        }

        static int Rank(string label, string want, string autoId)
        {
            if (label == want) return 3;
            if (autoId == want) return 2;
            if (want.Length >= 3 && label.Contains(want)) return 1;
            return 0;
        }

        static double Dist(Node a, Node b)
        {
            double dx = a.rect[0] - b.rect[0], dy = a.rect[1] - b.rect[1];
            return dx * dx + dy * dy;
        }

        static string Norm(string s) { return Regex.Replace((s ?? "").ToLowerInvariant().Replace("&", ""), @"\s+", " ").Trim(); }

        // ---------- act ----------

        static Map Target(string app)
        {
            windowsBefore = Native.VisibleWindows();
            // Act in the window the last see looked at, unless an app is named.
            return Look(string.IsNullOrEmpty(app) ? LastWindow() : app);
        }

        // Runs only what is harmless, what the user allowed, or everything if they chose never to be asked.
        static void Gate(string key, string verb, string label, Node n, Map map, bool risky, string address = null, string field = null, string text = null)
        {
            if (AllowRisky) return;
            if (Approved != null)
            {
                if (Approved == key) return;
                throw new Failure("The window changed while the user was deciding, so nothing was done. Look at it again.");
            }
            if (!risky && address == null && !Ask) return;
            throw new NeedsAllow(new Dictionary<string, object> {
                { "key", key }, { "verb", verb }, { "label", label },
                { "app", map == null ? "" : map.app }, { "window", map == null ? "" : Safety.Mask(map.window) },
                { "rect", n == null ? null : n.rect }, { "address", address }, { "field", field }, { "text", text },
            });
        }

        // The control an action is about: the one the user allowed, or the one the model named.
        static Node Pick(Map map, string prefix, string target, string near, bool editable = false, bool withText = false)
        {
            Node n;
            if (Approved == null) n = Resolve(map, target, near, editable);
            else
            {
                n = map.nodes.FirstOrDefault(x => withText ? Approved.StartsWith(prefix + x.key + "|") : prefix + x.key == Approved);
                if (n == null) throw new Failure("That control went away while the user was deciding (menus close), so nothing was done. Look at the window again; for a menu command, use its keyboard shortcut.");
            }
            if (!n.enabled) throw new Failure("[" + n.id + "] " + n.label + " is disabled.");
            return n;
        }

        public static Dictionary<string, object> Click(string target, string app, string near, bool dbl, bool right)
        {
            var before = Target(app);
            var prefix = "click" + (dbl ? "2" : "") + (right ? "R" : "") + "|" + before.hwnd + "|";
            var n = Pick(before, prefix, target, near);
            Gate(prefix + n.key, dbl ? "double-click" : right ? "right-click" : "click", n.label, n, before, n.risky && (!right || Safety.RunsInput(before)));
            string how = null;
            if (!dbl && !right) how = Invoke(n.element);
            if (how == null)
            {
                Mouse(before, n, dbl, right);
                how = right ? "right-click" : dbl ? "double-click" : "mouse";
            }
            return After(before, "Clicked \"" + n.label + "\" (" + how + ")");
        }

        static string Invoke(AutomationElement e)
        {
            object p;
            if (e.TryGetCurrentPattern(InvokePattern.Pattern, out p)) { ((InvokePattern)p).Invoke(); return "invoke"; }
            if (e.TryGetCurrentPattern(TogglePattern.Pattern, out p)) { ((TogglePattern)p).Toggle(); return "toggle"; }
            if (e.TryGetCurrentPattern(SelectionItemPattern.Pattern, out p)) { ((SelectionItemPattern)p).Select(); return "select"; }
            if (e.TryGetCurrentPattern(ExpandCollapsePattern.Pattern, out p))
            {
                var ec = (ExpandCollapsePattern)p;
                if (ec.Current.ExpandCollapseState == ExpandCollapseState.Expanded) ec.Collapse(); else ec.Expand();
                return "expand";
            }
            return null;
        }

        // Mouse fallback needs the window in front; the user's pointer goes back where it was.
        static void Mouse(Map map, Node n, bool dbl, bool right)
        {
            Native.POINT old;
            Native.GetCursorPos(out old);
            var hwnd = new IntPtr(map.hwnd);
            Native.Front(hwnd);
            Thread.Sleep(80);
            var popups = Popups(hwnd);
            var r = n.element.Current.BoundingRectangle; // where it is now: coming to the front can move or close things
            if (r.IsEmpty) throw new ElementNotAvailableException();
            var at = new Native.POINT { X = (int)(r.X + r.Width / 2), Y = (int)(r.Y + r.Height / 2) };
            var under = Native.GetAncestor(Native.WindowFromPoint(at), 2 /* GA_ROOT */);
            if (Native.GetAncestor(under, 3) != Native.GetAncestor(hwnd, 3) && !popups.Contains(under))
                throw new Failure("Another window covers \"" + n.label + "\", so it was not clicked. Ask the user to move it, or use a keyboard shortcut.");
            Native.SetCursorPos(at.X, at.Y);
            uint down = right ? 0x0008u : 0x0002u, up = right ? 0x0010u : 0x0004u;
            for (int i = 0; i < (dbl ? 2 : 1); i++) Native.Send(Native.Mouse(down), Native.Mouse(up));
            Thread.Sleep(60);
            Native.SetCursorPos(old.X, old.Y);
        }

        public static Dictionary<string, object> Type(string target, string text, string app, bool submit, bool append)
        {
            var before = Target(app);
            var hwnd = new IntPtr(before.hwnd);
            var prefix = (submit ? "submit|" : "type|") + before.hwnd + "|";
            var n = Pick(before, prefix, target, null, true, true); // typing goes into fields, never a same-named menu
            if (n.secret) throw new Failure("\"" + n.label + "\" is a secret field. The user must type it.");
            object p;
            bool byValue = !submit && n.element.TryGetCurrentPattern(ValuePattern.Pattern, out p) && !((ValuePattern)p).Current.IsReadOnly;
            // A line break sent as a key is an Enter.
            bool enter = submit || (!byValue && Regex.IsMatch(text, "[\r\n]"));
            // What will be in the field when Enter is pressed, not just the part typed now.
            var old = ValueOf(n.element);
            var final = append ? old.TrimEnd('\r', '\n') + text : text;
            string address = null;
            bool harmless = !enter || Safety.EnterIsHarmless(n.name + " " + n.automationId, before, final, out address);
            Gate(prefix + n.key + "|" + final, enter ? "type and press Enter in" : "type into", n.label, n, before, n.risky || !harmless || Safety.IsFormula(before.app, final), address, null, final);
            string how;
            if (byValue)
            {
                var vp = (ValuePattern)n.element.GetCurrentPattern(ValuePattern.Pattern);
                vp.SetValue(append ? vp.Current.Value + text : text);
                how = "value";
            }
            else
            {
                Native.Front(hwnd);
                n.element.SetFocus();
                Thread.Sleep(60);
                Native.MustBeInFront(hwnd);
                Keys(append ? "ctrl+end" : "ctrl+a");
                // Classic text boxes ignore Ctrl+A: empty the field directly where that is possible.
                if (!append && n.element.TryGetCurrentPattern(ValuePattern.Pattern, out p) && !((ValuePattern)p).Current.IsReadOnly) ((ValuePattern)p).SetValue("");
                Native.TypeUnicode(text);
                if (submit)
                {
                    // Never send what was in the field before along with the new text. (A console shows its whole history.)
                    var left = Norm(old);
                    if (!append && left.Length > 0 && !Norm(final).Contains(left) && !Safety.RunsInput(before))
                    {
                        Thread.Sleep(100);
                        if (Norm(ValueOf(n.element)).Contains(left))
                            throw new Failure("\"" + n.label + "\" still holds its old text, so Enter was not pressed. Clear the field first.");
                    }
                    Native.MustBeInFront(hwnd);
                    Keys("enter");
                }
                how = "keys";
            }
            return After(before, "Typed into \"" + n.label + "\" (" + how + ")");
        }

        // One key with its modifiers, read once: what is checked is what is sent.
        class Combo
        {
            public List<ushort> mods = new List<ushort>();
            public ushort vk;
            public string key; // "enter", "delete", "f5", "s"
            public string mod = ""; // "ctrl+shift+", always in this order
            public bool Is(string combo) { return mod + key == combo; }
            public override string ToString() { return mod + key; }
        }

        static Combo Parse(string combo)
        {
            var c = new Combo();
            // "ctrl++" and "+" mean the plus key.
            var text = (combo ?? "").Trim(' ').ToLowerInvariant();
            var parts = Regex.Replace(text, @"(^|\+)\+$", "$1plus").Split('+').Select(x => x.Trim(' ')).ToList();
            var named = new HashSet<string>();
            foreach (var raw in parts)
            {
                var part = raw == "control" ? "ctrl" : raw == "return" ? "enter" : raw == "del" ? "delete" : raw == "escape" ? "esc" : raw;
                ushort vk;
                if (part == "ctrl" || part == "shift" || part == "alt" || part == "win") { named.Add(part); continue; }
                if (c.key != null) throw new Failure("\"" + combo + "\" has more than one key. Press them one at a time, or use type for text.");
                c.key = part;
                if (VK.TryGetValue(part, out vk)) c.vk = vk;
                else if (Regex.IsMatch(part, @"^f([1-9]|1[0-2])$")) c.vk = (ushort)(0x70 + int.Parse(part.Substring(1)) - 1);
                else if (part == "plus" || (part.Length == 1 && !char.IsControl(part[0]) && !char.IsWhiteSpace(part[0])))
                {
                    short scan = Native.VkKeyScan(part == "plus" ? '+' : part[0]);
                    int shift = (scan >> 8) & 0xFF;
                    if (scan == -1 || (shift & 6) != 0) throw new Failure("There is no single key for \"" + part + "\". Use type for text.");
                    c.vk = (ushort)(scan & 0xFF);
                    if ((shift & 1) != 0) named.Add("shift");
                }
                else throw new Failure("Unknown key \"" + raw + "\".");
            }
            if (c.key == null && named.Count == 1) // Alt opens a menu, Win the Start menu
            {
                c.key = named.First();
                c.vk = VK[c.key];
                named.Clear();
            }
            if (c.key == null) throw new Failure("\"" + combo + "\" names no key to press.");
            foreach (var m in new[] { "ctrl", "shift", "alt", "win" })
                if (named.Contains(m)) { c.mods.Add(VK[m]); c.mod += m + "+"; }
            if (c.Is("win+l")) throw new Failure("win+l is not allowed.");
            return c;
        }

        // Roles where Enter and Space are a click on the thing that has the focus.
        static readonly HashSet<string> Clickable = new HashSet<string> { "Button", "CheckBox", "Hyperlink", "ListItem", "MenuItem", "RadioButton", "SplitButton", "TabItem", "TreeItem", "DataItem" };

        // Shortcuts that delete, send or confirm are as risky as the buttons they stand for.
        static bool IsRiskyKey(Combo c, string[] focus, Map map, out string address)
        {
            address = null;
            bool enter = c.key == "enter", delete = c.key == "delete" || c.key == "backspace";
            if (c.Is("ctrl+d") || c.Is("alt+s")) return true;
            if (Safety.RunsInput(map) && (enter || c.Is("ctrl+m") || c.Is("ctrl+j") || c.Is("ctrl+v") || c.Is("ctrl+shift+v"))) return true;
            if (Safety.IsBrowser(map.app) && c.Is("ctrl+shift+l")) return true; // paste and go
            if (Safety.IsFormula(map.app, c.key) || (Safety.IsExcel(map.app) && (c.key == "plus" || c.Is("ctrl+v") || c.Is("ctrl+shift+v")))) return true;
            if (!enter && !delete && c.key != "space") return false;
            bool edits = (c.Is("shift+enter") || c.Is("ctrl+backspace") || c.Is("ctrl+delete")) && Safety.IsEditor(map.app) && focus != null && Editable.Contains(focus[0]);
            if ((enter || delete) && c.mod != "" && !edits) return true;
            if (c.key == "space" && c.mod != "") return false; // menus and input languages
            if (focus == null) return true; // nothing to judge by

            // Delete and Backspace edit text; elsewhere they remove files, mail or items.
            bool editable = Editable.Contains(focus[0]);
            if (delete) return !editable;
            if (Clickable.Contains(focus[0])) return Safety.IsRisky(Ends(focus[1]), map);
            if (c.key == "space") return !editable;
            return !editable || !Safety.EnterIsHarmless(focus[1], map, focus[2], out address);
        }

        public static Dictionary<string, object> Press(string combo, string app)
        {
            var c = Parse(combo);
            var before = Target(app);
            var hwnd = new IntPtr(before.hwnd);
            string[] focus = null;
            Native.Front(hwnd);
            var key = "";
            // The window needs a moment to put the focus back after it comes to the front.
            for (int i = 0; i < 8; i++)
            {
                Thread.Sleep(60);
                focus = Focus(hwnd);
                key = "press|" + before.hwnd + "|" + c + "|" + (focus == null ? "" : string.Join("|", focus));
                if (Approved == null ? focus != null : Approved == key) break;
            }
            // Typing one key at a time, or pasting, is still typing.
            bool types = c.mod == "" || c.mod == "shift+" ? c.key.Length == 1 || c.key == "plus" : c.Is("ctrl+v") || c.Is("ctrl+shift+v");
            if (types && (focus == null || focus[3] == "secret"))
                throw new Failure(focus == null ? "Can't tell which field has the focus, so nothing was typed. Click the field first." : "The focus is in a secret field. The user must type it.");
            string address;
            bool risky = IsRiskyKey(c, focus, before, out address);
            // For Enter, say what it would send.
            bool sends = c.key == "enter" && focus != null && Editable.Contains(focus[0]);
            Gate(key, "press", c.ToString(), null, before, risky, address, sends ? focus[1] : null, sends ? focus[2] : null);
            Native.MustBeInFront(hwnd);
            Send(c);
            return After(before, "Pressed " + c);
        }

        // Moves the page or list under a label, or the biggest one in the window.
        public static Dictionary<string, object> Scroll(string direction, string target, string app)
        {
            var before = Target(app);
            var down = direction == "down" || direction == "bottom";
            var scrollable = new PropertyCondition(AutomationElement.IsScrollPatternAvailableProperty, true);
            var win = AutomationElement.FromHandle(new IntPtr(before.hwnd));
            AutomationElement pane = null;
            if (!string.IsNullOrEmpty(target))
                for (var e = Resolve(before, target, null).element; e != null && pane == null; e = TreeWalker.ControlViewWalker.GetParent(e))
                    if (CanScroll(e)) pane = e;
            if (pane == null)
                pane = win.FindAll(TreeScope.Descendants, scrollable).Cast<AutomationElement>().Where(CanScroll)
                    .OrderByDescending(e => { var r = e.Current.BoundingRectangle; return r.IsEmpty ? 0 : r.Width * r.Height; }).FirstOrDefault();
            if (pane == null)
            {
                Wheel(before, down);
                return After(before, "Scrolled " + direction + " (mouse wheel)");
            }
            var sp = (ScrollPattern)pane.GetCurrentPattern(ScrollPattern.Pattern);
            var was = sp.Current.VerticalScrollPercent;
            if (direction == "top" || direction == "bottom") sp.SetScrollPercent(ScrollPattern.NoScroll, down ? 100 : 0);
            else sp.ScrollVertical(down ? ScrollAmount.LargeIncrement : ScrollAmount.LargeDecrement);
            Thread.Sleep(200);
            var now = sp.Current.VerticalScrollPercent;
            return After(before, Math.Abs(now - was) < 0.01 ? "Already at the " + (down ? "end" : "top") + ", nothing moved" : "Scrolled " + direction + " (now at " + Math.Round(now) + "%)");
        }

        static bool CanScroll(AutomationElement e)
        {
            try
            {
                object p;
                return !e.Current.IsOffscreen && e.TryGetCurrentPattern(ScrollPattern.Pattern, out p) && ((ScrollPattern)p).Current.VerticallyScrollable;
            }
            catch { return false; }
        }

        static void Wheel(Map map, bool down)
        {
            Native.POINT old;
            Native.GetCursorPos(out old);
            var hwnd = new IntPtr(map.hwnd);
            Native.Front(hwnd);
            var r = AutomationElement.FromHandle(hwnd).Current.BoundingRectangle;
            Native.SetCursorPos((int)(r.X + r.Width / 2), (int)(r.Y + r.Height / 2));
            Thread.Sleep(40);
            Native.Send(Native.Mouse(0x0800 /* WHEEL */, down ? -600 : 600));
            Thread.Sleep(150);
            Native.SetCursorPos(old.X, old.Y);
        }

        static readonly Dictionary<string, ushort> VK = new Dictionary<string, ushort> {
            {"ctrl",0x11},{"control",0x11},{"shift",0x10},{"alt",0x12},{"win",0x5B},{"enter",0x0D},{"return",0x0D},
            {"esc",0x1B},{"escape",0x1B},{"tab",0x09},{"space",0x20},{"backspace",0x08},{"delete",0x2E},{"del",0x2E},
            {"home",0x24},{"end",0x23},{"pageup",0x21},{"pagedown",0x22},{"left",0x25},{"up",0x26},{"right",0x27},{"down",0x28},
        };

        static void Keys(string combo) { Send(Parse(combo)); }

        static void Send(Combo c)
        {
            var seq = new List<Native.INPUT>();
            foreach (var m in c.mods) seq.Add(Native.Key(m, false));
            seq.Add(Native.Key(c.vk, false));
            seq.Add(Native.Key(c.vk, true));
            for (int i = c.mods.Count - 1; i >= 0; i--) seq.Add(Native.Key(c.mods[i], true));
            Native.Send(seq.ToArray());
        }

        // Re-read and report what changed: a click isn't success until the state says so.
        static Dictionary<string, object> After(Map before, string did)
        {
            if (Native.Borrowed != IntPtr.Zero)
            {
                Thread.Sleep(150);
                if (!MenuOpen(new IntPtr(before.hwnd))) Native.Restore(); // giving the focus back would close the menu
            }
            // Wait for a change, then for it to settle (two reads in a row agree): pages keep loading after a click.
            Map after = null;
            string last = null;
            bool changed = false;
            var clock = Stopwatch.StartNew();
            while (clock.ElapsedMilliseconds < 3000)
            {
                Thread.Sleep(changed ? 300 : 200);
                try { after = SeeOnce(AutomationElement.FromHandle(new IntPtr(before.hwnd))); }
                catch (ElementNotAvailableException) { after = null; break; } // the window closed
                catch (Failure) { after = null; break; }
                catch (ArgumentException) { after = null; break; }
                var d = after.Digest();
                if (!changed) { changed = d != before.Digest(); if (!changed && clock.ElapsedMilliseconds > 1500) break; }
                else if (d == last) break;
                last = d;
            }
            if (after != null) { Save(after); Shown[after.hwnd] = after; }
            else Shown.Remove(before.hwnd);
            var r = new Dictionary<string, object>();
            r["ok"] = true;
            r["did"] = did;
            r["changed"] = after == null || after.Digest() != before.Digest();
            var opened = Native.VisibleWindows().Where(h => !windowsBefore.Contains(h) && Native.Title(h).Length > 0 && Native.Pid(h) != OwnerPid)
                .Select(h => "New window " + h + " \"" + Safety.Mask(Native.Title(h)) + "\": use that number as app to work in it.");
            r["map"] = string.Join("\n", opened.Concat(new[] { after == null ? "The window closed." : after.Describe() }));
            return r;
        }

        public static string Windows()
        {
            var lines = new List<string>();
            foreach (AutomationElement w in AutomationElement.RootElement.FindAll(TreeScope.Children, Condition.TrueCondition))
            {
                try
                {
                    var c = w.Current;
                    if (string.IsNullOrEmpty(c.Name) || c.ProcessId == OwnerPid) continue;
                    var min = Native.IsIconic(new IntPtr(c.NativeWindowHandle));
                    if (c.IsOffscreen && !min) continue;
                    lines.Add(string.Format("{0} {1} \"{2}\"{3}", c.NativeWindowHandle, Process.GetProcessById(c.ProcessId).ProcessName, c.Name, min ? " (minimized)" : ""));
                }
                catch { }
            }
            return string.Join("\n", lines);
        }
    }

    static class Program
    {
        [STAThread]
        static int Main(string[] argv)
        {
            Native.SetProcessDPIAware(); // UIA rects are physical pixels; mouse must match
            Console.OutputEncoding = new UTF8Encoding(false);
            var args = argv.ToList();
            Hands.AllowRisky = args.Remove("--allow-risky");
            var owner = Environment.GetEnvironmentVariable("BUDDY_HANDS_OWNER_PID");
            int ownerPid;
            if (owner != null && int.TryParse(owner, out ownerPid)) Hands.OwnerPid = ownerPid;
            Hands.Serving = args.Count == 1 && args[0] == "--serve";
            if (Hands.Serving) return Serve();
            var r = Run(args);
            Console.WriteLine(r.ContainsKey("text") ? r["text"] : new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(r));
            return (bool)r["ok"] ? 0 : 1;
        }

        static int Serve()
        {
            var json = new JavaScriptSerializer { MaxJsonLength = int.MaxValue };
            string line;
            // The app writes UTF-8. Console.In would decode it with the console's legacy code page
            // (850/437), turning "ações" into "a├º├Áes" before it is typed anywhere.
            var input = new StreamReader(Console.OpenStandardInput(), new UTF8Encoding(false));
            while ((line = input.ReadLine()) != null)
            {
                Dictionary<string, object> r;
                try
                {
                    var req = json.Deserialize<Dictionary<string, object>>(line);
                    var args = ((System.Collections.ArrayList)req["args"]).Cast<object>().Select(Convert.ToString).ToList();
                    Hands.AllowRisky = req.ContainsKey("allowRisky") && Convert.ToBoolean(req["allowRisky"]);
                    Hands.Ask = req.ContainsKey("ask") && Convert.ToBoolean(req["ask"]);
                    Hands.Approved = req.ContainsKey("approved") ? Convert.ToString(req["approved"]) : null;
                    r = Run(args);
                    if (req.ContainsKey("id")) r["id"] = req["id"];
                }
                catch (Exception e) { r = new Dictionary<string, object> { { "ok", false }, { "error", e.Message } }; }
                Console.WriteLine(json.Serialize(r));
                Console.Out.Flush();
            }
            return 0;
        }

        static string Opt(List<string> a, string name)
        {
            int i = a.IndexOf(name);
            if (i < 0 || i + 1 >= a.Count) return null;
            var v = a[i + 1];
            a.RemoveRange(i, 2);
            return v;
        }

        static bool Flag(List<string> a, string name) { return a.Remove(name); }

        static Dictionary<string, object> Run(List<string> a)
        {
            var sw = Stopwatch.StartNew();
            var r = new Dictionary<string, object>();
            try
            {
                if (a.Count == 0) throw new Failure("Usage: windows | open <target> | show <app> | see [app] | read [app] [--offset N] | click <label|[id]> [near <label>] [double|right] [in <app>] | type <field> \"text\" [submit|append] [in <app>] | press \"ctrl+s\" [in <app>] | scroll up|down|top|bottom [at <label>] [in <app>]");
                var verb = a[0];
                a.RemoveAt(0);
                // What to act on comes first and is taken as is, so typing the word "in" or "submit" stays text.
                int count = Math.Min(a.Count, verb == "type" ? 2 : verb == "click" || verb == "press" || verb == "open" || verb == "scroll" ? 1 : 0);
                var what = a.Take(count).ToList();
                a.RemoveRange(0, count);
                var app = Opt(a, "in");
                switch (verb)
                {
                    case "see":
                        var map = Hands.See(a.Count > 0 ? a[0] : app);
                        r["ok"] = true; r["text"] = map.Describe() + "\n(" + map.ms + " ms, " + map.nodes.Count + " controls)";
                        break;
                    case "click":
                        var near = Opt(a, "near");
                        bool dbl = Flag(a, "double"), right = Flag(a, "right");
                        if (count != 1) throw new Failure("click <label|[id]>");
                        r = Hands.Click(what[0], app, near, dbl, right);
                        break;
                    case "type":
                        bool submit = Flag(a, "submit"), append = Flag(a, "append");
                        if (count != 2) throw new Failure("type <field|[id]> \"text\"");
                        r = Hands.Type(what[0], what[1], app, submit, append);
                        break;
                    case "press":
                        if (count != 1) throw new Failure("press \"ctrl+s\"");
                        r = Hands.Press(what[0], app);
                        break;
                    case "scroll":
                        var at = Opt(a, "at");
                        if (count != 1 || !Regex.IsMatch(what[0], "^(up|down|top|bottom)$")) throw new Failure("scroll up|down|top|bottom [at <label>]");
                        r = Hands.Scroll(what[0], at, app);
                        break;
                    case "open":
                        if (count != 1) throw new Failure("open \"<app|folder|file|url|ms-settings:page>\"");
                        r["ok"] = true; r["text"] = Hands.Open(what[0]);
                        break;
                    case "show":
                        if (a.Count != 1) throw new Failure("show <app>");
                        r["ok"] = true; r["text"] = Hands.Show(a[0]);
                        break;
                    case "read":
                        var off = Opt(a, "--offset");
                        r["ok"] = true; r["text"] = Hands.Read(a.Count > 0 ? a[0] : app, off == null ? 0 : int.Parse(off));
                        break;
                    case "windows":
                        r["ok"] = true; r["text"] = Hands.Windows();
                        break;
                    default:
                        throw new Failure("Unknown verb \"" + verb + "\".");
                }
            }
            catch (NeedsAllow f) { Native.Restore(); r = new Dictionary<string, object> { { "ok", false }, { "error", f.Message }, { "allow", f.What } }; }
            catch (Failure f) { Native.Restore(); r = new Dictionary<string, object> { { "ok", false }, { "error", f.Message } }; }
            catch (ElementNotAvailableException) { Native.Restore(); r = new Dictionary<string, object> { { "ok", false }, { "error", "That control went away. Run see again." } }; }
            catch (Exception e) { Native.Restore(); r = new Dictionary<string, object> { { "ok", false }, { "error", e.GetType().Name + ": " + e.Message } }; }
            r["ms"] = sw.ElapsedMilliseconds;
            if (r.ContainsKey("text") && !(bool)r["ok"]) r.Remove("text");
            return r;
        }
    }
}
