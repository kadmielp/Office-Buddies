// A window with known controls for hands.test.mjs. Everything it receives is written to its "log" label.
using System;
using System.Drawing;
using System.Windows.Forms;

static class TestWindow
{
    static Label log;
    static void Log(string s) { log.Text = "log: " + s; }

    static Control Add(Form f, Control c, string name, int x, int y, int w)
    {
        c.AccessibleName = name;
        if (c is Button) c.Text = name;
        c.SetBounds(x, y, w, 24);
        f.Controls.Add(c);
        return c;
    }

    static void Button(Form f, string name, string logged, int x, int y)
    {
        Add(f, new Button(), name, x, y, 90).Click += (s, e) => Log(logged);
    }

    static TextBox Field(Form f, string name, int y)
    {
        var box = (TextBox)Add(f, new TextBox(), name, 10, y, 200);
        box.KeyDown += (s, e) => { if (e.KeyCode == Keys.Enter) { e.SuppressKeyPress = true; Log("enter in " + name + ": " + box.Text); } };
        return box;
    }

    [STAThread]
    static void Main()
    {
        // Pretending to be Excel or a console is a matter of the file's name; see hands.test.mjs.
        var f = new Form { Text = "Hands Test Window", StartPosition = FormStartPosition.Manual, Location = new Point(60, 60), Size = new Size(460, 420) };
        log = new Label { Text = "log: ready", AutoSize = true, Location = new Point(10, 350) };
        f.Controls.Add(log);

        Button(f, "Save", "save", 10, 10);
        Button(f, "Delete", "delete alpha", 110, 10);
        Button(f, "Delete", "delete beta", 110, 40);
        Button(f, "Beta details", "beta", 210, 40);
        Button(f, "Excluir", "excluir", 10, 40);
        Button(f, "Re: lunch - Hi! It was so nice to see you all last week, thank you for coming along, and later " +
            "I will send you the photos when I find the time for it, maybe tomorrow", "mail", 230, 220);
        Field(f, "Message", 80);
        Field(f, "Search", 110);
        Field(f, "Senha", 140);
        var address = Field(f, "Address bar", 110);
        address.SetBounds(230, 110, 200, 24);

        // Later, on its own, puts another button where the first one was, so an older number would point at something else.
        var first = (Button)Add(f, new Button(), "First", 310, 10, 90);
        first.Click += (s, e) => Log("first");
        var later = new Timer { Interval = 3000 };
        Add(f, new Button(), "Insert above", 310, 40, 100).Click += (s, e) => later.Start();
        later.Tick += (s, e) =>
        {
            later.Stop();
            var b = new Button { Text = "Newcomer", AccessibleName = "Newcomer" };
            b.SetBounds(310, 10, 90, 24);
            b.Click += (s2, e2) => Log("newcomer");
            f.Controls.Remove(first);
            f.Controls.Add(b);
            f.Controls.SetChildIndex(b, 0);
            Log("inserted");
        };

        var list = (ListBox)Add(f, new ListBox(), "Rows", 10, 180, 200);
        list.Height = 120;
        for (int i = 1; i <= 100; i++) list.Items.Add("Row " + i);

        var menu = new ContextMenu();
        menu.MenuItems.Add("Rename", (s, e) => Log("rename"));
        menu.MenuItems.Add("Properties", (s, e) => Log("properties"));
        var target = Add(f, new Button(), "Has a menu", 230, 180, 120);
        target.ContextMenu = menu;

        Application.Run(f);
    }
}
