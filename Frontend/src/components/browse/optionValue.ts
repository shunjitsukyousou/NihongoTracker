import type { IBrowseOption } from '../../api/browseApi';
import type { ChosenValue } from '../../utils/browseFilters';

export const optionValue = ({ id, name }: IBrowseOption): ChosenValue => (id ? { id, name } : { name });
