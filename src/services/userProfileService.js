import {
  onAuthStateChanged,
  signInWithPopup,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  updateProfile,
  signOut,
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, googleProvider, isFirebaseReady } from './firebaseConfig.js';

export function formatFirebaseAuthError(err) {
  const code = String(err?.code || '').toLowerCase();
  const msg = String(err?.message || '').toLowerCase();

  if (!isFirebaseReady || code === 'firebase/not-configured') {
    return 'Ứng dụng chưa được cấu hình biến môi trường Firebase (VITE_FIREBASE_*). Bạn có thể chọn "Tiếp tục với chế độ Khách" để học ngay nhé!';
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return 'Bạn đã đóng cửa sổ đăng nhập Google trước khi hoàn tất.';
  }
  if (code === 'auth/popup-blocked') {
    return 'Trình duyệt đang chặn cửa sổ bật lên (popup). Hãy cho phép popup rồi thử lại nhé!';
  }
  if (code === 'auth/unauthorized-domain') {
    return 'Tên miền hiện tại chưa được cấp phép trong Firebase Console → Authentication → Settings → Authorized domains.';
  }
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found'
  ) {
    return 'Email hoặc mật khẩu chưa chính xác. Bạn kiểm tra lại rồi thử nhé!';
  }
  if (code === 'auth/email-already-in-use') {
    return 'Email này đã được đăng ký tài khoản. Bạn hãy chuyển sang tab Đăng nhập nhé!';
  }
  if (code === 'auth/weak-password') {
    return 'Mật khẩu quá ngắn — vui lòng đặt ít nhất 6 ký tự nhé!';
  }
  if (code === 'auth/invalid-email') {
    return 'Địa chỉ email chưa đúng định dạng (VD: tenban@gmail.com).';
  }
  if (code === 'auth/too-many-requests') {
    return 'Bạn thử đăng nhập hơi nhiều lần trong phút vừa rồi. Đợi một lát rồi thử lại nhé!';
  }
  if (code === 'auth/network-request-failed' || msg.includes('network')) {
    return 'Không thể kết nối tới máy chủ Firebase. Hãy kiểm tra mạng internet nhé!';
  }
  return err?.message || 'Có lỗi xảy ra khi xác thực tài khoản. Vui lòng thử lại.';
}

export function subscribeAuthState(callback) {
  if (!isFirebaseReady || !auth) {
    callback?.(null);
    return () => {};
  }
  return onAuthStateChanged(auth, (user) => {
    callback?.(user || null);
  });
}

export async function signInWithGoogle() {
  if (!isFirebaseReady || !auth || !googleProvider) {
    const err = new Error('Firebase chưa được cấu hình.');
    err.code = 'firebase/not-configured';
    throw err;
  }
  const result = await signInWithPopup(auth, googleProvider);
  return result.user;
}

export async function signInWithEmail(email, password) {
  if (!isFirebaseReady || !auth) {
    const err = new Error('Firebase chưa được cấu hình.');
    err.code = 'firebase/not-configured';
    throw err;
  }
  const result = await signInWithEmailAndPassword(auth, email.trim(), password);
  return result.user;
}

export async function registerWithEmail(email, password, displayName = '') {
  if (!isFirebaseReady || !auth) {
    const err = new Error('Firebase chưa được cấu hình.');
    err.code = 'firebase/not-configured';
    throw err;
  }
  const result = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = String(displayName || '').trim() || email.trim().split('@')[0];
  if (cleanName) {
    try {
      await updateProfile(result.user, { displayName: cleanName });
    } catch {
      // ignore if profile update fails
    }
  }
  return {
    ...result.user,
    uid: result.user.uid,
    email: result.user.email,
    displayName: cleanName,
    photoURL: result.user.photoURL || '',
  };
}

export async function signOutUser() {
  if (!isFirebaseReady || !auth) return;
  await signOut(auth);
}

/**
 * Loads user profile from Firestore `users/{uid}` and merges cleanly with Auth + local defaults
 * without ever discarding local study progress.
 */
export async function loadOrInitUserProfile(authUser, localDefaults = {}) {
  const fallbackName =
    String(authUser?.displayName || '').trim() ||
    String(localDefaults.displayName || '').trim() ||
    String(authUser?.email || '').split('@')[0] ||
    'Học viên Thamie';

  const baseProfile = {
    uid: authUser?.uid || '',
    email: authUser?.email || '',
    displayName: fallbackName,
    photoURL: authUser?.photoURL || localDefaults.photoURL || '',
    studyGoal: String(localDefaults.studyGoal || 'IELTS 7.0').trim(),
    dailyVocabGoal: Number(localDefaults.dailyVocabGoal) || 10,
    updatedAt: new Date().toISOString(),
  };

  if (!isFirebaseReady || !db || !authUser?.uid) {
    return { profile: baseProfile, remoteStats: null, synced: false };
  }

  try {
    const ref = doc(db, 'users', authUser.uid);
    const snap = await getDoc(ref);

    if (snap.exists()) {
      const data = snap.data() || {};
      const mergedProfile = {
        uid: authUser.uid,
        email: authUser.email || data.email || '',
        displayName: String(data.displayName || fallbackName).trim(),
        photoURL: String(data.photoURL || authUser.photoURL || '').trim(),
        studyGoal: String(data.studyGoal || baseProfile.studyGoal).trim(),
        dailyVocabGoal:
          Number.isFinite(Number(data.dailyVocabGoal)) && Number(data.dailyVocabGoal) >= 5
            ? Number(data.dailyVocabGoal)
            : baseProfile.dailyVocabGoal,
        updatedAt: data.updatedAt || baseProfile.updatedAt,
      };
      return {
        profile: mergedProfile,
        remoteStats: data.stats || null,
        synced: true,
      };
    }

    // First-time sign-in: create Firestore profile doc cleanly
    await setDoc(
      ref,
      {
        ...baseProfile,
        createdAt: new Date().toISOString(),
        ...(localDefaults.stats ? { stats: localDefaults.stats } : {}),
      },
      { merge: true }
    );
    return { profile: baseProfile, remoteStats: null, synced: true };
  } catch (err) {
    console.warn('[MavisProfile] Không thể đọc/khởi tạo hồ sơ Firestore (dùng bản local):', err);
    return { profile: baseProfile, remoteStats: null, synced: false };
  }
}

/**
 * Updates user profile in Firestore `users/{uid}` and Firebase Auth displayName.
 */
export async function saveUserProfileToFirestore(uid, patch = {}) {
  if (!isFirebaseReady || !db || !uid) return false;
  try {
    if (auth?.currentUser && auth.currentUser.uid === uid && patch.displayName) {
      updateProfile(auth.currentUser, {
        displayName: String(patch.displayName).trim(),
      }).catch(() => {});
    }

    const ref = doc(db, 'users', uid);
    await setDoc(
      ref,
      {
        ...patch,
        updatedAt: new Date().toISOString(),
      },
      { merge: true }
    );
    return true;
  } catch (err) {
    console.warn('[MavisProfile] Không thể đồng bộ hồ sơ lên Firestore:', err);
    return false;
  }
}
