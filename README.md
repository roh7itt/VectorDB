# VectorDB

A Java 21 vector search lab with an interactive PCA map and private document search. Based on [Your-OWN-AI](https://github.com/perryvegehan/Your-OWN-AI) by perryvegehan (MIT). The demo vectors, keyword encoding and PCA are adapted from that project.

The search lab has 50 examples across Computing, Math, Food, Sports, Music, Science, Travel, Nature, Art and History. Choose a category below the map or search for an example such as guitar or Tokyo. Category buttons run a nearest-neighbor search. With more than five neighbors, related categories can appear too.

## Run locally

Build with Docker and run from the project directory.

    docker build -t vectordb .
    docker run --rm -p 127.0.0.1:8080:8080 vectordb

Visit http://localhost:8080. Run Node 22+ smoke tests with `node test.mjs http://127.0.0.1:8080`. The Dockerfile pins Gson, ONNX Runtime, the quantized Xenova/all-MiniLM-L6-v2 model and vocabulary by SHA-256. The model is derived from sentence-transformers/all-MiniLM-L6-v2 (Apache 2.0). For a native Windows build place the four downloads in build/ as named in Dockerfile and run

    javac -cp "build/*" -d build *.java
    java -Xmx160m -cp "build/*;build" Server

## Configuration

Deploy a Docker web service on Render. Use /healthz for health checks. PORT defaults to 8080. For account sync, apply schema.sql once in an empty Supabase project and set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Only use a public publishable key. Set the Supabase Auth site URL to your public site for email confirmation. Never use privileged keys. Guest mode works without Supabase.

MiniLM runs on the web server. It embeds English text and extracts the closest passage with a citation. It does not generate prose. For optional local generation, set OLLAMA_URL to your reachable Ollama base URL after pulling nomic-embed-text and llama3.2. Keep this endpoint private.

## Limits

Guest work expires on reload, server restart or 30 minutes of inactivity. Sign in to save passages and the last 15 exchanges. Sign in again after reload to reconstruct the index. Each file must be plain text or Markdown with at most 12,000 characters. Each workspace supports 64 passages and 250 KB of stored JSON. Deleting a passage clears chat. This is an educational service with bounded memory and no availability guarantee. Avoid sensitive material.

Requests can use a cookie jar or a fresh random UUID in X-Session. Treat it as private. See AGENT.md for API routes and test.mjs for examples.
