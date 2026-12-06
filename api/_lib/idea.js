// Voice Inbox (threads-44, Threads Hub 1.5): turn a spoken idea into an Ideas card. Same title rule in index.html (ideaTitle): change both.
const SMALL = new Set(['a', 'an', 'and', 'as', 'at', 'but', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with']);
const FILLER = /^(?:(?:um+|uh+|so|okay|ok|alright|all right|hey siri|i have an idea|i've got an idea|idea|new idea|an idea|my idea is|the idea is|what if|i want to|i wanna)[\s,.:-]+)+/i;
export function ideaTitle(text) {
  const words = String(text || '').replace(/\s+/g, ' ').trim().replace(FILLER, '').replace(/[.!?,;:]+$/, '').split(' ').filter(Boolean).slice(0, 7);
  let t = words.map((w, i) => (i && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : /[A-Z]/.test(w.slice(1)) ? w : w[0].toUpperCase() + w.slice(1))).join(' ').replace(/[.!?,;:]+$/, '');
  if (t.length > 40) t = t.slice(0, 40).replace(/\s+\S*$/, '');
  return t || 'Voice Idea';
}
