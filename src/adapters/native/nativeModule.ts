/** The functions of `modules/backlog-native`. Everything crosses as JSON text (LLD §13.1). */
import { requireNativeModule } from 'expo';

/** Files in a folder the owner picked (LLD §10). Every call gives up after a time limit. */
export interface NativeFolderApi {
  checkFolder(folderUri: string): Promise<string>;
  listFolder(folderUri: string): Promise<string>;
  createFile(folderUri: string, name: string): Promise<string>;
  readFile(uri: string): Promise<string>;
  writeFile(uri: string, text: string): Promise<void>;
  /** Removes the file only while it still has this name and is no folder. */
  deleteFile(folderUri: string, uri: string, name: string): Promise<void>;
}

export interface NativeModuleApi extends NativeFolderApi {
  readActions(): Promise<string>;
  publish(json: string): Promise<string>;
  scheduleTest(json: string): Promise<void>;
  status(): Promise<string>;
  openSettings(page: string): Promise<void>;
  saveSound(uri: string, folder: string): Promise<string>;
  playSound(json: string): Promise<string>;
  stopSound(): Promise<string>;
  inspectPicture(uri: string): Promise<string>;
  savePicture(uri: string, folder: string, name: string): Promise<string>;
  importPack(uri: string, folder: string): Promise<string>;
  exportPack(json: string, folderUri: string, fileName: string): Promise<void>;
  includedPacks(): Promise<string>;
  pickDate(json: string): Promise<string>;
  pickTime(json: string): Promise<string>;
  canPinWidget(): Promise<string>;
  requestPinWidget(): Promise<string>;
  addListener(event: 'actionsRecorded', listener: () => void): { remove(): void };
}

export const PAYLOAD_VERSION = 1;

export const toPayload = (value: object): string =>
  JSON.stringify({ version: PAYLOAD_VERSION, ...value });

export const backlogNative = (): NativeModuleApi =>
  requireNativeModule<NativeModuleApi>('BacklogNative');
