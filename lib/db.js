import mongoose from 'mongoose';

const cache = global._narrationMongo || (global._narrationMongo = { conn: null, promise: null });

export async function db() {
  if (cache.conn) return cache.conn;
  const uri = process.env.MONGODB_URI;
  if (!uri) throw new Error('MONGODB_URI is not set. Add it to .env.local and restart the server.');
  cache.promise ||= mongoose.connect(uri, { bufferCommands: false });
  cache.conn = await cache.promise;
  return cache.conn;
}
