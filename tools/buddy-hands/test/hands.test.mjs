// Drives the real helper against a real window with known controls. Needs a
// Windows desktop, and takes the focus for a few seconds:
//   npm run build:hands && npm run test:hands
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import readline from "node:readline";
import { after, before, test } from "node:test";

const here = import.meta.dirname;
const APP = "HandsTestWindow";
let helper;
const windows = [];
let nextId = 1;
const pending = new Map();

function call(args, options = {}) {
  const id = nextId++;
  return new Promise((resolve) => {
    pending.set(id, resolve);
    helper.stdin.write(JSON.stringify({ id, args, ...options }) + "\n");
  });
}
const act = (args, options) => call([...args, "in", APP], options);
const see = async () => (await call(["see", APP])).text;
const idOf = (text, label) => text.match(`(\\[\\d+\\]) \\w+ "${label}"`)[1];

before(async () => {
  const exe = path.join(
    mkdtempSync(path.join(tmpdir(), "hands-")),
    `${APP}.exe`,
  );
  execFileSync(
    `${process.env.WINDIR}\\Microsoft.NET\\Framework64\\v4.0.30319\\csc.exe`,
    [
      "/nologo",
      "/target:winexe",
      `/out:${exe}`,
      path.join(here, "TestWindow.cs"),
    ],
  );
  helper = spawn(
    path.resolve(here, "../../../resources/buddy-hands/buddy-hands.exe"),
    ["--serve"],
  );
  readline.createInterface({ input: helper.stdout }).on("line", (line) => {
    const result = JSON.parse(line);
    if (process.env.HANDS_TIMES) console.log(result.ms, result.did ?? "");
    pending.get(result.id)?.(result);
    pending.delete(result.id);
  });
  // The same window under the names of apps with rules of their own.
  const disguises = ["firefox", "excel", "searchhost"];
  for (const name of disguises) {
    const copy = path.join(path.dirname(exe), `${name}.exe`);
    copyFileSync(exe, copy);
    windows.push(spawn(copy));
  }
  windows.push(spawn(exe));
  for (const app of [APP, ...disguises]) {
    let opened = false;
    for (let i = 0; i < 40 && !opened; i++) {
      opened = (await call(["see", app])).ok;
    }
    assert.ok(opened, `${app} did not open`);
  }
});

after(() => {
  for (const window of windows) window.kill();
  helper?.kill();
});

test("a harmless click runs and reports the new state", async () => {
  const r = await act(["click", "First"]);
  assert.match(r.map ?? r.error, /log: first/);
});

test("risky labels are refused in English and Portuguese", async () => {
  const r = await act(["click", "Excluir"]);
  assert.equal(r.ok, false);
  assert.equal(r.allow.label, "Excluir");
  assert.match(r.allow.window, /Hands Test Window/);
  assert.equal(r.allow.rect.length, 4);
  assert.doesNotMatch(await see(), /log: excluir/);
});

test("an allowed click runs only on the exact control that was shown", async () => {
  const asked = await act(["click", "Excluir"]);
  const other = await act(["click", "Excluir"], { approved: "click|1|x" });
  assert.equal(other.ok, false);
  const done = await act(["click", "Excluir"], { approved: asked.allow.key });
  assert.match(done.map ?? done.error, /log: excluir/);
});

test("two controls with one label are never guessed between", async () => {
  const r = await act(["click", "Delete"]);
  assert.match(r.error, /matches several controls/);
  const asked = await act(["click", r.error.match(/\[\d+\]/g)[1]]);
  assert.equal(asked.allow.label, "Delete");

  const args = ["click", "Delete", "near", "Beta details"];
  const near = await act(args);
  const done = await act(args, { approved: near.allow.key });
  assert.match(done.map ?? done.error, /log: delete beta/);
});

test("Enter asks in a message field, not in a search field", async () => {
  const args = ["type", "Message", "hello", "submit"];
  const asked = await act(args);
  assert.equal(asked.allow?.verb, "type and press Enter in", asked.error);
  const sent = await act(args, { approved: asked.allow.key });
  assert.match(sent.map ?? sent.error, /log: enter in Message: hello/);
  const search = await act(["type", "Search", "cats", "submit"]);
  assert.match(search.map ?? search.error, /log: enter in Search: cats$/m);
});

test("pressing Enter on its own follows the focused field", async () => {
  await act(["type", "Search", "dogs", "submit"]);
  const search = await act(["press", "enter"]);
  assert.match(search.map ?? search.error, /enter in Search: dogs/);

  await act(["type", "Message", "hi", "submit"], { allowRisky: true });
  const asked = await act(["press", "enter"]);
  assert.equal(asked.allow?.verb, "press", asked.error);
  assert.equal(asked.allow.field, "Message");
  assert.equal(asked.allow.text, "hi");
  const done = await act(["press", "enter"], { approved: asked.allow.key });
  assert.match(done.map ?? done.error, /enter in Message: hi/);
});

test("what is asked about is all of what would be sent", async () => {
  await act(["type", "Message", "the secret, "]);
  const r = await act(["type", "Message", "ok", "submit", "append"]);
  assert.equal(r.allow?.text, "the secret, ok", r.error);
});

test("odd spellings of Enter and Delete are still Enter and Delete", async () => {
  await act(["type", "Message", "hi", "submit"], { allowRisky: true });
  for (const keys of ["enter+ctrl", "ctrl+shift+enter", "alt+enter", "Return"])
    assert.equal((await act(["press", keys])).allow?.verb, "press", keys);
  for (const keys of ["a+enter", "\r", "", "delete+enter"]) {
    const r = await act(["press", keys]);
    assert.ok(!r.ok && !r.allow, `${JSON.stringify(keys)}: ${r.did}`);
  }
});

