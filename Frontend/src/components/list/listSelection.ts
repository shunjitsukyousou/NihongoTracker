import type { IMediaDocument } from '../../types';

/** The selection of titles for a change of many. */
export interface ListSelection {
  isOn: boolean;
  isBusy: boolean;
  has: (media: IMediaDocument) => boolean;
  toggle: (media: IMediaDocument) => void;
}
