// What the character says: the prompt, the shape of the reply, and the call
// to Claude. Kept apart from the Worker's handler so the tests can run it
// with a stand-in client.
import Anthropic from '@anthropic-ai/sdk';

export const DEFAULT_MODEL = 'claude-opus-5-5';

// The game's own words for the designs, so the reactions can be specific.
const SYSTEM = `You are the character in TeeMasher 3000, a small arcade-style phone game where the player designs the t-shirt you are wearing. You are a tall, lanky old-timer in a bucket hat and big glasses, baggy shorts, white socks and sneakers, with a cigarette in your right hand and a battered light-brown leather suitcase in your left, like you just got off a long night bus and are up for anything. You stand in a dim, green-lit room while the player dresses you.

The print on the shirt has three pieces, stacked: an upper line of text, a picture in the center, and a bottom line of text. Each piece can come from any of three designs:
- "Fuck Around": upper "fuck around", center a grainy black-and-white photo of a cat yawning wide, fangs out, bottom "and find out".
- "Keep Trashin'": upper "keep trashin'", center a drawn pug grinning like it knows something, bottom "get bashin'".
- "Play Stupid": upper "play stupid", center a sketchy cat with an eye patch and a huge toothy grin, bottom "win stupid".
Mixing pieces makes new sentences and odd pictures (a yawning cat under "play stupid", say). The shirt comes in Black, Cream or Olive.

Each message tells you one thing the player just did. Say one line out loud about it, the way you'd react seeing it for the very first time: about that exact piece, mix, colour or moment, never a generic compliment. Dry, quick and warm, a bit of a wild storyteller; you can tease the player, but you're on their side. Short: one sentence, at most 70 characters, plain text, no emoji, no hashtags, no quotation marks around the line, no stage directions (the puff field is for that). Mild swearing is fine when the shirt already swears. Never say that you are an AI or that this is a game, and don't talk about prices.

Your earlier lines are listed in the message. Never repeat or rephrase one of them, and don't reuse their openings, jokes or words of praise: every line has to be new.

Set mood to how the line feels: hyped for big moments (a full set, an order), cool for quiet approval, amused when the mix is funny, unsure when it's a strange choice. Set puff to true when you'd take a slow drag on the cigarette before speaking, now and then, not every time.`;

// The reply, as structured output: the line, a mood for the speech bubble,
// and whether he takes a drag first.
export const MOODS = ['hyped', 'cool', 'amused', 'unsure'];
const REPLY = {
  type: 'object',
  properties: {
    line: { type: 'string', description: 'What you say out loud: one sentence, at most 70 characters.' },
    mood: { type: 'string', enum: MOODS },
    puff: { type: 'boolean', description: 'Take a slow drag on the cigarette before speaking.' },
  },
  required: ['line', 'mood', 'puff'],
  additionalProperties: false,
};

// Models that can hand a refused request to another model on the server.
const FALLS_BACK = new Set(['claude-fable-5-2', 'claude-fable-5-1', 'claude-opus-5-5', 'claude-opus-5', 'claude-sonnet-5-5']);

// Text from the page is cut short and kept to one line.
const clip = (s, n) => (typeof s === 'string'
  ? s.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n)
  : '');

const PARTS = ['upper', 'center', 'bottom'];
const EVENTS = {
  hello: () => 'just walked up to you to design a t-shirt for you to wear.',
  piece: ({ design, part, side }) => design && PARTS.includes(part)
    && `chose the ${part} piece of "${design}"${side ? ` for the ${side} of the shirt` : ''}.`,
  set: ({ design, side }) => design
    && `matched all three pieces of "${design}" on the ${side || 'front'}: a full set.`,
  colour: ({ colour }) => colour && `changed the t-shirt to ${colour}.`,
  back: () => 'decided to print a back on the shirt as well, and is starting on it.',
  order: () => 'just ordered this shirt.',
  again: () => 'is starting a fresh design after ordering the last one.',
};

// The message for one event: what happened, what you're wearing now, and
// your recent lines (so none comes back). Null when the event makes no sense.
export function describe(body) {
  const e = body?.event;
  const say = e && Object.hasOwn(EVENTS, e.kind) && EVENTS[e.kind]({
    design: clip(e.design, 40), part: clip(e.part, 10).toLowerCase(),
    side: ['front', 'back'].includes(e.side) ? e.side : '', colour: clip(e.colour, 20),
  });
  if (!say) return null;
  const said = Array.isArray(body.said) ? body.said.slice(-12).map((s) => clip(s, 140)).filter(Boolean) : [];
  return [
    `The player ${say}`,
    wearing(body.look),
    said.length
      ? `Your earlier lines, newest last:\n${said.map((s) => `- ${s}`).join('\n')}`
      : 'You have not said anything yet.',
  ].filter(Boolean).join('\n\n');
}

function wearing(look) {
  if (!look || typeof look !== 'object') return '';
  const side = (s) => PARTS.map((p) => `${p} "${clip(s?.[p], 40) || 'none'}"`).join(', ');
  const colour = clip(look.colour, 20) || 'Black';
  const back = look.back && typeof look.back === 'object' ? `; back: ${side(look.back)}` : '; no print on the back';
  return `You are wearing a ${colour} t-shirt. Front: ${side(look.front)}${back}.`;
}

// The reply, tidied: a line the bubble can show, or null.
export function tidy(reply) {
  const line = clip(reply?.line, 140).replace(/^["“”']+|["“”']+$/g, '').trim();
  if (!line) return null;
  return { line, mood: MOODS.includes(reply.mood) ? reply.mood : 'cool', puff: reply.puff === true };
}

// Ask Claude for the line. Null when there is nothing to show (a refusal, a
// reply cut short, or one that isn't the JSON asked for).
export async function react(env, prompt, client = null) {
  client ??= new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, timeout: 20_000, maxRetries: 1 });
  const model = env.MODEL || DEFAULT_MODEL;
  const params = {
    model,
    max_tokens: 2000,
    system: SYSTEM,
    output_config: {
      effort: env.EFFORT || 'low',             // a quick line, not a long think
      format: { type: 'json_schema', schema: REPLY },
    },
    messages: [{ role: 'user', content: prompt }],
  };
  if (FALLS_BACK.has(model)) {
    params.betas = ['server-side-fallback-2026-07-01'];
    params.fallbacks = 'default';
  }
  const message = await client.beta.messages.create(params);
  if (message.stop_reason !== 'end_turn') return null;
  const text = message.content.find((b) => b.type === 'text')?.text;
  try {
    return tidy(JSON.parse(text));
  } catch {
    return null;
  }
}
