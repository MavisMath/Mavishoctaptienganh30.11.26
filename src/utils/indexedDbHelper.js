const DB_NAME = 'mavis_study_roadmaps_db';
const DB_VERSION = 3;
const STORE_ROADMAPS = 'roadmaps';
const STORE_DAY_EXERCISES = 'dayExercises';
const STORE_AUDIO_FILES = 'audioFiles';

function assertIndexedDB() {
  if (typeof indexedDB === 'undefined') {
    throw new Error('Trình duyệt hiện tại không hỗ trợ IndexedDB để lưu trữ file PDF lớn.');
  }
}

export function openRoadmapDB() {
  assertIndexedDB();
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = event.target.result;
      if (!db.objectStoreNames.contains(STORE_ROADMAPS)) {
        const store = db.createObjectStore(STORE_ROADMAPS, { keyPath: 'id' });
        store.createIndex('createdAt', 'createdAt', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_DAY_EXERCISES)) {
        const dayStore = db.createObjectStore(STORE_DAY_EXERCISES, { keyPath: 'cacheKey' });
        dayStore.createIndex('roadmapId', 'roadmapId', { unique: false });
      }
      if (!db.objectStoreNames.contains(STORE_AUDIO_FILES)) {
        const audioStore = db.createObjectStore(STORE_AUDIO_FILES, { keyPath: 'audioId' });
        audioStore.createIndex('createdAt', 'createdAt', { unique: false });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () =>
      reject(request.error || new Error('Không thể mở cơ sở dữ liệu IndexedDB.'));
  });
}

export async function saveRoadmapToDB(roadmapRecord) {
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ROADMAPS, 'readwrite');
    const store = tx.objectStore(STORE_ROADMAPS);
    const req = store.put(roadmapRecord);

    req.onsuccess = () => resolve(roadmapRecord);
    req.onerror = () =>
      reject(req.error || new Error('Không thể lưu lộ trình và file PDF vào IndexedDB.'));
    tx.oncomplete = () => db.close();
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Giao dịch lưu IndexedDB bị gián đoạn.'));
    };
  });
}

export async function getAllRoadmapsFromDB() {
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ROADMAPS, 'readonly');
    const store = tx.objectStore(STORE_ROADMAPS);
    const req = store.getAll();

    req.onsuccess = () => {
      const records = Array.isArray(req.result) ? req.result : [];
      records.sort(
        (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
      );
      resolve(records);
    };
    req.onerror = () =>
      reject(req.error || new Error('Không thể đọc danh sách lộ trình từ IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getRoadmapByIdFromDB(id) {
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_ROADMAPS, 'readonly');
    const store = tx.objectStore(STORE_ROADMAPS);
    const req = store.get(id);

    req.onsuccess = () => resolve(req.result || null);
    req.onerror = () =>
      reject(req.error || new Error('Không thể tải chi tiết lộ trình từ IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function updateRoadmapInDB(id, patch) {
  const existing = await getRoadmapByIdFromDB(id);
  if (!existing) {
    throw new Error('Không tìm thấy lộ trình cần cập nhật.');
  }
  const updated = {
    ...existing,
    ...patch,
    updatedAt: new Date().toISOString(),
  };
  return saveRoadmapToDB(updated);
}

export async function deleteRoadmapFromDB(id) {
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction([STORE_ROADMAPS, STORE_DAY_EXERCISES], 'readwrite');
    tx.objectStore(STORE_ROADMAPS).delete(id);

    // Also clean up all cached exercises belonging to this roadmap
    const dayStore = tx.objectStore(STORE_DAY_EXERCISES);
    const idx = dayStore.index('roadmapId');
    const range = IDBKeyRange.only(id);
    const cursorReq = idx.openCursor(range);
    cursorReq.onsuccess = (e) => {
      const cursor = e.target.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
      }
    };

    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể xóa lộ trình khỏi IndexedDB.'));
    };
  });
}

// --- Lazy-loaded Day Exercise Cache in IndexedDB ---

export function makeDayCacheKey(roadmapId, sessionIndex) {
  return `${roadmapId}::day_${sessionIndex}`;
}

