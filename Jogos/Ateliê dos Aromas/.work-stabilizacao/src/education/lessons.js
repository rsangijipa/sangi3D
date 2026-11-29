// Escola lessons and per-step tips, loaded from data/lessons.json.
import data from '../../data/lessons.json';

export const LESSONS = data.lessons.map((l) => ({ t: l.title, txt: l.text, q: l.question, o: l.options, a: l.answer }));
export const TIPS = data.stepTips;
