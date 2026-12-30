// Zera TUDO: contas, memórias, códigos de senha (MongoDB) e fotos/vídeos (Vercel Blob).
// Uso:  npm run reset            (pede confirmação)
//       npm run reset -- --yes   (sem perguntar)
// Precisa de MONGODB_URI (e BLOB_READ_WRITE_TOKEN para apagar as mídias) no .env.local
import { MongoClient } from 'mongodb';
import { list, del } from '@vercel/blob';
import readline from 'node:readline/promises';

const uri = process.env.MONGODB_URI;
const dbName = process.env.MONGODB_DB || 'the_history_ab';
if (!uri) { console.error('Defina MONGODB_URI no arquivo .env.local'); process.exit(1); }

if (!process.argv.includes('--yes')) {
  const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
  const a = await rl.question(`Isso APAGA o banco "${dbName}" inteiro e todos os arquivos do Blob. Digite APAGAR para continuar: `);
  rl.close();
  if (a.trim() !== 'APAGAR') { console.log('Cancelado.'); process.exit(0); }
}

const client = new MongoClient(uri, { serverSelectionTimeoutMS: 8000 });
await client.connect();
await client.db(dbName).dropDatabase();
await client.close();
console.log(`MongoDB: banco "${dbName}" apagado.`);

if (process.env.BLOB_READ_WRITE_TOKEN) {
  let cursor, total = 0;
  do {
    const page = await list({ cursor, limit: 1000 });
    if (page.blobs.length) { await del(page.blobs.map(b => b.url)); total += page.blobs.length; }
    cursor = page.hasMore ? page.cursor : undefined;
  } while (cursor);
  console.log(`Blob: ${total} arquivo(s) apagado(s).`);
} else {
  console.log('Blob: BLOB_READ_WRITE_TOKEN ausente — apague os arquivos manualmente em Vercel > Storage > Blob.');
}
