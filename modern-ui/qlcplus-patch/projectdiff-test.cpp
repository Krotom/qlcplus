// Standalone checks of ProjectDiff::describe (QtCore only).
#include <cstdio>
#include <QByteArray>
#include <QStringList>
#include "projectdiff.h"

static int failures = 0;
static void expect(bool ok, const char *what, const QStringList &got = QStringList())
{
    if (ok) return;
    failures++;
    std::printf("FAIL: %s\n", what);
    for (const QString &s : got) std::printf("   got: %s\n", qPrintable(s));
}
static bool has(const QStringList &l, const QString &s) { for (const QString &x : l) if (x == s) return true; return false; }

static const char *kBase =
"<?xml version=\"1.0\"?><!DOCTYPE Workspace><Workspace xmlns=\"x\" Window=\"VirtualConsole\">"
" <Creator><Name>QLC+</Name><Version>5</Version><Author>a</Author></Creator>"
" <Engine>"
"  <InputOutputMap><Universe Name=\"Universe 1\" ID=\"0\"/></InputOutputMap>"
"  <Fixture><Manufacturer>MARK</Manufacturer><Model>BEAM</Model><ID>0</ID><Name>Beam 1</Name><Universe>0</Universe><Address>0</Address></Fixture>"
"  <Fixture><Manufacturer>MARK</Manufacturer><Model>BEAM</Model><ID>1</ID><Name>Beam 2</Name><Universe>0</Universe><Address>16</Address></Fixture>"
"  <Function ID=\"0\" Type=\"Scene\" Name=\"Warm\"><Speed FadeIn=\"0\" FadeOut=\"0\" Duration=\"0\"/><FixtureVal ID=\"0\">0,255</FixtureVal></Function>"
"  <Function ID=\"1\" Type=\"Chaser\" Name=\"Chase\"><Step Number=\"0\">0</Step></Function>"
"  <Monitor DisplayMode=\"0\"/>"
" </Engine>"
" <VirtualConsole><Properties><Size X=\"1920\" Y=\"1080\"/></Properties>"
"  <Frame Caption=\"Stage\" ID=\"0\"><Appearance/>"
"   <Button Caption=\"All off\" ID=\"1\"><WindowState X=\"10\" Y=\"10\"/><Function ID=\"0\"/></Button>"
"   <XYPad Caption=\"Floor pad\" ID=\"2\" FloorControl=\"1\"><WindowState X=\"400\" Y=\"300\"/></XYPad>"
"  </Frame>"
" </VirtualConsole></Workspace>";

