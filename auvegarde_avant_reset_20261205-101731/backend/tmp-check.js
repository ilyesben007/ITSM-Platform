const prisma = require('./src/prismaClient');

(async () => {
  try {
    const users = await prisma.users.findMany({ orderBy: { created_at: 'desc' } });
    console.log('USER_COUNT', users.length);
    console.log(JSON.stringify(users.slice(0, 3), null, 2));
  } catch (e) {
    console.error('PRISMA_ERROR', e);
    process.exit(1);
  } finally {
    await prisma.$disconnect();
  }
})();
