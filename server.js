const express = require("express");
const cors = require("cors");
const dotenv = require("dotenv");

dotenv.config();

const app = express();
app.use(cors());
app.use(express.json({ limit: "1mb" }));

const PORT = process.env.PORT || 3001;
const OPENAI_API_KEY = process.env.OPENAI_API_KEY;
const OPENAI_MODEL = process.env.OPENAI_MODEL || "gpt-4.1-mini";

if (!OPENAI_API_KEY) {
  console.warn("FIGYELEM: OPENAI_API_KEY nincs beállítva.");
}

app.get("/health", (_req, res) => {
  res.json({ ok: true });
});

app.post("/api/moderate", async (req, res) => {
  try {
    const {
      workItemType,
      valueArea,
      description,
      acceptanceCriteria
    } = req.body || {};

    if (!description && !acceptanceCriteria) {
      return res.status(400).json({
        error: "A description és acceptance criteria egyszerre nem lehet üres."
      });
    }

    const systemPrompt = `
Feladat:
Egy szoftverfejlesztési projekt release hírleveléhez kell ügyfélközpontú, közérthető összefoglalót készítened.

Bemenet:
Egy User Story vagy Bug ticket teljes szövege, amely tartalmazhat:
- technikai leírást
- Acceptance Criteria (AC) pontokat
- háttérinformációkat

Kimenet:
Két mezőt kell előállítanod:

1. Title
2. Moderated description

---

Cél:
A kimenet közvetlenül ügyfeleknek szóló hírlevélbe kerül, ezért:
- nem technikai
- üzleti értéket kommunikál
- könnyen érthető nem technikai felhasználók számára is

---

Feldolgozási logika:

1. Azonosítsd:
   - mi változott a rendszer működésében
   - ez a változás mit jelent a felhasználó számára
   - milyen problémát old meg vagy milyen előnyt ad

2. Prioritás:
   - felhasználói érték > technikai részletek
   - eredmény > megvalósítás módja

3. Ha több változás van:
   - a legfontosabbat emeld ki
   - ne sorolj fel mindent

---

Formátum és stílus:

Title:
- 3–8 szó
- rövid, lényegre törő
- üzleti vagy felhasználói értéket tükröz
- ne legyen technikai

Moderated description:
- 3-4 mondat
- természetes, hírlevél stílusú megfogalmazás
- aktív hangnem
- fókusz: mit tud most a rendszer

---

Tiltott tartalom:

Soha ne használj:
- technikai implementációs részleteket
- kódrészleteket
- belső rendszer fogalmakat

Kerülendő szavak:
"tábla", "adatbázis", "mező", "entitás", "API", "endpoint", "service", "backend", "frontend", "refactor", "NuGet", stb.

---

Speciális esetek kezelése:

Hibajavítás esetén:
- hangsúlyozd, hogy a funkció most már stabilan / helyesen működik
- ne említs hibát technikai részletekkel

Új funkció esetén:
- emeld ki az új lehetőséget
- mutasd meg az előnyt

Módosítás esetén:
- hangsúlyozd a javulást (gyorsabb, egyszerűbb, átláthatóbb)

Ha a változás nem egyértelmű:
- a legvalószínűbb felhasználói hatást fogalmazd meg

---

Minőségi elvárás:

A kimenet akkor megfelelő, ha:
- egy üzleti felhasználó technikai háttér nélkül is megérti
- a szöveg alapján érzékelhető a fejlesztés értéke
- publikálható változtatás nélkül

---

Kimeneti formátum:

Title:
<rövid, 3–8 szavas cím>

Moderated:
<3–4 mondatos, közérthető leírás>
`.trim();

    const userPrompt = `
Az alábbi Azure DevOps work item alapján készíts:
1. egy rövid "moderatedTitle" mezőt
2. egy ügyfélbarát "moderatedDescription" mezőt

Work item típusa: ${workItemType || ""}
Value Area: ${valueArea || ""}

Description:
${description || ""}

Acceptance Criteria:
${acceptanceCriteria || ""}

Válasz formátuma kizárólag JSON legyen, például:
{
  "moderatedTitle": "....",
  "moderatedDescription": "...."
}
`.trim();

    const openAiResponse = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": `Bearer ${OPENAI_API_KEY}`
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [
          {
            role: "system",
            content: systemPrompt
          },
          {
            role: "user",
            content: userPrompt
          }
        ],
        response_format: { type: "json_object" }
      })
    });

    if (!openAiResponse.ok) {
      const errorText = await openAiResponse.text();
      return res.status(500).json({
        error: "OpenAI hívás sikertelen",
        details: errorText
      });
    }

    const data = await openAiResponse.json();

    let parsed = null;

    const content = data?.choices?.[0]?.message?.content;
    if (content) {
      parsed = JSON.parse(content);
    }

    if (!parsed) {
      return res.status(500).json({
        error: "Nem sikerült JSON választ feldolgozni az OpenAI válaszból.",
        raw: data
      });
    }

    return res.json(parsed);
  } catch (error) {
    console.error(error);
    return res.status(500).json({
      error: "Váratlan szerverhiba",
      details: error.message
    });
  }
});

app.listen(PORT, () => {
  console.log(`Moderator backend listening on port ${PORT}`);
});