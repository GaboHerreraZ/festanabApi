import app from '../app';
import connectDB from '../config/database';

// Vercel: empezar a conectar en el arranque en frío. `ensureDb` en app.ts hace que
// cada request espere a que la conexión esté lista antes de tocar Mongo.
connectDB().catch((error) => {
    console.error('No se pudo conectar a la base de datos', error);
});

export default app;