export async function saveRoadmapDayExerciseToDB(roadmapId, sessionIndex, documentRecord) {
  const db = await openRoadmapDB();
  const cacheKey = makeDayCacheKey(roadmapId, sessionIndex);
  const record = {
    cacheKey,
    roadmapId,
    sessionIndex,
    documentRecord,
    cachedAt: new Date().toISOString(),
  };

  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DAY_EXERCISES, 'readwrite');
    const req = tx.objectStore(STORE_DAY_EXERCISES).put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () =>
      reject(req.error || new Error('Không thể lưu bộ nhớ đệm bài tập ngày học.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getRoadmapDayExerciseFromDB(roadmapId, sessionIndex) {
  const db = await openRoadmapDB();
  const cacheKey = makeDayCacheKey(roadmapId, sessionIndex);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DAY_EXERCISES, 'readonly');
    const req = tx.objectStore(STORE_DAY_EXERCISES).get(cacheKey);
    req.onsuccess = () => resolve(req.result?.documentRecord || null);
    req.onerror = () =>
      reject(req.error || new Error('Không thể đọc bộ nhớ đệm bài tập ngày học.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteRoadmapDayExerciseFromDB(roadmapId, sessionIndex) {
  if (!roadmapId || sessionIndex == null) return true;
  const db = await openRoadmapDB();
  const cacheKey = makeDayCacheKey(roadmapId, sessionIndex);
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_DAY_EXERCISES, 'readwrite');
    const req = tx.objectStore(STORE_DAY_EXERCISES).delete(cacheKey);
    req.onsuccess = () => resolve(true);
    req.onerror = () =>
      reject(req.error || new Error('Không thể xóa bộ nhớ đệm bài tập ngày học.'));
    tx.oncomplete = () => db.close();
  });
}

// --- Heavy Audio File Storage (MP3 / M4A / WAV) in IndexedDB ---
// Stores BOTH raw ArrayBuffer (`audioBytes`) and Blob so audio survives F5/restarts across Chrome, Edge & Safari/iOS.

function resolveAudioBlobFromRecord(record) {
  if (!record) return null;
  const mimeType = record.mimeType || record.audioBlob?.type || 'audio/mpeg';
  if (record.audioBytes instanceof ArrayBuffer && record.audioBytes.byteLength > 0) {
    return new Blob([record.audioBytes], { type: mimeType });
  }
  if (ArrayBuffer.isView(record.audioBytes) && record.audioBytes.byteLength > 0) {
    return new Blob([record.audioBytes], { type: mimeType });
  }
  if (record.audioBlob instanceof Blob && record.audioBlob.size > 0) {
    return record.audioBlob;
  }
  return null;
}

export async function saveAudioFileToDB(audioId, fileOrBlob, fileName = 'audio.mp3') {
  const arrayBuffer = await fileOrBlob.arrayBuffer();
  const mimeType = fileOrBlob.type || 'audio/mpeg';
  const audioBlob = new Blob([arrayBuffer], { type: mimeType });

  const record = {
    audioId,
    fileName: fileOrBlob.name || fileName,
    fileSize: arrayBuffer.byteLength || audioBlob.size,
    mimeType,
    audioBytes: arrayBuffer,
    audioBlob,
    createdAt: new Date().toISOString(),
  };

  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_FILES, 'readwrite');
    const req = tx.objectStore(STORE_AUDIO_FILES).put(record);
    req.onsuccess = () => resolve(record);
    req.onerror = () =>
      reject(req.error || new Error('Không thể lưu file âm thanh vào IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function getAudioFileFromDB(audioId) {
  if (!audioId) return null;
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_FILES, 'readonly');
    const req = tx.objectStore(STORE_AUDIO_FILES).get(audioId);
    req.onsuccess = () => {
      const rec = req.result || null;
      if (!rec) {
        resolve(null);
        return;
      }
      const reconstructedBlob = resolveAudioBlobFromRecord(rec);
      resolve(reconstructedBlob ? { ...rec, audioBlob: reconstructedBlob } : null);
    };
    req.onerror = () =>
      reject(req.error || new Error('Không thể đọc file âm thanh từ IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function deleteAudioFileFromDB(audioId) {
  if (!audioId) return true;
  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_FILES, 'readwrite');
    const req = tx.objectStore(STORE_AUDIO_FILES).delete(audioId);
    req.onsuccess = () => resolve(true);
    req.onerror = () =>
      reject(req.error || new Error('Không thể xóa file âm thanh khỏi IndexedDB.'));
    tx.oncomplete = () => db.close();
  });
}

