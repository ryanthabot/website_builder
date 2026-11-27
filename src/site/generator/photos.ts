/** The names of the photo files of a download, and how to tell a grey placeholder from a client's photo. */
export { PLACEHOLDERS, isPlaceholder, placeholderName } from '../placeholders';

/** The file a rendition of a client's photo takes in a download: "<photo id>-<shape>-<width>.webp" (G.1). */
export const renditionName = (photoId: string, shapeId: string, width: number): string => `${photoId}-${shapeId}-${width}.webp`;
