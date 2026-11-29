/*
  Q Light Controller Plus
  projectdiff.cpp

  Licensed under the Apache License, Version 2.0 (the "License");
  you may not use this file except in compliance with the License.
  You may obtain a copy of the License at

      http://www.apache.org/licenses/LICENSE-2.0.txt

  Unless required by applicable law or agreed to in writing, software
  distributed under the License is distributed on an "AS IS" BASIS,
  WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
  See the License for the specific language governing permissions and
  limitations under the License.
*/

#include <QXmlStreamReader>
#include <QMap>
#include <QSet>
#include <QList>
#include <QHash>

#include "projectdiff.h"

namespace
{

struct Node
{
    QString tag;
    QMap<QString, QString> attrs;
    QString text;
    QList<Node> kids;
};

Node readElement(QXmlStreamReader &r)
{
    Node n;
    n.tag = r.name().toString();
    for (const QXmlStreamAttribute &a : r.attributes())
        n.attrs.insert(a.name().toString(), a.value().toString());

    while (!r.atEnd())
    {
        const QXmlStreamReader::TokenType t = r.readNext();
        if (t == QXmlStreamReader::StartElement)
            n.kids.append(readElement(r));
        else if (t == QXmlStreamReader::Characters)
            n.text += r.text().toString();
        else if (t == QXmlStreamReader::EndElement)
            break;
    }
    n.text = n.text.trimmed();
    return n;
}

Node parseXml(const QByteArray &xml)
{
    QXmlStreamReader r(xml);
    while (!r.atEnd())
    {
        if (r.readNext() == QXmlStreamReader::StartElement)
            return readElement(r);
    }
    return Node();
}

/** The whole element as one string, leaving out the kids that are in \a skip (by pointer identity of their text) */
QString canon(const Node &n, const QSet<int> *skipKids = nullptr)
{
    QString s = n.tag + "(";
    for (auto it = n.attrs.constBegin(); it != n.attrs.constEnd(); ++it)
        s += it.key() + "=" + it.value() + ";";
    s += "){" + n.text + "|";
    for (int i = 0; i < n.kids.count(); i++)
    {
        if (skipKids && skipKids->contains(i))
            continue;
        s += canon(n.kids.at(i)) + ",";
    }
    s += "}";
    return s;
}

QString kidText(const Node &n, const QString &tag)
{
    for (const Node &k : n.kids)
    {
        if (k.tag == tag)
            return k.text;
    }
    return QString();
}

QString idOf(const Node &n)
{
    if (n.attrs.contains("ID"))
        return n.attrs.value("ID");
    if (n.attrs.contains("Number"))
        return n.attrs.value("Number");
    return kidText(n, "ID");
}

QString nameOf(const Node &n)
{
    for (const char *a : { "Name", "Caption", "Label" })
    {
        if (n.attrs.contains(a) && !n.attrs.value(a).isEmpty())
            return n.attrs.value(a);
    }
    return kidText(n, "Name");
}

QString kindOf(const Node &n)
{
    static const QHash<QString, QString> kinds = {
        { "Function", "Function" }, { "Fixture", "Fixture" }, { "FixtureGroup", "Fixture group" },
        { "ChannelsGroup", "Channels group" }, { "Palette", "Palette" }, { "Universe", "Universe" },
        { "Frame", "Frame" }, { "SoloFrame", "Solo frame" }, { "Button", "Button" }, { "Slider", "Slider" },
        { "XYPad", "XY pad" }, { "CueList", "Cue list" }, { "Label", "Label" }, { "SpeedDial", "Speed dial" },
        { "Clock", "Clock" }, { "AudioTriggers", "Audio triggers" }, { "Animation", "Animation" },
        { "Channel", "Channel" }, { "Mode", "Mode" }, { "Capability", "Capability" },
        { "InputProfile", "Input profile" }, { "FixtureDefinition", "Fixture definition" },
        { "Engine", "Engine" }, { "VirtualConsole", "Virtual Console" }, { "InputOutputMap", "Input/Output" }
    };
    return kinds.value(n.tag, n.tag);
}

QString labelOf(const Node &n)
{
    QString s = kindOf(n);
    const QString name = nameOf(n);
    if (!name.isEmpty())
        s += " \"" + name + "\"";
    else if (!idOf(n).isEmpty())
        s += " " + idOf(n);
    if (n.tag == "Function" && n.attrs.contains("Type"))
        s += " (" + n.attrs.value("Type") + ")";
    return s;
}

/** Elements that hold other items which have a life of their own: the items are compared one by one */
bool isContainer(const QString &tag)
{
    static const QSet<QString> containers = { "Workspace", "Engine", "VirtualConsole", "Frame", "SoloFrame",
                                             "InputOutputMap", "FixtureDefinition", "InputProfile" };
    return containers.contains(tag);
}

/** FloorPosition -> "Floor position", WindowState -> "Window state" */
QString words(const QString &name)
{
    QString s;
    for (int i = 0; i < name.length(); i++)
    {
        const QChar c = name.at(i);
        if (i > 0 && c.isUpper() && name.at(i - 1).isLower())
        {
            s += QChar(' ');
            s += c.toLower();
        }
        else
            s += (i > 0 && c.isUpper() && i + 1 < name.length() && name.at(i + 1).isLower()) ? c.toLower() : c;
    }
    return s;
}

/** A few words on what differs between two versions of the same element, leaving out some kids */
QString details(const Node &a, const Node &b, const QSet<int> &skipA, const QSet<int> &skipB)
{
    QStringList parts;

    QSet<QString> keys;
    for (auto it = a.attrs.constBegin(); it != a.attrs.constEnd(); ++it)
        keys.insert(it.key());
    for (auto it = b.attrs.constBegin(); it != b.attrs.constEnd(); ++it)
        keys.insert(it.key());

    QStringList sorted = keys.values();
    sorted.sort();
    for (const QString &k : sorted)
    {
        if (k == "xmlns")
            continue;
        const QString va = a.attrs.value(k), vb = b.attrs.value(k);
        if (va == vb)
            continue;
        if (va.length() <= 24 && vb.length() <= 24 && a.attrs.contains(k) && b.attrs.contains(k))
            parts << QString("%1 \"%2\" to \"%3\"").arg(words(k), va, vb);
        else
            parts << words(k);
    }

    if (a.text != b.text)
        parts << (a.text.length() <= 24 && b.text.length() <= 24 ? QString("\"%1\" to \"%2\"").arg(a.text, b.text) : QString("value"));

    // kids by tag: how many of them are new or different
    QHash<QString, QSet<QString>> before;
    for (int i = 0; i < a.kids.count(); i++)
    {
        if (!skipA.contains(i))
            before[a.kids.at(i).tag].insert(canon(a.kids.at(i)));
    }

    QStringList kidTags;
    QHash<QString, int> changedCount;
    for (int i = 0; i < b.kids.count(); i++)
    {
        if (skipB.contains(i))
            continue;
        const Node &k = b.kids.at(i);
        if (!before.value(k.tag).contains(canon(k)))
        {
            if (!changedCount.contains(k.tag))
                kidTags << k.tag;
            changedCount[k.tag]++;
        }
    }
    // kids that went away without a replacement
    QHash<QString, QSet<QString>> after;
    for (int i = 0; i < b.kids.count(); i++)
    {
        if (!skipB.contains(i))
            after[b.kids.at(i).tag].insert(canon(b.kids.at(i)));
    }
    for (int i = 0; i < a.kids.count(); i++)
    {
        if (skipA.contains(i))
            continue;
        const Node &k = a.kids.at(i);
        if (!after.value(k.tag).contains(canon(k)) && !changedCount.contains(k.tag))
        {
            kidTags << k.tag;
            changedCount[k.tag] = 1;
        }
    }
    for (const QString &t : kidTags)
        parts << (changedCount.value(t) > 1 ? QString("%1 x%2").arg(words(t)).arg(changedCount.value(t)) : words(t));

    if (parts.count() > 3)
    {
        const int more = parts.count() - 3;
        parts = parts.mid(0, 3);
        parts << QString("%1 more").arg(more);
    }
    return parts.join(", ");
}

/** Pair the kids of \a n that are items (they have an ID) by identity: key -> index in n.kids */
QMap<QString, int> itemKids(const Node &n, QList<QString> *order)
{
    QMap<QString, int> items;
    QHash<QString, int> seen;
    for (int i = 0; i < n.kids.count(); i++)
    {
        const Node &k = n.kids.at(i);
        QString id = idOf(k);
        if (id.isEmpty())
            id = nameOf(k);
        if (id.isEmpty() && isContainer(k.tag))
            id = "-";          // Engine, Virtual Console...: there is only one
        if (id.isEmpty())
            continue;

        QString key = k.tag + "|" + id;
        const int dup = seen[key]++;
        if (dup > 0)
            key += "#" + QString::number(dup + 1);
        items.insert(key, i);
        if (order)
            order->append(key);
    }
    return items;
}

void diffNodes(const Node &a, const Node &b, QStringList &out, const QString &where);

/** The same document with nothing in it: the containers that exist only once, without their items */
Node skeleton(const Node &n)
{
    Node s;
    s.tag = n.tag;
    for (const Node &k : n.kids)
    {
        if (isContainer(k.tag) && idOf(k).isEmpty() && nameOf(k).isEmpty())
            s.kids.append(skeleton(k));
    }
    return s;
}

void diffContainer(const Node &a0, const Node &b0, QStringList &out, const QString &where)
{
    // who saved the file, and with what, is not part of the project
    Node a = a0, b = b0;
    if (a.tag == "Workspace" || a.tag == "FixtureDefinition" || a.tag == "InputProfile")
    {
        for (Node *n : { &a, &b })
        {
            for (int i = n->kids.count() - 1; i >= 0; i--)
            {
                if (n->kids.at(i).tag == "Creator")
                    n->kids.removeAt(i);
            }
        }
    }

    QList<QString> orderA, orderB;
    const QMap<QString, int> itemsA = itemKids(a, &orderA);
    const QMap<QString, int> itemsB = itemKids(b, &orderB);

    QSet<int> skipA, skipB;
    for (int i : itemsA)
        skipA.insert(i);
    for (int i : itemsB)
        skipB.insert(i);

    // the container itself: its settings and the kids that are not items
    Node ownA = a, ownB = b;
    if (a.tag == "Workspace")
    {
        ownA.attrs.remove("Window");   // the page that happens to be open is not a change to the project
        ownB.attrs.remove("Window");
    }
    if (canon(ownA, &skipA) != canon(ownB, &skipB))
    {
        const QString what = details(ownA, ownB, skipA, skipB);
        const QString name = where.isEmpty() ? (b.tag == "Workspace" ? QString("the project") : kindOf(b)) : where;
        out << QString("Changed settings of %1%2").arg(name, what.isEmpty() ? QString() : ": " + what);
    }

    for (const QString &key : orderB)
    {
        const Node &nb = b.kids.at(itemsB.value(key));
        if (!itemsA.contains(key))
        {
            out << QString("Added %1").arg(labelOf(nb));
            continue;
        }
        const Node &na = a.kids.at(itemsA.value(key));
        if (canon(na) != canon(nb))
            diffNodes(na, nb, out, labelOf(nb));
    }

    for (const QString &key : orderA)
    {
        if (!itemsB.contains(key))
            out << QString("Removed %1").arg(labelOf(a.kids.at(itemsA.value(key))));
    }
}

void diffNodes(const Node &a, const Node &b, QStringList &out, const QString &where)
{
    if (isContainer(b.tag))
    {
        diffContainer(a, b, out, where);
        return;
    }

    const QString what = details(a, b, QSet<int>(), QSet<int>());
    out << QString("Changed %1%2").arg(where.isEmpty() ? labelOf(b) : where, what.isEmpty() ? QString() : ": " + what);
}

} // namespace

