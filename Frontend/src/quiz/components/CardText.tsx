import MathText from '../../components/ui/MathText';
import { splitBold } from '../cardText';

/** A text of a card with its formulas and its bold words. */
export default function CardText({ text }: { text: string }) {
  return splitBold(text).map(({ text: part, isBold }, index) =>
    isBold ? <strong key={index}><MathText text={part} /></strong> : <MathText key={index} text={part} />,
  );
}
