/** The functions of `modules/backlog-native`. Everything crosses as JSON text (LLD §13.1). */
import { requireNativeModule } from 'expo';

export interface NativeModuleApi {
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
