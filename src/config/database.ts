import mongoose from 'mongoose';

declare global {
    // Promesa compartida entre invocaciones calientes de la misma instancia serverless.
    // eslint-disable-next-line no-var
    var __festanabMongoose: Promise<typeof mongoose> | undefined;
}

/**
 * Conecta a Mongo una sola vez por proceso. Devuelve siempre la misma promesa, así
 * que las requests concurrentes de un arranque en frío esperan la misma conexión en
 * vez de abrir varias. Lanza en vez de salir del proceso: en Vercel un
 * `process.exit` mata la instancia a mitad de request.
 */
const connectDB = (): Promise<typeof mongoose> => {
    if (mongoose.connection.readyState === 1) return Promise.resolve(mongoose);

    if (!global.__festanabMongoose) {
        const url = process.env.DATABASE_URL;
        if (!url) {
            return Promise.reject(new Error('DATABASE_URL no está definida'));
        }

        mongoose.set('strictQuery', true);

        global.__festanabMongoose = mongoose
            .connect(url, {
                maxPoolSize: 10,
                serverSelectionTimeoutMS: 5000,
                bufferCommands: false
            })
            .then((instance) => {
                console.log('Database connected');
                return instance;
            })
            .catch((error) => {
                global.__festanabMongoose = undefined;
                throw error;
            });
    }

    return global.__festanabMongoose;
};

export default connectDB;
