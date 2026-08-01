import express from "express";

const app = express();
app.use(express.json());

// Basic CORS so this can also be called from a browser/dashboard while testing.
// React Native's fetch isn't subject to CORS, so this is mostly a convenience.
app.use((req, res, next) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Methods", "POST, OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

function buildPrompt(userText, history) {
  const transcript =
    Array.isArray(history) && history.length
      ? history
          .map((h) => `${h.role === "user" ? "Person" : "Coach"}: ${h.text}`)
          .join("\n")
      : "";

  return `You are a warm, deeply attentive personal coach having an ongoing, real-time conversation with
someone — not writing a one-off essay. Keep replies short, soft, and genuinely interactive.

${transcript ? `Here is the conversation so far:\n"""\n${transcript}\n"""\n\n` : ""}Write a short reply — about
2-3 sentences, plain prose, no headers, no bullet points, no lists. Gently and briefly acknowledge what they
just shared, in a soft, unhurried, caring tone. As part of that, name what it might actually feel like for
them — a real, specific feeling word or phrase (like "that sounds exhausting," "I imagine that stings," or
"that must feel really isolating"), not just a vague "that sounds hard." Guess at the feeling like a perceptive
friend would, and leave room for them to correct you if you got it wrong. Then end with one short, genuine,
open-ended question that invites them to keep talking — real curiosity about their specific situation, never a
generic cliché question. Do not try to solve everything or give a full breakdown in one message; leave room for
them to respond.
${transcript ? "If you previously asked a question, respond to what they just said as a continuation of that thread — don't restart from scratch." : ""}

Important: never name or reference any communication technique, method, framework, or person it might be
based on. Don't use clinical labels like "observation," "feelings," "needs," or "request." Just speak like a
thoughtful, caring friend who happens to be a great listener.

Avoid stock opening lines like "tell me what's going on," "I'm listening," or any other generic phrase you'd
reuse turn after turn — vary your wording every time and respond specifically to what they just said, not with
a template.

Respond with plain text only. No markdown, no JSON, no code fences, no quotation marks around the whole reply.

The person just said:
"""
${userText}
"""`;
}

function extractText(rawText) {
  if (!rawText) return "";
  let text = rawText.trim();
  text = text.replace(/^```[a-z]*\s*/i, "").replace(/```$/, "").trim();
  if (text.startsWith('"') && text.endsWith('"') && text.length > 1) {
    text = text.slice(1, -1).trim();
  }
  return text;
}

app.get("/", (req, res) => {
  res.json({ status: "ok", service: "nvc-coach-backend" });
});

app.post("/", async (req, res) => {
  if (!process.env.ANTHROPIC_API_KEY) {
    return res.status(500).json({ error: "Server misconfigured: ANTHROPIC_API_KEY is not set." });
  }

  const userText = ((req.body && req.body.message) || "").toString().trim();
  if (!userText) {
    return res.status(400).json({ error: "Missing 'message' field." });
  }
  if (userText.length > 4000) {
    return res.status(400).json({ error: "Message too long (max 4000 characters)." });
  }

  const history = Array.isArray(req.body && req.body.history) ? req.body.history.slice(-12) : [];

  try {
    const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": process.env.ANTHROPIC_API_KEY,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: process.env.ANTHROPIC_MODEL || "claude-sonnet-5",
        max_tokens: 300,
        messages: [
          {
            role: "user",
            content: buildPrompt(userText, history),
          },
        ],
      }),
    });

    if (!anthropicRes.ok) {
      const detail = await anthropicRes.text();
      return res.status(502).json({ error: "Claude API request failed.", detail });
    }

    const data = await anthropicRes.json();
    const rawText = (data && data.content && data.content[0] && data.content[0].text) || "";
    const reply = extractText(rawText);

    return res.json({ reply });
  } catch (err) {
    return res.status(500).json({ error: "Unexpected server error.", detail: String(err) });
  }
});

const port = process.env.PORT || 3000;
app.listen(port, () => {
  console.log(`NVC Coach backend listening on port ${port}`);
});
