import fs from 'node:fs';
import path from 'node:path';

interface FirebaseAppletConfig {
  projectId: string;
  apiKey: string;
  firestoreDatabaseId?: string;
}

let cachedConfig: FirebaseAppletConfig | null = null;

export function getFirebaseConfig(): FirebaseAppletConfig {
  if (cachedConfig) return cachedConfig;
  const configPath = path.resolve(process.cwd(), 'firebase-applet-config.json');
  const raw = fs.readFileSync(configPath, 'utf8');
  cachedConfig = JSON.parse(raw) as FirebaseAppletConfig;
  return cachedConfig;
}

type FirestoreValue =
  | { stringValue: string }
  | { integerValue: string }
  | { doubleValue: number }
  | { booleanValue: boolean }
  | { timestampValue: string }
  | { nullValue: null }
  | { arrayValue: { values?: FirestoreValue[] } }
  | { mapValue: { fields?: Record<string, FirestoreValue> } };

export interface FirestoreDocument {
  name?: string;
  fields?: Record<string, FirestoreValue>;
  createTime?: string;
  updateTime?: string;
}

function toFirestoreValue(val: unknown): FirestoreValue {
  if (val === null || val === undefined) {
    return { nullValue: null };
  }
  if (typeof val === 'string') {
    return { stringValue: val };
  }
  if (typeof val === 'boolean') {
    return { booleanValue: val };
  }
  if (typeof val === 'number') {
    if (Number.isInteger(val)) {
      return { integerValue: String(val) };
    }
    return { doubleValue: val };
  }
  if (Array.isArray(val)) {
    return {
      arrayValue: {
        values: val.map((item) => toFirestoreValue(item)),
      },
    };
  }
  if (typeof val === 'object') {
    const fields: Record<string, FirestoreValue> = {};
    for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
      if (v !== undefined) {
        fields[k] = toFirestoreValue(v);
      }
    }
    return { mapValue: { fields } };
  }
  return { stringValue: String(val) };
}

function fromFirestoreValue(val: FirestoreValue): unknown {
  if ('stringValue' in val) return val.stringValue;
  if ('integerValue' in val) return Number(val.integerValue);
  if ('doubleValue' in val) return val.doubleValue;
  if ('booleanValue' in val) return val.booleanValue;
  if ('timestampValue' in val) return val.timestampValue;
  if ('nullValue' in val) return null;
  if ('arrayValue' in val) {
    return (val.arrayValue.values ?? []).map((v) => fromFirestoreValue(v));
  }
  if ('mapValue' in val) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(val.mapValue.fields ?? {})) {
      out[k] = fromFirestoreValue(v);
    }
    return out;
  }
  return null;
}

export function encodeFields(obj: Record<string, unknown>): Record<string, FirestoreValue> {
  const fields: Record<string, FirestoreValue> = {};
  for (const [k, v] of Object.entries(obj)) {
    if (v !== undefined) {
      fields[k] = toFirestoreValue(v);
    }
  }
  return fields;
}

export function decodeDocument<T>(doc: FirestoreDocument): (T & { id: string }) | null {
  if (!doc.name || !doc.fields) return null;
  const segments = doc.name.split('/');
  const id = segments[segments.length - 1];
  const out: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(doc.fields)) {
    out[k] = fromFirestoreValue(v);
  }
  return out as T & { id: string };
}

export class FirestoreRestError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

export class FirestoreRestClient {
  private baseUrl: string;
  private docResourcePrefix: string;
  private apiKey: string;

  constructor() {
    const cfg = getFirebaseConfig();
    const dbId = cfg.firestoreDatabaseId || '(default)';
    this.apiKey = cfg.apiKey;
    this.docResourcePrefix = `projects/${cfg.projectId}/databases/${dbId}/documents`;
    this.baseUrl = `https://firestore.googleapis.com/v1/${this.docResourcePrefix}`;
  }