int main()
{
    QByteArray base(kBase);

    // nothing changed, even though the Creator stamp and the open page differ
    {
        QByteArray same = base; same.replace("<Author>a</Author>", "<Author>someone else</Author>"); same.replace("Window=\"VirtualConsole\"", "Window=\"Fixtures\"");
        expect(ProjectDiff::describe(base, same).isEmpty(), "creator stamp / open page are not changes", ProjectDiff::describe(base, same));
        expect(ProjectDiff::describe(base, base).isEmpty(), "identical is empty");
    }

    // a fixture added and one removed, a function renamed, a widget moved, a new widget
    {
        QByteArray a = base;
        a.replace("<Fixture><Manufacturer>MARK</Manufacturer><Model>BEAM</Model><ID>1</ID><Name>Beam 2</Name><Universe>0</Universe><Address>16</Address></Fixture>", "");
        a.replace("<Fixture><Manufacturer>MARK</Manufacturer><Model>BEAM</Model><ID>0</ID><Name>Beam 1</Name><Universe>0</Universe><Address>0</Address></Fixture>",
                  "<Fixture><Manufacturer>MARK</Manufacturer><Model>BEAM</Model><ID>0</ID><Name>Beam 1</Name><Universe>0</Universe><Address>0</Address></Fixture>"
                  "<Fixture><Manufacturer>MARK</Manufacturer><Model>COB</Model><ID>2</ID><Name>Cob 1</Name><Universe>0</Universe><Address>32</Address></Fixture>");
        a.replace("Name=\"Warm\"", "Name=\"Warm white\"");
        a.replace("<WindowState X=\"10\" Y=\"10\"/>", "<WindowState X=\"50\" Y=\"10\"/>");
        a.replace("</Frame>", "<Button Caption=\"New one\" ID=\"3\"/></Frame>");
        const QStringList d = ProjectDiff::describe(base, a);
        expect(has(d, "Added Fixture \"Cob 1\""), "added fixture", d);
        expect(has(d, "Removed Fixture \"Beam 2\""), "removed fixture", d);
        bool renamed = false, moved = false;
        for (const QString &s : d) { if (s.startsWith("Changed Function \"Warm white\" (Scene)") && s.contains("Name \"Warm\" to \"Warm white\"")) renamed = true; if (s.startsWith("Changed Button \"All off\"") && s.contains("Window state")) moved = true; }
        expect(renamed, "renamed function", d);
        expect(moved, "moved widget", d);
        expect(has(d, "Added Button \"New one\""), "added widget", d);
        expect(d.count() == 5, "exactly five lines", d);
    }

    // a setting of the project itself (not an item)
    {
        QByteArray a = base; a.replace("<Monitor DisplayMode=\"0\"/>", "<Monitor DisplayMode=\"1\"/>");
        const QStringList d = ProjectDiff::describe(base, a);
        expect(d.count() == 1 && d.first().startsWith("Changed settings of Engine"), "engine setting", d);
    }

    // order in the file is not a change
    {
        QByteArray a = base;
        const QByteArray f2 = "<Function ID=\"1\" Type=\"Chaser\" Name=\"Chase\"><Step Number=\"0\">0</Step></Function>";
        a.replace(f2, "");
        a.replace("<Monitor", f2 + "<Monitor");
        expect(ProjectDiff::describe(base, a).isEmpty(), "moving an item inside its container is not a change", ProjectDiff::describe(base, a));
    }

    // a fresh project against nothing: everything is new
    {
        const QStringList d = ProjectDiff::describe(QByteArray(), base);
        expect(has(d, "Added Fixture \"Beam 1\"") && has(d, "Added Function \"Chase\" (Chaser)") && has(d, "Added Frame \"Stage\"") && d.count() == 6, "against nothing", d);
    }

    // fixture definition: channel added / mode changed
    {
        const QByteArray def1 = "<FixtureDefinition><Creator><Name>QLC+</Name></Creator><Manufacturer>M</Manufacturer><Model>X</Model><Type>Dimmer</Type>"
            "<Channel Name=\"Dim\"><Group Byte=\"0\">Intensity</Group></Channel><Mode Name=\"1ch\"><Channel Number=\"0\">Dim</Channel></Mode></FixtureDefinition>";
        QByteArray def2 = def1; def2.replace("<Type>Dimmer</Type>", "<Type>Color Changer</Type>"); def2.replace("</Mode>", "</Mode><Mode Name=\"2ch\"><Channel Number=\"0\">Dim</Channel></Mode>");
        def2.replace("</Model>", " 2</Model>");
        const QStringList d = ProjectDiff::describe(def1, def2);
        expect(has(d, "Added Mode \"2ch\""), "definition: mode added", d);
        bool st = false; for (const QString &s : d) if (s.startsWith("Changed settings of Fixture definition") && s.contains("Model") && s.contains("Type")) st = true;
        expect(st, "definition: model and type changed", d);
    }

    // limiting the list
    {
        QStringList l; for (int i = 0; i < 10; i++) l << QString("c%1").arg(i);
        expect(ProjectDiff::limited(l, 20).count() == 10, "limited keeps a short list");
        const QStringList c = ProjectDiff::limited(l, 4);
        expect(c.count() == 5 && c.last() == "... and 6 more changes", "limited cuts and counts", c);
    }

    std::printf(failures ? "%d FAILURES\n" : "all checks passed\n", failures);
    return failures ? 1 : 0;
}
