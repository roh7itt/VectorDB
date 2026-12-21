# VectorDB

A Java 21 vector search lab with an interactive PCA map and private document search. Based on [Your-OWN-AI](https://github.com/perryvegehan/Your-OWN-AI) by perryvegehan (MIT). The demo vectors, keyword encoding and PCA are adapted from that project.

The search lab has 55 examples across Computing, Math, Food, Sports, Music, Science, Travel, Nature, Art, History and Person. Choose a category below the map or search for an example such as guitar or Tokyo. Category buttons run a nearest-neighbor search. With more than five neighbors, related categories can appear too.

## Run locally

This revision is for local review. Do not push or deploy until the owner explicitly requests release.

On Windows with Java 21, run `./preview.ps1` from PowerShell. Open http://localhost:18810. Use localhost for Google sign-in because Firebase checks the hostname. The script reads optional public client settings from .env.local, verifies the dependencies listed in Dockerfile and binds only to loopback.

### Local review checklist

1. In Search lab, compare median times over 15 runs and recall against exact search. Export the report. Timings reflect this process and query, not a general speed ranking.
2. In Datasets, download the sample and import it. Inspect a record to query with its actual vector. The keyword demo and arbitrary imported vectors can have different meanings. Export any edits before a reload.
3. In Study assistant, import a text-based PDF. Select a page in the source menu, ask a question and open the citation. PDF.js extracts text locally. Only the extracted text and title are submitted to Java.
4. Save an answer to Notebook, reveal the review card, mark it learned and export notes as Markdown.
5. In Question bank, upload a text PDF directly or select an indexed source. Direct PDF practice supports up to 8 MB, 64 pages and 250,000 characters and runs in the browser. Choose up to 30 questions. The generator follows sentence patterns, so review the answer key before sharing. It may return fewer questions on short sources. Definitions use self-review and missing terms use exact matching after case and spacing normalization. Export Markdown or print to PDF before reloading.

### Docker alternative

Build with Docker and run from the project directory.

    docker build -t vectordb .
    docker run --rm -p 127.0.0.1:8080:8080 vectordb

Visit http://localhost:8080. Run Node 22+ smoke tests with `node test.mjs http://127.0.0.1:8080`. The Dockerfile pins Gson, ONNX Runtime, the quantized Xenova/all-MiniLM-L6-v2 model and vocabulary by SHA-256. The model is derived from sentence-transformers/all-MiniLM-L6-v2 (Apache 2.0). For a native Windows build place all six downloads in build/ as named in Dockerfile and run

    javac -cp "build/*" -d build *.java
    java -Xmx160m -cp "build/*;build" Server

## Configuration

Use /healthz for health checks. PORT defaults to 8080 for direct Java launches. For account sync, apply schema.sql once in an empty Supabase project and set SUPABASE_URL and SUPABASE_PUBLISHABLE_KEY. Only use a public publishable key. Never use privileged keys. Guest mode works without Supabase.

### Google sign-in

Copy .env.example to .env.local and fill in public values from the Firebase web app and Supabase project. Use an authorized local hostname in Firebase Auth. Enable the Google provider in Firebase and configure the same Google web OAuth client ID as an allowed audience in Supabase Auth. Keep any OAuth secret inside the provider dashboard. Restart the preview after changing configuration.

The Firebase popup returns a Google provider credential. The browser exchanges that Google ID token for a Supabase session to preserve the existing workspace ownership policies. Firebase state stays in memory. An actual Google sign-in requires both providers. See [Firebase Google sign-in](https://firebase.google.com/docs/auth/web/google-signin) and [Supabase identity token sign-in](https://supabase.com/docs/reference/javascript/auth-signinwithidtoken).

### Local tests

Run `node test.mjs http://127.0.0.1:18810` against the preview. For browser checks, install playwright-core under build, set NODE_PATH to build/node_modules and run `node studio-test.cjs` with Chrome installed. For the isolated popup test, start `npx -y firebase-tools@latest emulators:start --only auth --project demo-vectordb --config firebase.local.json` and run `node auth-test.cjs`. This test uses a simulated Google account and a stubbed Supabase exchange. It cannot verify real provider credentials.

MiniLM runs on the web server. It embeds English text and extracts the closest passage with a citation. It does not generate prose. For optional local generation, set OLLAMA_URL to your reachable Ollama base URL after pulling nomic-embed-text and llama3.2. Keep this endpoint private.

## Limits

Guest indexing expires on reload, server restart or 30 minutes of inactivity. Guest notes last until reload. Registered users can save 30 notes, passages and the last 15 exchanges. Sign in again after reload to reconstruct the index. Text, Markdown and text-based PDFs are limited to 8 MB, 64 pages and 12,000 characters per file. Scans require OCR elsewhere. Each workspace supports 64 indexed passages and 250 KB of stored JSON. Deleting a passage clears chat but leaves saved notes. Avoid sensitive material.

Requests can use a cookie jar or a fresh random UUID in X-Session. Treat it as private. See AGENT.md for API routes and test.mjs for examples.
