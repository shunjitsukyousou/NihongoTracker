/**
 * The bold parts of a text: **word**. Two stars after a letter or a digit are the power of a
 * formula, as in x**2.
 */
const BOLD = /(?<![\w)*])\*\*(?=[^\s*])(.+?)(?<=[^\s*])\*\*(?![\w(*])/g;

export interface StyledPart {
  text: string;
  isBold: boolean;
}

export function splitBold(text: string): StyledPart[] {
  // The parts at odd places are the ones in the marks.
  return text.split(BOLD).map((part, index) => ({ text: part, isBold: index % 2 === 1 })).filter((part) => part.text);
}

export const withoutBold = (text: string) => text.replace(BOLD, '$1');
