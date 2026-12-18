import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { initPersistence, listCustomDatasets } from './server/db/persistence.ts';
import { apiRouter } from './server/routes/api.ts';
import { initSqlEngine } from './server/sql/sqlEngine.ts';

async function startServer() {
  const port = Number(process.env.PORT) || 3000;

  await initPersistence();
  const customDatasets = await listCustomDatasets();
  await initSqlEngine(customDatasets);

  const app = express();
  app.use(express.json({ limit: '4mb' }));

  app.use('/api', apiRouter);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Datalk server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start Datalk server:', err);
  process.exit(1);
});
