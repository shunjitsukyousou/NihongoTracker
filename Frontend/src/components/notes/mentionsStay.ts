import { createContext } from 'react';

/** True where a mention must not open its page, such as in a review, which ends when the page changes. */
export const MentionsStay = createContext(false);
