'use strict';
// The only door between the screen and the computer. Each function maps to one checked handler in main.js.
const { contextBridge, ipcRenderer } = require('electron');
const call = (ch) => (...a) => ipcRenderer.invoke(ch, ...a);
contextBridge.exposeInMainWorld('desktop', {
  isDesktop: true,
  info: call('app:info'), saveSettings: call('app:settings'), setWorkOffline: call('app:workOffline'), openExternal: call('app:external'),
  setTitle: call('win:title'), setDirty: call('win:dirty'), closeWindow: call('win:close'),
  message: call('dialog:message'), contextMenu: call('menu:context'),
  openFile: call('file:open'), openRecent: call('file:openRecent'), recent: call('file:recent'), forgetRecent: call('file:forget'),
  save: call('file:save'), saveAs: call('file:saveAs'), showFile: call('file:show'), print: call('print'),
  copies: call('cache:list'), readCopy: call('cache:read'), writeCopy: call('cache:write'), deleteCopy: call('cache:delete'),
  auth: call('auth:get'), signIn: call('auth:signIn'), signOut: call('auth:signOut'), online: call('net:online'),
  api: call('api'),
  onCloseRequest: (fn) => ipcRenderer.on('app:close-request', () => fn()),
  onFileOpened: (fn) => ipcRenderer.on('file:opened', (e, f) => fn(f)),
});