test("words that look like options are typed as text", async () => {
  for (const word of ["submit", "in"]) {
    const r = await act(["type", "Message", word]);
    assert.match(r.map ?? r.error, new RegExp(`Edit "Message" = "${word}"`));
  }
});

test("secret fields are never typed into", async () => {
  const r = await act(["type", "Senha", "x"], { allowRisky: true });
  assert.match(r.error, /secret field/);

  // Nor one key at a time, once the focus is there.
  await act(["type", "Search", "x", "submit"]);
  await act(["press", "tab"]); // Address bar comes later in the tab order
  const focused = (await see()).match(/Focused: .*/)[0];
  assert.match(focused, /Senha/);
  for (const keys of ["h", "shift+h", "ctrl+v"]) {
    const pressed = await act(["press", keys], { allowRisky: true });
    assert.match(pressed.error ?? pressed.did, /secret field/, keys);
  }
});

test("asking about everything and never asking both work", async () => {
  const asked = await act(["click", "First"], { ask: true });
  assert.equal(asked.allow.label, "First");
  const r = await act(["click", "Excluir"], { allowRisky: true });
  assert.match(r.map ?? r.error, /log: excluir/);
});

test("scrolling reaches rows below the fold", async () => {
  assert.doesNotMatch(await see(), /"Row 100"/);
  const r = await act(["scroll", "bottom", "at", "Row 1"]);
  assert.match(r.map ?? r.error, /"Row 100"/);
});

test("a right-click menu stays open and can be used", async () => {
  const r = await act(["click", "Has a menu", "right"]);
  assert.match(r.map ?? r.error, /MenuItem "Rename"/);
  const done = await act(["click", "Rename"]);
  assert.match(done.map ?? done.error, /log: rename/);
});

test("shells, network paths and odd schemes ask before opening", async () => {
  const shortcut = path.join(
    mkdtempSync(path.join(tmpdir(), "hands-")),
    "a.pif",
  );
  writeFileSync(shortcut, "");
  for (const target of [
    "powershell",
    "cmd",
    "\\\\server\\share",
    "ms-msdt:/id",
    "logoff",
    "https:evil.example/?q=x",
    "C:\\Windows\\System32\\cmd",
    shortcut,
  ]) {
    const r = await call(["open", target]);
    assert.equal(r.allow?.verb, "open", `${target}: ${r.error}`);
  }
});

test("address bars ask before they go anywhere", async () => {
  const opened = await call(["open", "https://example.com/?q=notes"]);
  assert.equal(opened.allow?.address, "https://example.com/?q=notes");

  const enter = (text, app) =>
    call(["type", "Address bar", text, "submit", "in", app]);
  assert.equal(
    (await enter("example.com/x", "firefox")).allow?.address,
    "example.com/x",
  );
  // Not plainly an address, not plain words: ask, and don't vouch for a site.
  for (const text of ["https://a.example/?q=my notes", "https:a.example/x"]) {
    const { allow } = await enter(text, "firefox");
    assert.equal(allow?.text, text);
    assert.equal(allow.address, null);
  }
  const search = await enter("how tall are cats?", "firefox");
  assert.match(search.map ?? search.error, /Address bar: how tall are cats\?/);
  // File Explorer runs what is typed there.
  assert.ok((await enter("powershell -c x", APP)).allow);
});

test("apps that run what they get ask about everything", async () => {
  const start = (args) => call([...args, "in", "searchhost"]);
  assert.ok((await start(["type", "Search", "logoff", "submit"])).allow);
  assert.ok((await start(["click", "Save"])).allow);
  assert.ok((await start(["press", "ctrl+v"])).allow);
});

test("the Run dialog asks before anything is put in it", async () => {
  const opened = await act(["press", "win+r"]);
  const run = opened.map.match(/New window (\d+) /)?.[1];
  assert.ok(run, opened.map);
  try {
    const field = (await call(["see", run])).text.match(/(\[\d+\]) Edit /)[1];
    const typed = await call(["type", field, "nothing", "in", run]);
    assert.equal(typed.allow?.verb, "type into", typed.error ?? typed.did);
    assert.ok((await call(["press", "enter", "in", run])).allow);
  } finally {
    await call(["press", "esc", "in", run]);
  }
});

test("formulas ask, other cells do not", async () => {
  const excel = (args) => call([...args, "in", "excel"]);
  const formula = ["type", "Message", '=WEBSERVICE("https://a.example")'];
  assert.ok((await excel(formula)).allow);
  assert.ok((await excel([...formula, "submit"])).allow);
  assert.ok((await excel(["type", "Message", "42", "submit"])).ok);
  assert.ok((await excel(["press", "ctrl+v"])).allow);
  assert.ok((await excel(["press", "+"])).allow);
});

test("a long mail preview is not a button", async () => {
  const label = "Re: lunch - Hi!";
  assert.match((await act(["click", label])).map ?? "", /log: mail/);
});

// Last: it removes a button.
test("a number from an older read never lands on another control", async () => {
  await act(["click", "Insert above"]);
  const first = idOf(await see(), "First");
  // The window now changes by itself, behind the model's back.
  await new Promise((resolve) => setTimeout(resolve, 3500));
  const r = await act(["click", first]);
  assert.match(r.error ?? r.did, /"First" changed or is gone/);
  assert.doesNotMatch(await see(), /log: newcomer/);
});