  private headers(idToken?: string): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' };
    if (idToken) {
      h['Authorization'] = `Bearer ${idToken}`;
    }
    return h;
  }

  private withKey(url: string, idToken?: string): string {
    if (idToken) return url;
    const sep = url.includes('?') ? '&' : '?';
    return `${url}${sep}key=${encodeURIComponent(this.apiKey)}`;
  }

  async getDoc<T>(collection: string, docId: string, idToken?: string): Promise<(T & { id: string }) | null> {
    const url = this.withKey(`${this.baseUrl}/${collection}/${encodeURIComponent(docId)}`, idToken);
    const res = await fetch(url, { headers: this.headers(idToken) });
    if (res.status === 404) return null;
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore GET ${collection}/${docId} failed (${res.status}): ${text}`, res.status);
    }
    const doc = (await res.json()) as FirestoreDocument;
    return decodeDocument<T>(doc);
  }

  async queryByField<T>(
    collection: string,
    fieldPath: string,
    value: string,
    limitCount = 200,
    idToken?: string
  ): Promise<(T & { id: string })[]> {
    const url = this.withKey(`${this.baseUrl}:runQuery`, idToken);
    const body = {
      structuredQuery: {
        from: [{ collectionId: collection }],
        where: {
          fieldFilter: {
            field: { fieldPath },
            op: 'EQUAL',
            value: { stringValue: value },
          },
        },
        limit: limitCount,
      },
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore query ${collection} failed (${res.status}): ${text}`, res.status);
    }
    const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
    const results: (T & { id: string })[] = [];
    for (const row of rows) {
      if (row.document) {
        const decoded = decodeDocument<T>(row.document);
        if (decoded) results.push(decoded);
      }
    }
    return results;
  }

  async listCollection<T>(collection: string, limitCount = 500, idToken?: string): Promise<(T & { id: string })[]> {
    const url = this.withKey(`${this.baseUrl}:runQuery`, idToken);
    const body = {
      structuredQuery: {
        from: [{ collectionId: collection }],
        limit: limitCount,
      },
    };
    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify(body),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore list ${collection} failed (${res.status}): ${text}`, res.status);
    }
    const rows = (await res.json()) as Array<{ document?: FirestoreDocument }>;
    const results: (T & { id: string })[] = [];
    for (const row of rows) {
      if (row.document) {
        const decoded = decodeDocument<T>(row.document);
        if (decoded) results.push(decoded);
      }
    }
    return results;
  }

  async createDoc<T>(
    collection: string,
    docId: string,
    data: Record<string, unknown>,
    idToken?: string,
    serverTimestampFields: string[] = ['createdAt', 'updatedAt']
  ): Promise<T & { id: string }> {
    const url = this.withKey(`${this.baseUrl}:commit`, idToken);
    const docName = `${this.docResourcePrefix}/${collection}/${docId}`;
    const cleanData = { ...data };
    for (const tsField of serverTimestampFields) {
      delete cleanData[tsField];
    }

    const write: Record<string, unknown> = {
      update: {
        name: docName,
        fields: encodeFields(cleanData),
      },
      currentDocument: { exists: false },
    };

    if (serverTimestampFields.length > 0) {
      write.updateTransforms = serverTimestampFields.map((fieldPath) => ({
        fieldPath,
        setToServerValue: 'REQUEST_TIME',
      }));
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify({ writes: [write] }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore create ${collection}/${docId} failed (${res.status}): ${text}`, res.status);
    }
    const created = await this.getDoc<T>(collection, docId, idToken);
    if (!created) {
      throw new FirestoreRestError(`Created document ${collection}/${docId} could not be reloaded`, 500);
    }
    return created;
  }

  async updateDoc<T>(
    collection: string,
    docId: string,
    patch: Record<string, unknown>,
    idToken?: string,
    setUpdatedAtServerTime = true
  ): Promise<T & { id: string }> {
    const url = this.withKey(`${this.baseUrl}:commit`, idToken);
    const docName = `${this.docResourcePrefix}/${collection}/${docId}`;
    const cleanPatch = { ...patch };
    delete cleanPatch.createdAt;
    delete cleanPatch.updatedAt;

    const fieldPaths = Object.keys(cleanPatch);
    const write: Record<string, unknown> = {
      update: {
        name: docName,
        fields: encodeFields(cleanPatch),
      },
      updateMask: { fieldPaths },
      currentDocument: { exists: true },
    };

    if (setUpdatedAtServerTime) {
      write.updateTransforms = [
        {
          fieldPath: 'updatedAt',
          setToServerValue: 'REQUEST_TIME',
        },
      ];
    }

    const res = await fetch(url, {
      method: 'POST',
      headers: this.headers(idToken),
      body: JSON.stringify({ writes: [write] }),
    });
    if (!res.ok) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore update ${collection}/${docId} failed (${res.status}): ${text}`, res.status);
    }
    const updated = await this.getDoc<T>(collection, docId, idToken);
    if (!updated) {
      throw new FirestoreRestError(`Updated document ${collection}/${docId} could not be reloaded`, 500);
    }
    return updated;
  }

  async deleteDoc(collection: string, docId: string, idToken?: string): Promise<void> {
    const url = this.withKey(`${this.baseUrl}/${collection}/${encodeURIComponent(docId)}`, idToken);
    const res = await fetch(url, {
      method: 'DELETE',
      headers: this.headers(idToken),
    });
    if (!res.ok && res.status !== 404) {
      const text = await res.text().catch(() => '');
      throw new FirestoreRestError(`Firestore delete ${collection}/${docId} failed (${res.status}): ${text}`, res.status);
    }
  }
}
