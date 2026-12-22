# Throwaway demo stack: local Docker Postgres/Redis, dummy Cloudinary values. Never touches real services.
export PORT=8000 CLIENT_URL=http://localhost:3000 NODE_ENV=development
export DATABASE_URL=postgres://demo:demo-only@127.0.0.1:55432/convoqel
export DATABASE_URL_UNPOOLED=$DATABASE_URL
export REDIS_URL=redis://127.0.0.1:56379
export JWT_SECRET=demo-only-secret-not-used-anywhere-else-0123456789
export CLOUD_NAME=demo CLOUD_API_KEY=demo CLOUD_API_SECRET=demo
export NEON_BRANCH= 
