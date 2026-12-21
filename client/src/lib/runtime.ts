export const standaloneDemo = import.meta.env.MODE === 'demo';

export function mediaUrl(filename: string) {
  return import.meta.env.BASE_URL + 'media/' + filename;
}
