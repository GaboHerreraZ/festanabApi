import express, { Application, RequestHandler } from 'express';
import cors from 'cors';
import helmet from 'helmet';
import routes from './routes';
import connectDB from './config/database';
import { errorHandler, notFoundHandler } from './middleware/errorHandler';

const app: Application = express();

app.disable('x-powered-by');
app.use(helmet());

// CORS_ORIGINS="https://app.example.com,http://localhost:4200". Vacío = cualquier
// origen, para no romper desarrollo local ni despliegues sin la variable.
const allowedOrigins = (process.env.CORS_ORIGINS ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean);

app.use(
    cors({
        origin: allowedOrigins.length ? allowedOrigins : true,
        maxAge: 600
    })
);

// Solo el POST de comprobantes recibe un archivo (base64 JSON, ~4 MB). El resto
// de la API trabaja con cuerpos pequeños; express.json salta los ya parseados.
app.use('/api/event/payment-receipt', express.json({ limit: '6mb' }));
app.use(express.json({ limit: '100kb' }));

// Ninguna ruta toca Mongo antes de que la conexión esté lista. Con la conexión ya
// abierta es una promesa resuelta, así que en local no cuesta nada.
const ensureDb: RequestHandler = (_req, _res, next) => {
    connectDB().then(() => next(), next);
};
app.use('/api', ensureDb, routes);

app.use(notFoundHandler);
app.use(errorHandler);

export default app;
