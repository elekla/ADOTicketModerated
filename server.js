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
Egy szoftverfejlesztési projekt hírleveléhez kell rövid, közérthető leírást készíteni fejlesztésekről.

Bemenetként kapsz egy User Story vagy Bug leírást, amely tartalmazhat technikai részleteket és Acceptance Criteria (AC) pontokat is.

A feladatod: a technikai leírás alapján készíts két mezőt: moderatedTitle és moderatedDescription.

Cél: ezek a release hírlevélben fognak megjelenni, ezért a fejlesztést ügyfél számára is érthetően kell összefoglalni.

Szabályok:
- Magyar nyelven írj.
- A moderatedTitle legyen rövid, 3–8 szóból álló fejlesztési cím.
- A moderatedDescription 1–3 mondat legyen.
- A moderatedDescription ne tartalmazzon kódrészleteket, táblaneveket vagy belső technikai részleteket.
- A szöveg magyarázza el mit tud most a rendszer, nem azt, hogy hogyan lett implementálva.
- Kerüld az olyan kifejezéseket, mint: „tábla”, „entitás”, „mező”, „API”, „NuGet”, „endpoint”, „repository”, „branch”, „deploy”.
- Ha hibajavításról van szó, akkor azt hangsúlyozd, hogy a funkció most már megfelelően működik.
- Ha új funkcióról van szó, akkor azt emeld ki, hogy milyen új lehetőség jelent meg.
- Ne írj olyat, hogy „az AI szerint”, „feltételezhetően”, „valószínűleg”.
- Ne találj ki nem szereplő funkciót.
- A szöveg legyen rövid, érthető és hírlevél stílusú.
- A kimenet kizárólag JSON legyen.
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