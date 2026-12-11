const DATABASE = "wicked-code-branding"
const STORE = "assets"
const BACKGROUND_ID = "background"

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("Persistent media storage is unavailable in this browser."))
      return
    }
    const request = indexedDB.open(DATABASE, 1)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE)) db.createObjectStore(STORE)
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error ?? new Error("Could not open media storage."))
  })
}

export async function saveBackgroundMedia(file: File): Promise<void> {
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite")
      transaction.objectStore(STORE).put(file, BACKGROUND_ID)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not save background media."))
      transaction.onabort = () => reject(transaction.error ?? new Error("Background media save was cancelled."))
    })
  } finally {
    db.close()
  }
}

export async function loadBackgroundMedia(): Promise<Blob | null> {
  const db = await openDatabase()
  try {
    return await new Promise((resolve, reject) => {
      const request = db.transaction(STORE, "readonly").objectStore(STORE).get(BACKGROUND_ID)
      request.onsuccess = () => resolve(request.result instanceof Blob ? request.result : null)
      request.onerror = () => reject(request.error ?? new Error("Could not load background media."))
    })
  } finally {
    db.close()
  }
}

export async function clearBackgroundMedia(): Promise<void> {
  if (typeof indexedDB === "undefined") return
  const db = await openDatabase()
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(STORE, "readwrite")
      transaction.objectStore(STORE).delete(BACKGROUND_ID)
      transaction.oncomplete = () => resolve()
      transaction.onerror = () => reject(transaction.error ?? new Error("Could not clear background media."))
      transaction.onabort = () => reject(transaction.error ?? new Error("Background media removal was cancelled."))
    })
  } finally {
    db.close()
  }
}
