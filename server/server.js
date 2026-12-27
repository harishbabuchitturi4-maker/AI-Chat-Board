import app from './app.js';

const PORT = Number(process.env.PORT) || 5000;

app.listen(PORT, () => {
  console.log(`NOVA AI Server running on http://localhost:${PORT}`);
});
