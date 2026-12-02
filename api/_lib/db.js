import { MongoClient } from "mongodb";

let clientPromise;
let dbPromise;
export async function getDb() {
  if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI não configurada.");
  if (!clientPromise) {
    const client = new MongoClient(process.env.MONGODB_URI, {
      maxPoolSize: 5,
      serverSelectionTimeoutMS: 10000
    });
    clientPromise = client.connect();
  }
  const client = await clientPromise;
  if (!dbPromise) {
    dbPromise = (async () => {
      const db = client.db(process.env.MONGODB_DB || "the_history_ab");
      await db.collection("users").createIndex({ email: 1 }, { unique: true });
      await db.collection("memories").createIndex({ userId: 1 }, { unique: true });
      return db;
    })();
  }
  return dbPromise;
}
