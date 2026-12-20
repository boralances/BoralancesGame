export type WritingMode = 'typing' | 'compose';

export interface WritingCriterion {
  id: string;
  label: string;
  kind: 'minWords' | 'containsAny' | 'containsBold' | 'containsItalic' | 'containsCode' | 'startsWith';
  value: string | number | string[];
}

export interface WritingChallengeConfig {
  mode: WritingMode;
  title: string;
  genre: string;
  targetText?: string;
  starterText?: string;
  prompt?: string;
  minWpm?: number;
  criteria?: WritingCriterion[];
}

export interface WritingState {
  text: string;
  wordCount: number;
  wpm: number;
  accuracy: number;
  typingComplete: boolean;
  criteriaMetCount: number;
  totalCriteria: number;
  allCriteriaMet: boolean;
  submitted: boolean;
  nextChar: string | null;
}

export function evaluateCriterion(text: string, c: WritingCriterion): boolean {
  const trimmed = text.trim();
  const words = trimmed ? trimmed.split(/\s+/).length : 0;
  switch (c.kind) {
    case 'minWords':
      return words >= Number(c.value);
    case 'containsAny': {
      const lower = trimmed.toLowerCase();
      const terms = Array.isArray(c.value) ? c.value : [String(c.value)];
      return terms.some((t) => lower.includes(t.toLowerCase()));
    }
    case 'containsBold':
      return /\*\*[^*]+\*\*/.test(trimmed);
    case 'containsItalic':
      return /(^|[^*])\*[^*]+\*([^*]|$)/.test(trimmed);
    case 'containsCode':
      return /`[^`]+`/.test(trimmed);
    case 'startsWith':
      return trimmed.toLowerCase().startsWith(String(c.value).toLowerCase());
    default:
      return false;
  }
}
