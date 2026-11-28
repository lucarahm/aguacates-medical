const port = Number(process.env.PORT ?? 8787);
const dataDir = process.env.DATA_DIR ?? '/data';
const counterPath = `${dataDir}/placeholder-visits.txt`;
const page = Bun.file(new URL('./index.html', import.meta.url));

const countVisit = async (): Promise<number> => {
  const counterFile = Bun.file(counterPath);
  const visits = (await counterFile.exists()) ? Number(await counterFile.text()) + 1 : 1;
  await Bun.write(counterPath, String(visits));
  return visits;
};

Bun.serve({
  port,
  async fetch(req) {
    const { pathname } = new URL(req.url);
    if (pathname === '/api/health') {
      return Response.json({ ok: true, placeholder: true });
    }
    if (pathname === '/api/visit') {
      return Response.json({ visits: await countVisit() });
    }
    return new Response(page, { headers: { 'content-type': 'text/html; charset=utf-8' } });
  },
});

console.warn(`placeholder listening on :${port}`);
