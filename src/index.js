const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS_HEADERS },
  });
}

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

export default {
  async fetch(request, env) {
    if (request.method === "OPTIONS") {
      return new Response(null, { headers: CORS_HEADERS });
    }

    if (request.method !== "POST") {
      return json(
        { error: 'Method not allowed. POST a JSON body like { "message": "...", "history": [] }.' },
        405
      );
    }

    if (!env.ANTHROPIC_API_KEY) {
      return json({ error: "Server misconfigured: ANTHROPIC_API_KEY secret is not set." }, 500);
    }

    let body;
    try {
      body = await request.json();
    } catch (e) {
      return json({ error: "Invalid JSON body." }, 400);
    }

    const userText = ((body && body.message) || "").toString().trim();
    if (!userText) {
      return json({ error: "Missing 'message' field." }, 400);
    }
    if (userText.length > 4000) {
      return json({ error: "Message too long (max 4000 characters)." }, 400);
    }

    // Optional short conversation history: [{ role: 'user' | 'coach', text: '...' }, ...]
    const history = Array.isArray(body && body.history) ? body.history.slice(-12) : [];

    try {
      const anthropicRes = await fetch("https://api.anthropic.com/v1/messages", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": env.ANTHROPIC_API_KEY,
          "anthropic-version": "2023-06-01",
        },
        body: JSON.stringify({
          model: env.ANTHROPIC_MODEL || "claude-sonnet-5",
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
        return json({ error: "Claude API request failed.", detail }, 502);
      }

      const data = await anthropicRes.json();
      const rawText = (data && data.content && data.content[0] && data.content[0].text) || "";
      const reply = extractText(rawText);

      return json({ reply });
    } catch (err) {
      return json({ error: "Unexpected server error.", detail: String(err) }, 500);
    }
  },
};