export async function saveAudioFilesBatchToDB(entries = []) {
  if (!Array.isArray(entries) || entries.length === 0) return [];

  // Read blobs before opening IDB transaction (IDB auto-commits across microtask awaits)
  const prepared = await Promise.all(
    entries.map(async ({ audioId, file, fileName }) => {
      const arrayBuffer = await file.arrayBuffer();
      const mimeType = file.type || 'audio/mpeg';
      const audioBlob = new Blob([arrayBuffer], { type: mimeType });
      return {
        audioId,
        fileName: fileName || file.name || 'audio.mp3',
        fileSize: arrayBuffer.byteLength || audioBlob.size,
        mimeType,
        audioBytes: arrayBuffer,
        audioBlob,
        createdAt: new Date().toISOString(),
      };
    })
  );

  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_FILES, 'readwrite');
    const store = tx.objectStore(STORE_AUDIO_FILES);
    prepared.forEach((rec) => store.put(rec));

    tx.oncomplete = () => {
      db.close();
      resolve(
        prepared.map(({ audioId, fileName, fileSize, mimeType }) => ({
          audioId,
          fileName,
          fileSize,
          mimeType,
        }))
      );
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể lưu danh sách file âm thanh vào IndexedDB.'));
    };
    tx.onabort = () => {
      db.close();
      reject(tx.error || new Error('Giao dịch lưu danh sách Audio bị gián đoạn.'));
    };
  });
}

export async function deleteAudioFilesBatchFromDB(audioIds = []) {
  const cleanIds = (Array.isArray(audioIds) ? audioIds : []).filter(Boolean);
  if (cleanIds.length === 0) return true;

  const db = await openRoadmapDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(STORE_AUDIO_FILES, 'readwrite');
    const store = tx.objectStore(STORE_AUDIO_FILES);
    cleanIds.forEach((id) => store.delete(id));
    tx.oncomplete = () => {
      db.close();
      resolve(true);
    };
    tx.onerror = () => {
      db.close();
      reject(tx.error || new Error('Không thể xóa danh sách file âm thanh khỏi IndexedDB.'));
    };
  });
}

/**
 * Checks whether a synced roadmap's heavy local assets (PDF blob & folder MP3s) exist
 * in this device's IndexedDB — powers the "Chọn lại file PDF/MP3 gốc" button on new devices.
 */
export async function checkLocalAssetsForRoadmap(roadmapId, expectedAudioIds = []) {
  if (!roadmapId || typeof indexedDB === 'undefined') {
    return { hasPdfBlob: false, hasAllAudio: expectedAudioIds.length === 0, missingAudioCount: expectedAudioIds.length };
  }
  try {
    const db = await openRoadmapDB();
    return await new Promise((resolve) => {
      const tx = db.transaction([STORE_ROADMAPS, STORE_AUDIO_FILES], 'readonly');
      const rmReq = tx.objectStore(STORE_ROADMAPS).get(roadmapId);
      let hasPdfBlob = false;
      let missingAudioCount = 0;

      rmReq.onsuccess = () => {
        const rec = rmReq.result;
        hasPdfBlob = Boolean(rec && rec.pdfBlob && rec.pdfBlob.size > 0);
      };

      const audioStore = tx.objectStore(STORE_AUDIO_FILES);
      const cleanIds = (Array.isArray(expectedAudioIds) ? expectedAudioIds : []).filter(Boolean);
      cleanIds.forEach((audioId) => {
        const aReq = audioStore.getKey(audioId);
        aReq.onsuccess = () => {
          if (!aReq.result) missingAudioCount += 1;
        };
      });

      tx.oncomplete = () => {
        db.close();
        resolve({
          hasPdfBlob,
          hasAllAudio: missingAudioCount === 0,
          missingAudioCount,
        });
      };
      tx.onerror = () => {
        db.close();
        resolve({
          hasPdfBlob: false,
          hasAllAudio: false,
          missingAudioCount: cleanIds.length,
        });
      };
    });
  } catch {
    return {
      hasPdfBlob: false,
      hasAllAudio: expectedAudioIds.length === 0,
      missingAudioCount: expectedAudioIds.length,
    };
  }
}

/**
 * Re-links a locally selected PDF file into IndexedDB for an existing cloud-synced roadmap
 * without losing any synced schedule or completion progress.
 */
export async function relinkRoadmapPdfInDB(roadmapMetadata, pdfFile) {
  const arrayBuffer = await pdfFile.arrayBuffer();
  const pdfBlob = new Blob([arrayBuffer], { type: 'application/pdf' });
  const existing = await getRoadmapByIdFromDB(roadmapMetadata.id).catch(() => null);
  const record = {
    ...(existing || {}),
    ...roadmapMetadata,
    pdfBlob,
    fileName: pdfFile.name || roadmapMetadata.fileName,
    fileSize: pdfBlob.size,
    updatedAt: new Date().toISOString(),
  };
  return saveRoadmapToDB(record);
}

export function formatFileSize(bytes) {
  const size = Number(bytes || 0);
  if (size < 1024) return `${size} B`;
  if (size < 1024 * 1024) return `${(size / 1024).toFixed(1)} KB`;
  return `${(size / (1024 * 1024)).toFixed(2)} MB`;
}
