// Conexão única com o MongoDB Atlas, reaproveitada entre chamadas da mesma função.
import { MongoClient } from 'mongodb';

const state = (globalThis.__thaMongo ??= { promise: null });

export function configError(message) {
  const e = new Error(message); e.code = 'CONFIG'; return e;
}

export function getDb() {
  const uri = process.env.MONGODB_URI;
  if (!uri) throw configError('Servidor sem configuração: defina MONGODB_URI na Vercel.');
  state.promise ??= (async () => {
    const client = new MongoClient(uri, { maxPoolSize: 5, serverSelectionTimeoutMS: 8000 });
    await client.connect();
    const db = client.db(process.env.MONGODB_DB || 'the_history_ab');
    await db.collection('users').createIndex({ email: 1 }, { unique: true });
    return db;
  })().catch(e => { state.promise = null; throw e; });
  return state.promise;
}

export const users = async () => (await getDb()).collection('users');
export const memories = async () => (await getDb()).collection('memories');
export const covers = async () => (await getDb()).collection('covers');
