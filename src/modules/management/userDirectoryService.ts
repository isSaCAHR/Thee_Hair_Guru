import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  type Timestamp,
} from 'firebase/firestore';
import { auth, db } from '../auth/firebase';
import { handleFirestoreError, OperationType } from '../auth/firestoreError';
import {
  normalizeAssignedRole,
  type AssignedRole,
  type UserAccountStatus,
} from '../permissions/roles';

export interface DirectoryUserEntry {
  uid: string;
  displayName: string;
  role: AssignedRole;
  status: UserAccountStatus;
  email?: string;
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export function subscribeToUserDirectory(
  canListAllUsers: boolean,
  onData: (users: DirectoryUserEntry[]) => void,
  onError: (message: string) => void
): () => void {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    onData([]);
    return () => {};
  }

  const usersCol = collection(db, 'users');
  const q = canListAllUsers
    ? query(usersCol)
    : query(usersCol, where('uid', '==', currentUser.uid));

  return onSnapshot(
    q,
    async (snapshot) => {
      const entries: DirectoryUserEntry[] = await Promise.all(
        snapshot.docs.map(async (docSnap) => {
          const data = docSnap.data();
          let email: string | undefined;

          try {
            const contactSnap = await getDoc(doc(db, 'users', docSnap.id, 'private', 'contact'));
            if (contactSnap.exists()) {
              const contactData = contactSnap.data();
              if (typeof contactData.email === 'string') {
                email = contactData.email;
              }
            }
          } catch {
            // Private contact omitted if unavailable
          }

          return {
            uid: docSnap.id,
            displayName: typeof data.displayName === 'string' ? data.displayName : 'User',
            role: normalizeAssignedRole(data.role),
            status: data.status === 'disabled' ? 'disabled' : 'active',
            email,
            createdAt: data.createdAt as Timestamp | undefined,
            updatedAt: data.updatedAt as Timestamp | undefined,
          };
        })
      );

      entries.sort((a, b) => a.displayName.localeCompare(b.displayName));
      onData(entries);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, 'users');
      } catch {
        onError('Unable to load the central user directory.');
      }
    }
  );
}

export async function updateUserAccess(params: {
  targetUid: string;
  role: AssignedRole;
  status: UserAccountStatus;
  canSyncAdminGrant: boolean;
}): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser) {
    throw new Error('Authentication is required to update user access.');
  }

  const userPath = `users/${params.targetUid}`;
  try {
    await updateDoc(doc(db, 'users', params.targetUid), {
      role: params.role,
      status: params.status,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  if (params.canSyncAdminGrant && params.targetUid !== currentUser.uid) {
    const adminRef = doc(db, 'admins', params.targetUid);
    const adminPath = `admins/${params.targetUid}`;
    try {
      if (params.role === 'administrator' && params.status === 'active') {
        await setDoc(adminRef, {
          uid: params.targetUid,
          grantedAt: serverTimestamp(),
          grantedByUid: currentUser.uid,
        });
      } else {
        await deleteDoc(adminRef);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, adminPath);
    }
  }
}