QStringList ProjectDiff::describe(const QByteArray &before, const QByteArray &after)
{
    const Node a = parseXml(before);
    const Node b = parseXml(after);

    QStringList out;
    if (a.tag.isEmpty() && b.tag.isEmpty())
        return out;

    if (a.tag.isEmpty())
    {
        // nothing to compare with: everything in the project is new
        diffNodes(skeleton(b), b, out, QString());
        // against nothing, the settings of the project are not worth a line: the items are
        QStringList items;
        for (const QString &s : std::as_const(out))
        {
            if (!s.startsWith("Changed settings of"))
                items << s;
        }
        out = items;
        return out;
    }

    if (a.tag != b.tag)
    {
        out << QString("Changed the kind of document, from %1 to %2").arg(a.tag, b.tag);
        return out;
    }

    if (canon(a) == canon(b))
        return out;

    diffNodes(a, b, out, QString());
    return out;
}

QStringList ProjectDiff::limited(const QStringList &lines, int maxLines)
{
    if (maxLines < 1 || lines.count() <= maxLines)
        return lines;

    QStringList cut = lines.mid(0, maxLines);
    const int more = lines.count() - maxLines;
    cut << QString("... and %1 more change%2").arg(more).arg(more == 1 ? "" : "s");
    return cut;
}
