const { contextBridge, ipcRenderer } = require('electron');

const storageBridge = {
  getItem: (key: string) => ipcRenderer.invoke('offline-storage:get', key) as Promise<string | null>,
  setItem: (key: string, value: string) => ipcRenderer.invoke('offline-storage:set', key, value) as Promise<boolean>,
  removeItem: (key: string) => ipcRenderer.invoke('offline-storage:remove', key) as Promise<boolean>,
};

try {
  contextBridge.exposeInMainWorld('arisStorage', storageBridge);
} catch {
  (window as Window & { arisStorage?: typeof storageBridge }).arisStorage = storageBridge;
}

window.addEventListener('DOMContentLoaded', () => {
  const replaceText = (selector: string, text: string) => {
    const element = document.getElementById(selector)
    if (element) element.innerText = text
  }

  for (const dependency of ['chrome', 'node', 'electron']) {
    replaceText(`${dependency}-version`, process.versions[dependency] || '')
  }
})
