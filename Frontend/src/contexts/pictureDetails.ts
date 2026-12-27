import { createContext } from 'react';

/** What a picture of a chart says about the page around it, such as the language and the period. */
export const PictureDetails = createContext<string[]>([]);
