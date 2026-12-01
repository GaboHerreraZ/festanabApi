import 'dotenv/config';
import app from './app';
import connectDB from './config/database';

const PORT = Number(process.env.PORT) || 3000;

connectDB()
    .then(() => {
        app.listen(PORT, () => {
            console.log(`Server running on port http://localhost:${PORT}/api`);
        });
    })
    .catch((error) => {
        console.error('No se pudo conectar a la base de datos', error);
        process.exit(1);
    });
