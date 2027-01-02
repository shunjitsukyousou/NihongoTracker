import api from './axiosConfig';

export interface StoryMomentInput {
  text: string;
  /** YYYY-MM-DD */
  day: string;
  language: string | null;
  /** The type and the ID of the title. Both are null without one. */
  type: string | null;
  mediaId: string | null;
}

export async function addStoryMomentFn(moment: StoryMomentInput) {
  await api.post('story-moments', moment);
}

export async function updateStoryMomentFn(id: string, moment: StoryMomentInput) {
  await api.patch(`story-moments/${id}`, moment);
}

export async function deleteStoryMomentFn(id: string) {
  await api.delete(`story-moments/${id}`);
}
