/**
 * Choosing a file or folder of the owner's for the pack editor. Each is null if the owner closes
 * the picker, and rejects if it cannot be used.
 */
export interface PackPickers {
  /** A picture; an animated one stays animated. */
  pickPicture(): Promise<string | null>;
  pickSound(): Promise<string | null>;
  pickPackFile(): Promise<string | null>;
  /** The folder a pack is saved into. */
  pickFolder(): Promise<string | null>;
}
